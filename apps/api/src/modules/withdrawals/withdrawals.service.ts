import { Injectable, HttpException, HttpStatus, Logger, Inject, Optional } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { TronService } from '../tron/tron.service';

@Injectable()
export class WithdrawalsService {
  private readonly logger = new Logger(WithdrawalsService.name);

  constructor(
    @Inject('PRISMA') private prisma: PrismaClient,
    @Optional() private tronService?: TronService,
  ) {}


  /**
   * Admin: List all pending withdrawal requests
   */
  async getPendingRequests(limit = 50, offset = 0) {
    const [requests, total] = await Promise.all([
      this.prisma.withdrawalRequest.findMany({
        where: { status: 'PENDING' },
        include: { user: { select: { id: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      this.prisma.withdrawalRequest.count({ where: { status: 'PENDING' } }),
    ]);

    return { requests, total, limit, offset };
  }

  /**
   * Admin: Approve a withdrawal request and prepare for broadcasting
   */
  async approveWithdrawal(requestId: string, approverUserId: string, note: string) {
    return this.decideWithdrawal(requestId, approverUserId, 'APPROVED', note);
  }

  /**
   * Admin: Reject a withdrawal request
   */
  async rejectWithdrawal(
    requestId: string,
    rejecterUserId: string,
    reason: string,
  ) {
    return this.decideWithdrawal(requestId, rejecterUserId, 'REJECTED', reason);
  }

  private async decideWithdrawal(requestId: string, actorId: string, status: 'APPROVED' | 'REJECTED', note: string) {
    if (!note?.trim() || note.trim().length < 3 || note.length > 2000) {
      throw new HttpException('A decision note of 3 to 2000 characters is required', HttpStatus.BAD_REQUEST);
    }
    return this.prisma.$transaction(async (tx) => {
      const request = await tx.withdrawalRequest.findUnique({ where: { id: requestId } });
      if (!request) throw new HttpException('Withdrawal request not found', HttpStatus.NOT_FOUND);

      // The request path already debits available funds; require that reservation, not a second balance.
      const reservation = await tx.ledgerEntry.findFirst({
        where: { userId: request.userId, refId: requestId, refType: 'withdraw_request', currency: request.currency },
      });
      if (!reservation || reservation.deltaMinor !== BigInt(Math.round(request.amount * -1e8))) {
        throw new HttpException('Withdrawal reservation is missing or inconsistent; investigate before processing', HttpStatus.CONFLICT);
      }
      const changed = await tx.withdrawalRequest.updateMany({
        where: { id: requestId, status: 'PENDING', txHash: null, broadcastAt: null },
        data: status === 'APPROVED'
          ? { status, approvedAt: new Date(), approvedBy: actorId }
          : { status, rejectedAt: new Date(), rejectionReason: note.trim() },
      });
      if (changed.count !== 1) {
        throw new HttpException('Withdrawal is no longer pending; refresh before deciding', HttpStatus.CONFLICT);
      }
      if (status === 'REJECTED') {
        await tx.spotBalance.update({
          where: { userId_currency: { userId: request.userId, currency: request.currency } },
          data: { available: { increment: request.amount } },
        });
        await tx.ledgerEntry.create({ data: {
          userId: request.userId, account: `Withdraw:Rejected:${request.userId}:${request.currency}`,
          deltaMinor: -reservation.deltaMinor, currency: request.currency, refType: 'withdrawal_rejected', refId: requestId,
        } });
      }
      await tx.notification.create({ data: {
        userId: request.userId,
        title: status === 'APPROVED' ? 'Withdrawal approved' : 'Withdrawal rejected',
        message: status === 'APPROVED'
          ? `Your ${request.amount.toFixed(2)} ${request.currency} withdrawal on ${request.network} has been approved and is awaiting payout.`
          : `Your ${request.amount.toFixed(2)} ${request.currency} withdrawal was rejected. Reason: ${note.trim()}. The amount has been restored to your account.`,
        kind: status === 'APPROVED' ? 'success' : 'warning',
      } });
      await tx.adminAuditLog.create({ data: {
        actorId, action: `WITHDRAWAL_${status}`, targetType: 'withdrawal', targetId: requestId,
        details: { note: note.trim(), userId: request.userId, amount: request.amount, currency: request.currency, network: request.network },
      } });
      return tx.withdrawalRequest.findUniqueOrThrow({ where: { id: requestId } });
    });
  }

  /**
   * Broadcast a withdrawal to the blockchain
   * TRC20: Uses actual TRON network via TronService
   * BEP20/ERC20: Mock for now (requires ethers.js integration)
   */
  async broadcastWithdrawal(requestId: string): Promise<string> {
    const request = await this.prisma.withdrawalRequest.findUnique({
      where: { id: requestId },
      include: { user: true },
    });

    if (!request) {
      throw new HttpException('Withdrawal request not found', HttpStatus.NOT_FOUND);
    }

    if (request.status !== 'APPROVED') {
      throw new HttpException(
        'Only approved withdrawals can be broadcast',
        HttpStatus.BAD_REQUEST,
      );
    }

    let txHash: string;

    try {
      if (request.network === 'TRC20-USDT' || request.network === 'TRC20') {
        // Use real TRON network
        if (!this.tronService) {
          throw new HttpException('TronService not available', HttpStatus.INTERNAL_SERVER_ERROR);
        }

        // Send actual USDT transfer
        txHash = await this.tronService.sendUSDTO(
          request.user.walletAddress || '',
          request.netAmount,
        );

        this.logger.log(
          `Withdrawal ${requestId} sent ${request.netAmount} USDT to ${request.user.walletAddress} via TRC20. TxHash: ${txHash}`,
        );
      } else if (request.network === 'BEP20-USDT' || request.network === 'BEP20') {
        // TODO: Integrate with ethers.js for BSC
        txHash = await this.generateMockTxHash('BEP20', request.amount);
        this.logger.warn(
          `Withdrawal ${requestId} using mock BEP20 broadcast. TODO: Implement ethers.js integration`,
        );
      } else if (request.network === 'ERC20-USDT' || request.network === 'ERC20') {
        // TODO: Integrate with ethers.js for Ethereum
        txHash = await this.generateMockTxHash('ERC20', request.amount);
        this.logger.warn(
          `Withdrawal ${requestId} using mock ERC20 broadcast. TODO: Implement ethers.js integration`,
        );
      } else {
        throw new HttpException(
          `Unsupported network: ${request.network}`,
          HttpStatus.BAD_REQUEST,
        );
      }

      const updated = await this.prisma.withdrawalRequest.update({
        where: { id: requestId },
        data: {
          txHash,
          broadcastAt: new Date(),
        },
      });

      // Send user notification with transaction link
      const explorerUrl = this.getExplorerUrl(request.network, txHash);
      await this.prisma.notification.create({
        data: {
          userId: request.userId,
          title: 'Withdrawal broadcast',
          message: `Your ${request.netAmount.toFixed(2)} ${request.currency} withdrawal has been broadcast to ${request.network}. View: ${explorerUrl}`,
          kind: 'info',
        },
      });

      return txHash;
    } catch (e: any) {
      this.logger.error(`Failed to broadcast withdrawal ${requestId}: ${e?.message}`);

      // Mark as failed in system but don't reject to avoid reversing balance
      await this.prisma.notification.create({
        data: {
          userId: request.userId,
          title: 'Withdrawal broadcast failed',
          message: `Failed to broadcast your withdrawal: ${e?.message}. Support will contact you.`,
          kind: 'error',
        },
      });

      throw e;
    }
  }

  private getExplorerUrl(network: string, txHash: string): string {
    const net = String(network).toUpperCase();
    if (net === 'TRC20' || net === 'TRC20-USDT') {
      const isMainnet = !process.env.TRON_PROVIDER_URL?.includes('shasta');
      const base = isMainnet
        ? 'https://tronscan.org/#/transaction/'
        : 'https://shasta.tronscan.org/#/transaction/';
      return `${base}${txHash}`;
    }
    if (net === 'BEP20' || net === 'BEP20-USDT') {
      return `https://bscscan.com/tx/${txHash}`;
    }
    if (net === 'ERC20' || net === 'ERC20-USDT') {
      return `https://etherscan.io/tx/${txHash}`;
    }
    return txHash;
  }

  /**
   * Monitor withdrawal status and complete when settled
   */
  async monitorAndCompleteWithdrawals() {
    const broadcasted = await this.prisma.withdrawalRequest.findMany({
      where: {
        status: 'APPROVED',
        broadcastAt: { not: null },
        txHash: { not: null },
        completedAt: null,
      },
      include: { user: true },
    });

    for (const request of broadcasted) {
      try {
        // In production, check blockchain confirmation status here
        // For mock, mark as completed after 30 seconds
        const timeElapsed = Date.now() - (request.broadcastAt?.getTime() || 0);
        if (timeElapsed > 30000) {
          await this.completeWithdrawal(request.id);
        }
      } catch (error) {
        this.logger.error(`Error monitoring withdrawal ${request.id}: ${error}`);
      }
    }
  }

  /**
   * Mark withdrawal as completed (settled on blockchain)
   */
  private async completeWithdrawal(requestId: string) {
    const request = await this.prisma.withdrawalRequest.findUnique({
      where: { id: requestId },
    });

    if (!request) return;

    const updated = await this.prisma.withdrawalRequest.update({
      where: { id: requestId },
      data: { completedAt: new Date() },
    });

    // Create completion notification
    await this.prisma.notification.create({
      data: {
        userId: request.userId,
        title: 'Withdrawal completed',
        message: `Your ${request.netAmount.toFixed(2)} ${request.currency} has been received on ${request.network}. Transaction: ${request.txHash}`,
        kind: 'success',
      },
    });

    this.logger.log(`Withdrawal ${requestId} completed on blockchain`);
  }

  /**
   * Get user's withdrawal history
   */
  async getUserWithdrawals(userId: string, limit = 20) {
    return this.prisma.withdrawalRequest.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  /**
   * Generate mock transaction hash (for development/testing)
   */
  private async generateMockTxHash(network: string, amount: number): Promise<string> {
    // In production, replace with actual blockchain API calls
    const prefix = {
      'TRC20-USDT': '0x',
      'BEP20-USDT': '0x',
      'ERC20-USDT': '0x',
    }[network] || '0x';

    const randomHash = Array.from({ length: 64 }, () =>
      Math.floor(Math.random() * 16).toString(16),
    ).join('');

    return prefix + randomHash;
  }
}

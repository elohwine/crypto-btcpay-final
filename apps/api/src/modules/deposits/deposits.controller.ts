import { Controller, Post, Body, Inject, Get, Param, Req, UseGuards, HttpException, HttpStatus } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateDepositDto, DirectDepositDto } from './dto/deposits.dto';
import { DepositsService, IncomingTransfer } from './deposits.service';

/**
 * Deposit flow
 *
 * 1. POST /api/deposits            -> we hand out the platform address, the exact
 *                                     amount to send and an expiry. The user can
 *                                     pay from ANY wallet or exchange.
 * 2. (automatic) chain watcher     -> sees the transfer land, confirms the deposit.
 * 3. POST /api/deposits/direct     -> optional fallback: the user pastes the
 *                                     transaction id and we verify it on-chain.
 *
 * Users with a linked browser wallet (TronLink) can still pay in one click; the
 * client sends the tx and reports it via /direct.
 */
@Controller('api/deposits')
export class DepositsController {
  constructor(
    @Inject('PRISMA') private prisma: PrismaClient,
    private deposits: DepositsService,
  ) {}

  private requireUser(req: any): string {
    const id = req?.user?.sub;
    if (!id) throw new HttpException('unauthorized', HttpStatus.UNAUTHORIZED);
    return String(id);
  }

  @Get('networks')
  async availableNetworks() {
    const caps = await this.deposits.getNetworkCapabilities();
    return {
      ...caps,
      expiryMinutes: this.deposits.getExpiryMinutes(),
      minAmount: this.deposits.getMinAmount(),
    };
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  async create(@Body() body: CreateDepositDto, @Req() req: any) {
    const userId = this.requireUser(req);
    const network = this.deposits.normalizeNetwork(body?.network || 'TRC20');
    if (!network) {
      return { error: 'unsupported network', supported: ['TRC20', 'BEP20', 'ERC20'] };
    }
    const currency = String(body?.currency || 'USDT').toUpperCase();
    if (currency !== 'USDT') {
      return { error: 'Only USDT deposits are supported right now.' };
    }

    const amount = Number(body?.amount);
    const minAmount = this.deposits.getMinAmount();
    if (!Number.isFinite(amount) || amount <= 0) {
      return { error: 'Enter an amount greater than 0.' };
    }
    if (amount < minAmount) {
      return { error: `The minimum deposit is ${minAmount} USDT.` };
    }

    const capability = await this.deposits.getNetworkCapability(network);
    if (!capability?.available || !capability.address) {
      return {
        error: `${network} deposits are temporarily unavailable.`,
        action: 'configure_network',
        reason: capability?.reason || 'network unavailable',
      };
    }

    // Optional sender wallet (linked wallet flow). Never used as the destination.
    const senderRaw = body?.senderAddress || body?.walletAddress || null;
    let senderAddress: string | null = null;
    if (senderRaw) {
      if (!this.deposits.isValidAddressForNetwork(senderRaw, network)) {
        return { error: `That wallet address is not a valid ${network} address.` };
      }
      senderAddress = this.deposits.normalizeAddress(senderRaw, network);
      if (this.deposits.sameAddress(senderAddress, capability.address, network)) {
        return { error: 'Your wallet address cannot be the deposit address.' };
      }
    }

    const depositId = randomUUID();
    const expectedAmount = await this.deposits.allocateExpectedAmount(network, amount);
    const expiresAt = new Date(Date.now() + this.deposits.getExpiryMinutes() * 60 * 1000);

    const dep = await this.prisma.deposit.create({
      data: {
        id: depositId,
        userId,
        invoiceId: `manual-${depositId}`,
        amount,
        currency,
        status: 'PENDING',
        walletAddress: capability.address,
        network,
        expectedAmount,
        senderAddress,
        payFrom: body?.payFrom || (body?.payWithLinkedWallet ? 'tron' : 'wallet'),
        expiresAt,
        btcpayStatus: `NEW:${network}`,
      } as any,
    });
    console.log(`[Deposits] created id=${dep.id} user=${userId} network=${network} amount=${amount} expected=${expectedAmount} receiver=${capability.address}`);

    return this.deposits.toClient(dep, {
      autoSendSupported: capability.autoSendSupported,
      tokenDecimals: capability.tokenDecimals,
    });
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async myDeposits(@Req() req: any) {
    const userId = this.requireUser(req);
    const rows = await this.prisma.deposit.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 100 });
    return rows.map((r) => this.deposits.toClient(r));
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  async getDeposit(@Param('id') id: string, @Req() req: any) {
    const userId = this.requireUser(req);
    const dep = await this.prisma.deposit.findUnique({ where: { id } });
    if (!dep || dep.userId !== userId) return { error: 'not found' };
    return this.deposits.toClient(dep);
  }

  /**
   * "I've already sent it" — verify a transaction id on-chain and attach it to
   * one of the caller's deposits. Also used by the linked-wallet flow after the
   * browser wallet broadcasts the transfer.
   */
  @Post('direct')
  @UseGuards(JwtAuthGuard)
  async direct(@Body() body: DirectDepositDto, @Req() req: any) {
    const userId = this.requireUser(req);
    const txHash = String(body?.txHash || '').trim();
    if (!txHash) return { error: 'Enter the transaction id first.' };

    let network = this.deposits.normalizeNetwork(body?.network);
    let preferredDeposit: any = null;
    if (body?.depositId) {
      preferredDeposit = await this.prisma.deposit.findUnique({ where: { id: body.depositId } });
      if (!preferredDeposit || preferredDeposit.userId !== userId) return { error: 'Deposit not found.' };
      network = network || this.deposits.inferNetwork(preferredDeposit);
    }
    network = network || 'TRC20';

    const capability = await this.deposits.getNetworkCapability(network);
    if (!capability?.available || !capability.address) {
      return { error: `${network} deposits are temporarily unavailable.` };
    }

    // Fast path: already recorded.
    const existing = await this.prisma.deposit.findFirst({ where: { txHash } });
    if (existing) {
      if (existing.userId !== userId) return { error: 'This transaction has already been used for another deposit.' };
      return { ok: true, ...this.deposits.toClient(existing) };
    }

    // Verify on-chain. The token contract is always the configured one; a client
    // may not substitute a different token.
    const transfer: IncomingTransfer = await this.deposits.verifyTransfer(network, txHash);

    const result = await this.deposits.claimTransferForUser(userId, transfer, preferredDeposit?.id || null);
    if (!result.ok) return { error: result.error };
    return { ok: true, ...this.deposits.toClient(result.deposit) };
  }

  // Kept for older clients; the receiving address now comes from GET /networks.
  @Get('store/current/tron-address')
  async getCurrentStoreTronAddress() {
    const cap = await this.deposits.getNetworkCapability('TRC20');
    if (cap?.address) return { ok: true, address: cap.address, network: 'tron' };
    return { ok: false, message: cap?.reason || 'No TRC20 address configured' };
  }
}

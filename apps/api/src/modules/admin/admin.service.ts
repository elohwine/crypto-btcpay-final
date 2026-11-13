import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { DepositsService } from '../deposits/deposits.service';
import { AdminAnnouncementDto, AdminDepositsDto, AdminPageDto, AdminVerifyDepositDto, AdminWithdrawalsDto } from './admin.dto';

const userIdentity = { id: true, email: true, name: true } as const;

function paging(query: AdminPageDto) {
  return { skip: (query.page - 1) * query.pageSize, take: query.pageSize };
}

function page<T>(items: T[], total: number, query: AdminPageDto) {
  return { items, total, page: query.page, pageSize: query.pageSize };
}

function contains(value: string): Prisma.StringFilter {
  return { contains: value, mode: 'insensitive' };
}

@Injectable()
export class AdminService {
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly payments: DepositsService,
  ) {}

  async overview() {
    const [users, pendingDeposits, reviewDeposits, pendingWithdrawals, approvedWithdrawals, balances, compounding] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.deposit.count({ where: { status: 'PENDING' } }),
      this.prisma.deposit.count({ where: { status: 'PENDING_REVIEW' } }),
      this.prisma.withdrawalRequest.aggregate({ where: { status: 'PENDING' }, _count: true, _sum: { amount: true } }),
      this.prisma.withdrawalRequest.count({ where: { status: 'APPROVED', completedAt: null } }),
      this.prisma.spotBalance.groupBy({ by: ['currency'], _sum: { available: true, locked: true }, orderBy: { currency: 'asc' } }),
      this.prisma.portfolio.aggregate({ _sum: { compoundingBalance: true } }),
    ]);
    return {
      users, pendingDeposits, reviewDeposits,
      pendingWithdrawals: pendingWithdrawals._count,
      pendingWithdrawalAmount: pendingWithdrawals._sum.amount || 0,
      approvedWithdrawals,
      balances: balances.map((b) => ({ currency: b.currency, available: b._sum.available || 0, locked: b._sum.locked || 0 })),
      compoundingUSDT: compounding._sum.compoundingBalance || 0,
    };
  }

  async deposits(query: AdminDepositsDto) {
    const where: Prisma.DepositWhereInput = {
      status: query.status,
      userId: query.userId,
      ...(query.q ? { OR: [
        { id: contains(query.q) }, { txHash: contains(query.q) },
        { user: { email: contains(query.q) } },
      ] } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.deposit.findMany({ where, ...paging(query), include: { user: { select: userIdentity } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }),
      this.prisma.deposit.count({ where }),
    ]);
    return page(items.map((d) => ({ ...d, explorerUrl: this.payments.getExplorerTxUrl(this.payments.inferNetwork(d), d.txHash) })), total, query);
  }

  async reviewDeposit(id: string, actorId: string, note: string) {
    return this.prisma.$transaction(async (tx) => {
      const deposit = await tx.deposit.findUnique({ where: { id } });
      if (!deposit) throw new NotFoundException('Deposit not found');
      return tx.adminAuditLog.create({
        data: { actorId, action: 'DEPOSIT_REVIEWED', targetType: 'deposit', targetId: id, details: { note, status: deposit.status } },
      });
    });
  }

  async verifyDeposit(id: string, actorId: string, input: AdminVerifyDepositDto) {
    const deposit = await this.prisma.deposit.findUnique({ where: { id } });
    if (!deposit) throw new NotFoundException('Deposit not found');
    if (!['PENDING', 'PENDING_REVIEW', 'EXPIRED'].includes(deposit.status)) {
      throw new ConflictException('Only pending, flagged, or expired deposits can be verified');
    }
    const network = this.payments.inferNetwork(deposit);
    const transfer = await this.payments.verifyTransfer(network, input.txHash);
    if (!deposit.walletAddress || !this.payments.sameAddress(deposit.walletAddress, transfer.to, network)) {
      throw new BadRequestException('Verified payment does not match this deposit receiving address');
    }
    const expected = deposit.expectedAmount ?? deposit.amount;
    if (Math.abs(transfer.amount - expected) >= 1e-6 && Math.abs(transfer.amount - deposit.amount) >= 1e-6) {
      throw new BadRequestException('Verified payment amount does not match this deposit; investigate before crediting');
    }
    if (deposit.senderAddress && !this.payments.sameAddress(deposit.senderAddress, transfer.from, network)) {
      throw new BadRequestException('Verified sender does not match the sender recorded for this deposit');
    }
    const conflicting = await this.prisma.deposit.findFirst({
      where: { id: { not: id }, network, expectedAmount: transfer.amount, status: { in: ['PENDING', 'PENDING_REVIEW', 'EXPIRED'] } },
      select: { id: true },
    });
    if (conflicting) throw new ConflictException('Payment amount also matches another deposit; investigate ownership first');
    return this.payments.confirmDeposit(id, {
      txHash: transfer.txHash, amount: transfer.amount, senderAddress: transfer.from, network, source: 'onchain-admin',
    }, { actorId, note: input.note });
  }

  async withdrawals(query: AdminWithdrawalsDto) {
    const where: Prisma.WithdrawalRequestWhereInput = {
      status: query.status, userId: query.userId,
      ...(query.q ? { OR: [{ id: contains(query.q) }, { txHash: contains(query.q) }, { user: { email: contains(query.q) } }] } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.withdrawalRequest.findMany({
        where, ...paging(query), orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: { user: { select: { ...userIdentity, walletAddress: true } } },
      }),
      this.prisma.withdrawalRequest.count({ where }),
    ]);
    return page(items, total, query);
  }

  async users(query: AdminPageDto) {
    const where: Prisma.UserWhereInput = query.q
      ? { OR: [{ id: contains(query.q) }, { email: contains(query.q) }, { name: contains(query.q) }] } : {};
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where, ...paging(query), orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: { ...userIdentity, role: true, createdAt: true, _count: { select: { deposits: true, withdrawalRequests: true } } },
      }),
      this.prisma.user.count({ where }),
    ]);
    return page(items, total, query);
  }

  async user(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        ...userIdentity, role: true, phone: true, walletAddress: true, createdAt: true,
        spotBalances: { select: { currency: true, available: true, locked: true } },
        portfolio: { select: { compoundingBalance: true } },
        _count: { select: { deposits: true, withdrawalRequests: true, ledger: true } },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async transactions(query: AdminPageDto) {
    const where: Prisma.LedgerEntryWhereInput = {
      userId: query.userId,
      ...(query.q ? { OR: [
        { refId: contains(query.q) }, { refType: contains(query.q) },
        { account: contains(query.q) }, { user: { email: contains(query.q) } },
      ] } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.ledgerEntry.findMany({ where, ...paging(query), include: { user: { select: userIdentity } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }),
      this.prisma.ledgerEntry.count({ where }),
    ]);
    // Historical ledger sources use different scales; preserve exact units rather than invent a combined balance.
    return page(items.map((entry) => ({ ...entry, deltaMinor: entry.deltaMinor.toString() })), total, query);
  }

  async audit(query: AdminPageDto) {
    const where: Prisma.AdminAuditLogWhereInput = query.q ? {
      OR: [{ targetId: contains(query.q) }, { action: contains(query.q) }, { actor: { email: contains(query.q) } }],
    } : {};
    const [items, total] = await Promise.all([
      this.prisma.adminAuditLog.findMany({ where, ...paging(query), include: { actor: { select: userIdentity } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }),
      this.prisma.adminAuditLog.count({ where }),
    ]);
    return page(items, total, query);
  }

  async announcements(query: AdminPageDto) {
    const where = { userId: null, ...(query.q ? { title: contains(query.q) } : {}) };
    const [items, total] = await Promise.all([
      this.prisma.notification.findMany({ where, ...paging(query), orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }),
      this.prisma.notification.count({ where }),
    ]);
    return page(items, total, query);
  }

  async announce(actorId: string, input: AdminAnnouncementDto) {
    return this.prisma.$transaction(async (tx) => {
      const announcement = await tx.notification.create({ data: { title: input.title, message: input.message, kind: 'info', userId: null } });
      await tx.adminAuditLog.create({
        data: {
          actorId, action: 'ANNOUNCEMENT_PUBLISHED', targetType: 'notification', targetId: announcement.id,
          details: { title: input.title, message: input.message, audience: 'all-users' },
        },
      });
      return announcement;
    });
  }
}

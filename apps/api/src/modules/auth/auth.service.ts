import { Inject, Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { SignupDto, LoginDto } from './dto/auth.dto';
import { creditDueDrops } from './compounding-drop';
import * as bcrypt from 'bcryptjs';
import { JwtService } from '@nestjs/jwt';
import { randomBytes } from 'crypto';

@Injectable()
export class AuthService {
  constructor(
    @Inject('PRISMA') private prisma: PrismaClient,
    private jwtService: JwtService,
  ) {}

  async signup(dto: SignupDto) {
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) {
      throw new HttpException('Email already registered', HttpStatus.BAD_REQUEST);
    }
    const hashed = await bcrypt.hash(dto.password, 10);
    const user = await this.prisma.user.create({ data: {
      email: dto.email, 
      password: hashed, 
      name: dto.name,
      dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
      phone: dto.phone
    } });
    const db: any = this.prisma as any;
    await db.portfolio.create({
      data: {
        userId: user.id,
        compoundingBalance: 0,
      },
    });

    if (dto.inviteCode) {
      const inviter = await this.findUserByInviteCode(dto.inviteCode);
      if (inviter && inviter.id !== user.id) {
        await db.referral
          .create({
            data: {
              inviterUserId: inviter.id,
              invitedUserId: user.id,
              level: 1,
            },
          })
          .catch(() => null);
      }
    }

    const tokens = await this.getTokens(user.id, user.email);
    await this.saveRefreshToken(user.id, tokens.refreshToken);
    return { user: { id: user.id, email: user.email, role: user.role, name: user.name, dateOfBirth: user.dateOfBirth, phone: user.phone, walletAddress: user.walletAddress }, ...tokens };
  }

  async validateUser(email: string, pass: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) return null;
    const ok = await bcrypt.compare(pass, user.password);
    if (!ok) return null;
    return user;
  }

  async login(dto: LoginDto) {
    const user = await this.validateUser(dto.email, dto.password);
    if (!user) throw new HttpException('Invalid credentials', HttpStatus.UNAUTHORIZED);
    const tokens = await this.getTokens(user.id, user.email);
    await this.saveRefreshToken(user.id, tokens.refreshToken);
    return { user: { id: user.id, email: user.email, role: user.role, name: user.name, walletAddress: user.walletAddress }, ...tokens };
  }

  private async getTokens(userId: string, email: string) {
    const payload = { sub: userId, email };
    const accessToken = await this.jwtService.signAsync(payload);
    const refreshToken = randomBytes(64).toString('hex');
    return { accessToken, refreshToken };
  }

  private async saveRefreshToken(userId: string, refreshToken: string) {
    const hash = await bcrypt.hash(refreshToken, 10);
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30); // 30 days
    await this.prisma.refreshToken.create({ data: { tokenHash: hash, userId, expiresAt } });
  }

  async refresh(refreshToken: string) {
    // find candidate tokens that are not revoked and not expired
    const candidates = await this.prisma.refreshToken.findMany({ where: { revoked: false, expiresAt: { gt: new Date() } }, include: { user: true } });
    for (const c of candidates) {
      const match = await bcrypt.compare(refreshToken, c.tokenHash);
      if (match) {
        // revoke the used token
        await this.prisma.refreshToken.update({ where: { id: c.id }, data: { revoked: true } });
        // issue new tokens
        const tokens = await this.getTokens(c.userId, c.user.email);
        await this.saveRefreshToken(c.userId, tokens.refreshToken);
        return { user: { id: c.user.id, email: c.user.email, role: c.user.role, name: c.user.name, walletAddress: c.user.walletAddress }, ...tokens };
      }
    }
    throw new HttpException('Refresh token invalid', HttpStatus.UNAUTHORIZED);
  }

  async logout(userId: string) {
    // revoke all refresh tokens for user
    await this.prisma.refreshToken.updateMany({ where: { userId }, data: { revoked: true } });
    return { ok: true };
  }

  async me(userId: string) {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true, role: true, name: true, dateOfBirth: true, phone: true, walletAddress: true, createdAt: true } });
    return u;
  }

  private normalizeWalletAddress(value: string) {
    return String(value || '').trim();
  }

  private isTronAddress(value: string) {
    return /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(value);
  }

  private isEvmAddress(value: string) {
    return /^0x[a-fA-F0-9]{40}$/.test(value);
  }

  private validateWalletByNetwork(address: string, network: string) {
    const n = String(network || '').toUpperCase();
    if (n.includes('TRC20')) {
      return this.isTronAddress(address);
    }
    if (n.includes('ERC20') || n.includes('BEP20')) {
      return this.isEvmAddress(address);
    }
    return this.isTronAddress(address) || this.isEvmAddress(address);
  }

  async updateWalletAddress(userId: string, walletAddress: string) {
    const normalized = this.normalizeWalletAddress(walletAddress);
    if (!normalized) {
      throw new HttpException('walletAddress is required', HttpStatus.BAD_REQUEST);
    }
    if (!this.validateWalletByNetwork(normalized, 'GENERIC')) {
      throw new HttpException('Invalid wallet address format', HttpStatus.BAD_REQUEST);
    }

    const next = await this.prisma.user.update({
      where: { id: userId },
      data: { walletAddress: normalized },
      select: {
        id: true,
        email: true,
        name: true,
        dateOfBirth: true,
        phone: true,
        walletAddress: true,
        createdAt: true,
      },
    });

    return next;
  }

  private getInviteCode(seed: string) {
    return seed
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .slice(0, 8)
      .padEnd(8, 'X');
  }

  private normalizeInviteCode(value?: string): string {
    const raw = String(value ?? '').trim();
    if (!raw) return '';

    let candidate = raw;

    try {
      if (/^https?:\/\//i.test(raw)) {
        const parsed = new URL(raw);
        candidate =
          parsed.searchParams.get('invite_code') ||
          parsed.searchParams.get('inviteCode') ||
          parsed.pathname.split('/').filter(Boolean).pop() ||
          raw;
      } else if (raw.includes('invite_code=') || raw.includes('inviteCode=')) {
        const match = raw
          .split(/[?&]/)
          .find((part) => part.toLowerCase().startsWith('invite_code=') || part.toLowerCase().startsWith('invitecode='));
        candidate = match ? match.split('=').slice(1).join('=') : raw;
      }
    } catch {
      // fall through to raw parsing below
    }

    const clean = candidate
      .replace(/^.*(?:invite_code|inviteCode)[=]/i, '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase();

    return clean.slice(0, 8).padEnd(8, 'X');
  }

  private async findUserByInviteCode(inviteCode: string) {
    const normalized = this.normalizeInviteCode(inviteCode);
    if (!normalized) return null;
    const db: any = this.prisma as any;
    const users = await db.user.findMany({
      select: { id: true },
      take: 5000,
      orderBy: { createdAt: 'desc' },
    });
    return users.find((u: any) => this.getInviteCode(u.id) === normalized) || null;
  }

  private async ensurePortfolio(userId: string) {
    const db: any = this.prisma as any;
    return db.portfolio.upsert({
      where: { userId },
      create: { userId, compoundingBalance: 0 },
      update: {},
    });
  }

  async portfolio(userId: string) {
    const db: any = this.prisma as any;
    await creditDueDrops(db, userId, new Date());
    const [portfolio, balances] = await Promise.all([
      this.ensurePortfolio(userId),
      db.spotBalance.findMany({
        where: { userId, currency: 'USDT' },
        take: 1,
      }),
    ]);
    const earnings = Number(balances?.[0]?.available || 0);
    return {
      compounding: Number(portfolio.compoundingBalance || 0),
      earnings,
    };
  }

  async transferToCompounding(userId: string, currency: string, amount: number) {
    const db: any = this.prisma as any;
    const c = String(currency || 'USDT').toUpperCase();
    const transferAmount = Number(amount || 0);
    if (c !== 'USDT') {
      throw new HttpException('Only USDT transfers are supported', HttpStatus.BAD_REQUEST);
    }
    if (!Number.isFinite(transferAmount) || transferAmount <= 0) {
      throw new HttpException('Invalid transfer amount', HttpStatus.BAD_REQUEST);
    }

    return db.$transaction(async (tx: any) => {
      await tx.portfolio.upsert({
        where: { userId },
        create: { userId, compoundingBalance: 0 },
        update: {},
      });

      const balance = await tx.spotBalance.findUnique({
        where: { userId_currency: { userId, currency: c } },
      });
      const available = Number(balance?.available || 0);
      if (available < transferAmount) {
        throw new HttpException('Amount exceeds earnings account', HttpStatus.BAD_REQUEST);
      }

      await tx.spotBalance.update({
        where: { userId_currency: { userId, currency: c } },
        data: { available: { decrement: transferAmount } },
      });

      const portfolio = await tx.portfolio.update({
        where: { userId },
        data: { compoundingBalance: { increment: transferAmount } },
      });

      await tx.ledgerEntry.create({
        data: {
          userId,
          account: `Compounding:User:${userId}:USDT`,
          deltaMinor: BigInt(Math.round(transferAmount * 1e8)),
          currency: 'USDT',
          refType: 'transfer_to_compounding',
          refId: `${Date.now()}`,
        },
      });

      await tx.notification.create({
        data: {
          userId,
          title: 'Transfer completed',
          message: `${transferAmount.toFixed(2)} USDT moved to compounding.`,
          kind: 'success',
        },
      });

      return {
        ok: true,
        compounding: Number(portfolio.compoundingBalance || 0),
      };
    });
  }

  async requestWithdraw(userId: string, currency: string, amount: number, network: string) {
    const db: any = this.prisma as any;
    const c = String(currency || 'USDT').toUpperCase();
    const requestedAmount = Number(amount || 0);
    if (c !== 'USDT') {
      throw new HttpException('Only USDT withdrawals are supported', HttpStatus.BAD_REQUEST);
    }
    if (!Number.isFinite(requestedAmount) || requestedAmount < 5) {
      throw new HttpException('Minimum withdrawal is 5 USDT', HttpStatus.BAD_REQUEST);
    }

    const dailyLimit = 500;
    if (requestedAmount > dailyLimit) {
      throw new HttpException('Daily limit exceeded', HttpStatus.BAD_REQUEST);
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { walletAddress: true } });
    const walletAddress = this.normalizeWalletAddress(user?.walletAddress || '');
    if (!walletAddress) {
      throw new HttpException('Link wallet address first before requesting withdrawal', HttpStatus.BAD_REQUEST);
    }
    if (!this.validateWalletByNetwork(walletAddress, network)) {
      throw new HttpException(`Linked wallet address is not valid for ${network}`, HttpStatus.BAD_REQUEST);
    }

    return db.$transaction(async (tx: any) => {
      const [portfolio, balance] = await Promise.all([
        tx.portfolio.upsert({
          where: { userId },
          create: { userId, compoundingBalance: 0 },
          update: {},
        }),
        tx.spotBalance.findUnique({
          where: { userId_currency: { userId, currency: c } },
        }),
      ]);

      const available = Number(balance?.available || 0);
      if (available < requestedAmount) {
        throw new HttpException('Amount exceeds earnings account', HttpStatus.BAD_REQUEST);
      }
      if (Number(portfolio.compoundingBalance || 0) <= 10) {
        throw new HttpException('Compounding account must stay above 10 USDT', HttpStatus.BAD_REQUEST);
      }

      const fee = Number((requestedAmount * 0.05).toFixed(8));
      const netAmount = Number((requestedAmount - fee).toFixed(8));

      await tx.spotBalance.update({
        where: { userId_currency: { userId, currency: c } },
        data: { available: { decrement: requestedAmount } },
      });

      const request = await tx.withdrawalRequest.create({
        data: {
          userId,
          amount: requestedAmount,
          currency: c,
          network,
          fee,
          netAmount,
          status: 'PENDING',
        },
      });

      await tx.ledgerEntry.create({
        data: {
          userId,
          account: `Withdraw:User:${userId}:USDT`,
          deltaMinor: BigInt(Math.round(requestedAmount * -1 * 1e8)),
          currency: 'USDT',
          refType: 'withdraw_request',
          refId: request.id,
        },
      });

      await tx.notification.create({
        data: {
          userId,
          title: 'Withdrawal requested',
          message: `${requestedAmount.toFixed(2)} USDT withdrawal submitted on ${network}.`,
          kind: 'info',
        },
      });

      return { ok: true, request };
    });
  }

  async statements(userId: string) {
    const db: any = this.prisma as any;
    const [deposits, transfers, withdrawals] = await Promise.all([
      db.deposit.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 300,
        select: {
          id: true,
          amount: true,
          status: true,
          createdAt: true,
        },
      }),
      db.ledgerEntry.findMany({
        where: { userId, refType: { in: ['transfer_to_compounding', 'compounding_drop'] } },
        orderBy: { createdAt: 'desc' },
        take: 300,
        select: {
          id: true,
          deltaMinor: true,
          createdAt: true,
          refType: true,
        },
      }),
      db.withdrawalRequest.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 300,
        select: {
          id: true,
          amount: true,
          status: true,
          createdAt: true,
        },
      }),
    ]);

    const rows = [
      ...deposits.map((d: any) => ({
        id: `dep-${d.id}`,
        source: 'DEPOSIT',
        wallet: 'earnings',
        direction: 'IN',
        amount: Number(d.amount || 0),
        status: d.status,
        createdAt: d.createdAt,
      })),
      ...transfers.map((t: any) => ({
        id: `xfer-${t.id}`,
        source: t.refType === 'compounding_drop' ? 'EARNINGS_DROP' : 'TRANSFER_IN',
        wallet: t.refType === 'compounding_drop' ? 'earnings' : 'compounding',
        direction: t.refType === 'compounding_drop' ? 'IN' : 'OUT',
        amount: Math.abs(Number(t.deltaMinor || 0) / 1e8),
        status: 'RECORDED',
        createdAt: t.createdAt,
      })),
      ...withdrawals.map((w: any) => ({
        id: `wd-${w.id}`,
        source: 'WITHDRAW_REQUEST',
        wallet: 'earnings',
        direction: 'OUT',
        amount: Number(w.amount || 0),
        status: w.status,
        createdAt: w.createdAt,
      })),
    ]
      .sort((a: any, b: any) => +new Date(b.createdAt) - +new Date(a.createdAt));

    return rows;
  }

  async teamOverview(userId: string, origin?: string) {
    const me = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!me) {
      throw new HttpException('User not found', HttpStatus.NOT_FOUND);
    }

    const inviteCode = this.getInviteCode(me.id);
    const normalizedOrigin = (origin || '').replace(/\/$/, '');
    const inviteLink = `${normalizedOrigin}/auth/register?invite_code=${encodeURIComponent(inviteCode)}`;

    const db: any = this.prisma as any;
    const referrals = await db.referral.findMany({
      where: { inviterUserId: userId },
      include: {
        invited: {
          select: { id: true, name: true, email: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });

    const downlineUserIds = referrals.map((r: any) => r.invitedUserId);
    const [deposits, withdrawals] = downlineUserIds.length
      ? await Promise.all([
          db.deposit.findMany({
            where: {
              userId: { in: downlineUserIds },
              status: { in: ['CONFIRMED', 'PAID'] },
            },
            select: { userId: true, amount: true },
          }),
          db.withdrawalRequest.findMany({
            where: {
              userId: { in: downlineUserIds },
              status: 'APPROVED',
            },
            select: { userId: true, amount: true },
          }),
        ])
      : [[], []];

    const depositByUser = new Map<string, number>();
    for (const d of deposits as any[]) {
      depositByUser.set(
        d.userId,
        Number((depositByUser.get(d.userId) || 0) + Number(d.amount || 0))
      );
    }

    const withdrawnByUser = new Map<string, number>();
    for (const w of withdrawals as any[]) {
      withdrawnByUser.set(
        w.userId,
        Number((withdrawnByUser.get(w.userId) || 0) + Number(w.amount || 0))
      );
    }

    const downlines = referrals.map((r: any) => {
      const capital = Number(depositByUser.get(r.invitedUserId) || 0);
      const commission = Number((capital * 0.03).toFixed(2));
      return {
        id: r.invited.id,
        name: r.invited.name || r.invited.email,
        level: 'L1' as const,
        capital,
        commission,
        status: capital > 0 ? ('Active' as const) : ('Pending' as const),
      };
    });

    const teamCapital = downlines.reduce((sum: number, d: any) => sum + d.capital, 0);
    const commission = downlines.reduce((sum: number, d: any) => sum + d.commission, 0);
    const withdrawn = Array.from(withdrawnByUser.values()).reduce((s, v) => s + v, 0);

    return {
      inviteCode,
      inviteLink,
      stats: {
        teamSize: downlines.length,
        teamCapital,
        withdrawn,
        commission,
      },
      rewardStructure: [
        { level: 'L1', firstDepositPct: 10, payoutPct: 3 },
        { level: 'L2', firstDepositPct: 5, payoutPct: 2 },
        { level: 'L3', firstDepositPct: 2, payoutPct: 1 },
      ],
      downlines,
    };
  }

  async meNotifications(userId: string) {
    const db: any = this.prisma as any;
    const [user, deposits, messages] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { createdAt: true },
      }),
      this.prisma.deposit.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: {
          id: true,
          amount: true,
          currency: true,
          status: true,
          createdAt: true,
        },
      }),
      db.notification.findMany({
        where: {
          OR: [{ userId }, { userId: null }],
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: {
          id: true,
          title: true,
          message: true,
          kind: true,
          createdAt: true,
        },
      }),
    ]);

    if (!user) {
      throw new HttpException('User not found', HttpStatus.NOT_FOUND);
    }

    const depositEvents = deposits.map((d) => {
      const amount = Number(d.amount || 0).toFixed(2);
      const base = {
        id: `deposit-${d.id}`,
        createdAt: d.createdAt,
      };

      if (d.status === 'CONFIRMED' || d.status === 'PAID') {
        return {
          ...base,
          kind: 'success',
          title: 'Deposit confirmed',
          message: `Your ${amount} ${d.currency} deposit is settled and credited.`,
        };
      }

      if (d.status === 'FAILED') {
        return {
          ...base,
          kind: 'warning',
          title: 'Deposit failed',
          message: `Your ${amount} ${d.currency} deposit could not be confirmed.`,
        };
      }

      return {
        ...base,
        kind: 'info',
        title: 'Deposit pending',
        message: `Your ${amount} ${d.currency} deposit is awaiting network confirmation.`,
      };
    });

    const welcomeEvent = {
      id: 'account-welcome',
      kind: 'info',
      title: 'Account active',
      message: 'Your account is active. Use deposit to start compounding.',
      createdAt: user.createdAt,
    };

    const feedMessages = (messages || []).map((m: any) => ({
      id: `msg-${m.id}`,
      kind: m.kind || 'info',
      title: m.title,
      message: m.message,
      createdAt: m.createdAt,
    }));

    return [...feedMessages, ...depositEvents, welcomeEvent]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 25);
  }

  async withdrawalHistory(userId: string) {
    const db: any = this.prisma as any;
    return db.withdrawalRequest.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        amount: true,
        netAmount: true,
        fee: true,
        currency: true,
        network: true,
        status: true,
        txHash: true,
        createdAt: true,
        approvedAt: true,
        broadcastAt: true,
        completedAt: true,
      },
    });
  }
}

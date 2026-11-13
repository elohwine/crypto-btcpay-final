import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { creditDueDrops } from './compounding-drop';

@Injectable()
export class CompoundingDropService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CompoundingDropService.name);
  private timer: NodeJS.Timeout | null = null;
  private sweeping = false;

  constructor(@Inject('PRISMA') private prisma: PrismaClient) {}

  onModuleInit() {
    const interval = Math.max(30_000, Number(process.env.COMPOUNDING_DROP_INTERVAL_MS || 60_000));
    this.timer = setInterval(() => void this.sweep(), interval);
    if (typeof this.timer.unref === 'function') this.timer.unref();
    setTimeout(() => void this.sweep(), 4_000).unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async sweep(now = new Date()) {
    if (this.sweeping) return;
    this.sweeping = true;
    try {
      await this.sweepOnce(now);
    } finally {
      this.sweeping = false;
    }
  }

  private async sweepOnce(now: Date) {
    const db: any = this.prisma as any;
    const rows = await db.portfolio.findMany({
      where: { compoundingBalance: { gte: 10 } },
      select: { userId: true },
    });
    for (const row of rows) {
      try {
        const result = await creditDueDrops(db, row.userId, now);
        if (result.credited > 0) {
          this.logger.log(`credited ${result.credited} USDT across ${result.drops} drop(s) for ${row.userId}`);
        }
      } catch (e: any) {
        this.logger.warn(`drop failed for ${row.userId}: ${e?.message || e}`);
      }
    }
  }
}

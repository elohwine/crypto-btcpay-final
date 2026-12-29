import { appendFileSync } from 'fs';

const DROP_HOURS_UTC = [7, 15];
const MAX_CATCHUP = 4;

const RATE_TIERS = [
  { min: 50, max: 499, rate: 3.0 },
  { min: 500, max: 1799, rate: 3.2 },
  { min: 1800, max: 2999, rate: 3.4 },
  { min: 3000, max: 5499, rate: 3.6 },
  { min: 5500, max: 9999, rate: 3.8 },
  { min: 10000, max: null as number | null, rate: 4.0 },
];

export function dailyRate(balance: number): number {
  const matched = RATE_TIERS.find((tier) => {
    const upperOk = tier.max == null ? true : balance <= tier.max;
    return balance >= tier.min && upperOk;
  });
  return matched ? matched.rate : 0;
}

/** Half of the daily rate, paid at each of the two daily drops. */
export function sessionProfit(balance: number): number {
  const rate = dailyRate(balance);
  if (rate <= 0 || !(balance > 0)) return 0;
  return Number(((balance * (rate / 100)) / 2).toFixed(8));
}

/** Drop instants strictly after `after` and at or before `now`, oldest first. */
export function dueDropInstants(after: Date, now: Date): Date[] {
  const drops: Date[] = [];
  const cursor = new Date(Date.UTC(after.getUTCFullYear(), after.getUTCMonth(), after.getUTCDate()));
  const horizon = now.getTime() + 24 * 3600 * 1000;
  while (cursor.getTime() <= horizon && drops.length < 40) {
    for (const hour of DROP_HOURS_UTC) {
      const drop = new Date(cursor);
      drop.setUTCHours(hour, 0, 0, 0);
      if (drop.getTime() > after.getTime() && drop.getTime() <= now.getTime()) {
        drops.push(drop);
      }
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return drops.slice(-MAX_CATCHUP);
}

export async function creditDueDrops(db: any, userId: string, now = new Date()) {
  const portfolio = await db.portfolio.findUnique({ where: { userId } });
  if (!portfolio) return { credited: 0, drops: 0 };
  const after = portfolio.lastDropAt ? new Date(portfolio.lastDropAt) : new Date(portfolio.createdAt);
  const drops = dueDropInstants(after, now);
  let credited = 0;
  let paidDrops = 0;
  for (const drop of drops) {
    const refId = `${userId}:${drop.toISOString()}`;
    let paid = 0;
    try {
      paid = await db.$transaction(async (tx: any) => {
        const current = await tx.portfolio.findUnique({ where: { userId } });
        if (!current) return 0;
        const amount = sessionProfit(Number(current.compoundingBalance || 0));
        if (amount <= 0) return 0;
        // The ledger row is the idempotency key. Insert it before the balance
        // moves. A second sweep hits the unique index and adds nothing.
        await tx.ledgerEntry.create({
          data: {
            userId,
            account: `Earnings:User:${userId}:USDT`,
            deltaMinor: BigInt(Math.round(amount * 1e8)),
            currency: 'USDT',
            refType: 'compounding_drop',
            refId,
          },
        });
        await tx.spotBalance.upsert({
          where: { userId_currency: { userId, currency: 'USDT' } },
          create: { userId, currency: 'USDT', available: amount, locked: 0, creditedDeposits: 0 },
          update: { available: { increment: amount } },
        });
        await tx.notification.create({
          data: {
            userId,
            title: 'Earnings added',
            message: `${amount.toFixed(4)} USDT from your compounding session was added to your earnings.`,
            kind: 'success',
          },
        });
        await tx.$executeRaw`
          UPDATE "Portfolio"
          SET "lastDropAt" = ${drop}
          WHERE "userId" = ${userId}
            AND ("lastDropAt" IS NULL OR "lastDropAt" < ${drop})
        `;
        return amount;
      });
    } catch (e: any) {
      if (e?.code !== 'P2002') throw e;
      paid = 0;
      await db.$executeRaw`
        UPDATE "Portfolio"
        SET "lastDropAt" = ${drop}
        WHERE "userId" = ${userId}
          AND ("lastDropAt" IS NULL OR "lastDropAt" < ${drop})
      `;
    }
    if (paid > 0) {
      credited = Number((credited + paid).toFixed(8));
      paidDrops += 1;
      // #region agent log
      try { appendFileSync('/home/eloh/PROJECTS/crypto-btcpay-final/.cursor/debug-0c6170.log', JSON.stringify({sessionId:'0c6170',hypothesisId:'A',location:'compounding-drop.ts:credit',message:'session profit credited to earnings',data:{amount:paid,drop:drop.toISOString(),compounding:Number(portfolio.compoundingBalance||0)},timestamp:Date.now()})+'\n'); } catch {}
      // #endregion
    } else {
      // #region agent log
      try { appendFileSync('/home/eloh/PROJECTS/crypto-btcpay-final/.cursor/debug-0c6170.log', JSON.stringify({sessionId:'0c6170',runId:'post-fix',hypothesisId:'A',location:'compounding-drop.ts:skip',message:'session already paid',data:{drop:drop.toISOString()},timestamp:Date.now()})+'\n'); } catch {}
      // #endregion
    }
  }
  return { credited, drops: paidDrops };
}

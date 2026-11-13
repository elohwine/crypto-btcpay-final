export type RateTier = {
  min: number;
  max: number | null;
  rate: number;
};

export const RATE_TIERS: RateTier[] = [
  { min: 10, max: 499, rate: 4.0 },
  { min: 500, max: 1799, rate: 4.2 },
  { min: 1800, max: 2999, rate: 4.4 },
  { min: 3000, max: 5499, rate: 4.6 },
  { min: 5500, max: 9999, rate: 4.8 },
  { min: 10000, max: null, rate: 5.0 },
];

export const compoundingStorageKey = (userId: string) =>
  `compounding_balance_${userId}`;

export const transferLogStorageKey = (userId: string) =>
  `compounding_transfer_log_${userId}`;

export type TransferLogItem = {
  id: string;
  kind: "TRANSFER_IN" | "WITHDRAW_REQUEST";
  amount: number;
  currency: string;
  createdAt: string;
  note?: string;
};

export function getDailyRate(compoundingBalance: number): number {
  const matched = RATE_TIERS.find((tier) => {
    const lowerOk = compoundingBalance >= tier.min;
    const upperOk = tier.max == null ? true : compoundingBalance <= tier.max;
    return lowerOk && upperOk;
  });
  return matched ? matched.rate : 0;
}

export function getNextDropDate(now = new Date()): Date {
  const d = new Date(now);
  const utcHour = d.getUTCHours();
  const utcMinutes = d.getUTCMinutes();

  const next = new Date(d);
  const asMinutes = utcHour * 60 + utcMinutes;
  const dropOne = 7 * 60; // 08:00 UK in BST season ~ 07:00 UTC
  const dropTwo = 15 * 60; // 16:00 UK in BST season ~ 15:00 UTC

  if (asMinutes < dropOne) {
    next.setUTCHours(7, 0, 0, 0);
    return next;
  }
  if (asMinutes < dropTwo) {
    next.setUTCHours(15, 0, 0, 0);
    return next;
  }
  next.setUTCDate(next.getUTCDate() + 1);
  next.setUTCHours(7, 0, 0, 0);
  return next;
}

export function formatCountdown(target: Date, now = new Date()): string {
  const ms = Math.max(0, target.getTime() - now.getTime());
  const total = Math.floor(ms / 1000);
  const hours = Math.floor(total / 3600)
    .toString()
    .padStart(2, "0");
  const mins = Math.floor((total % 3600) / 60)
    .toString()
    .padStart(2, "0");
  const secs = (total % 60).toString().padStart(2, "0");
  return `${hours}:${mins}:${secs}`;
}

export function getInviteCode(seed: string): string {
  return seed
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase()
    .slice(0, 8)
    .padEnd(8, "X");
}

export function readCompoundingBalance(userId: string): number {
  try {
    const raw = localStorage.getItem(compoundingStorageKey(userId));
    const n = Number(raw || 0);
    return Number.isFinite(n) ? Math.max(0, n) : 0;
  } catch {
    return 0;
  }
}

export function writeCompoundingBalance(userId: string, value: number): void {
  localStorage.setItem(compoundingStorageKey(userId), String(Math.max(0, value)));
}

export function appendTransferLog(userId: string, item: TransferLogItem): void {
  try {
    const key = transferLogStorageKey(userId);
    const raw = localStorage.getItem(key) || "[]";
    const parsed: TransferLogItem[] = JSON.parse(raw);
    parsed.unshift(item);
    localStorage.setItem(key, JSON.stringify(parsed.slice(0, 300)));
  } catch {
    // Ignore local persistence failures.
  }
}

export function readTransferLog(userId: string): TransferLogItem[] {
  try {
    const key = transferLogStorageKey(userId);
    const raw = localStorage.getItem(key) || "[]";
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as TransferLogItem[];
  } catch {
    return [];
  }
}

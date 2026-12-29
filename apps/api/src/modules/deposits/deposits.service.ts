import { BadRequestException, ConflictException, Inject, Injectable, Logger } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { TronService } from '../tron/tron.service';
import { EvmService } from '../evm/evm.service';

export const DEPOSIT_NETWORKS = ['TRC20', 'BEP20', 'ERC20'] as const;
export type DepositNetwork = (typeof DEPOSIT_NETWORKS)[number];

export type NetworkCapability = {
  key: DepositNetwork;
  label: string;
  available: boolean;
  /** true when a browser wallet can be used to pay in one click */
  autoSendSupported: boolean;
  /** platform receiving address (never the user's own wallet) */
  address: string | null;
  tokenContract: string | null;
  tokenDecimals: number;
  reason: string | null;
};

export type IncomingTransfer = {
  network: DepositNetwork;
  txHash: string;
  from: string | null;
  to: string | null;
  contract: string | null;
  amount: number | null;
};

const ACTIVE_CLAIM_STATUSES = ['PENDING', 'EXPIRED', 'PENDING_REVIEW'];
const AMOUNT_EPSILON = 1e-6;

@Injectable()
export class DepositsService {
  private readonly logger = new Logger(DepositsService.name);

  constructor(
    @Inject('PRISMA') private prisma: PrismaClient,
    private tronService: TronService,
    private evmService: EvmService,
  ) {}

  async verifyTransfer(network: DepositNetwork, txHash: string): Promise<IncomingTransfer & { amount: number }> {
    txHash = txHash.trim().toLowerCase();
    const capability = await this.getNetworkCapability(network);
    if (!capability?.available || !capability.address || !capability.tokenContract) {
      throw new BadRequestException(`${network} deposits are temporarily unavailable`);
    }
    const verified = network === 'TRC20'
      ? await this.tronService.verifyTx(txHash)
      : await this.evmService.verifyErc20Transfer({ network, txHash, expectedContract: capability.tokenContract });
    if (!verified?.ok) throw new BadRequestException('No successful confirmed transfer found; try again after network confirmation');
    if (!this.sameAddress(capability.tokenContract, verified.contract, network)) {
      throw new BadRequestException('Transaction is not the configured USDT token');
    }
    if (!this.sameAddress(capability.address, verified.to, network)) {
      throw new BadRequestException('Transaction was not sent to the platform receiving address');
    }
    const amount = Number(verified.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new BadRequestException('Verified transfer must have a positive amount');
    if (network !== 'TRC20') {
      const latest = await this.evmService.getLatestBlockNumber(network);
      const block = Number(verified.block);
      const required = Math.max(1, Number(process.env.EVM_MIN_CONFIRMATIONS || 3));
      if (!Number.isFinite(block) || latest - block < required) {
        throw new BadRequestException('Payment needs more network confirmations');
      }
    }
    return {
      network, txHash,
      from: this.normalizeAddress(verified.from, network),
      to: this.normalizeAddress(verified.to, network),
      contract: this.normalizeAddress(verified.contract, network),
      amount,
    };
  }

  // ---------------------------------------------------------------------------
  // Network helpers
  // ---------------------------------------------------------------------------

  normalizeNetwork(value: string | null | undefined): DepositNetwork | null {
    const n = String(value || '').toUpperCase().trim();
    return (DEPOSIT_NETWORKS as readonly string[]).includes(n) ? (n as DepositNetwork) : null;
  }

  isValidAddressForNetwork(address: string | null | undefined, network: string) {
    const value = String(address || '').trim();
    const n = String(network || '').toUpperCase();
    if (!value) return false;
    if (n === 'TRC20') return /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(value);
    if (n === 'BEP20' || n === 'ERC20') return /^0x[a-fA-F0-9]{40}$/.test(value);
    return false;
  }

  normalizeAddress(address: string | null | undefined, network: string) {
    if (!address) return null;
    const n = String(network || '').toUpperCase();
    const value = String(address).trim();
    if (n === 'BEP20' || n === 'ERC20') return value.toLowerCase();
    return value;
  }

  sameAddress(a: string | null | undefined, b: string | null | undefined, network: string) {
    const left = this.normalizeAddress(a, network);
    const right = this.normalizeAddress(b, network);
    if (!left || !right) return false;
    return left === right;
  }

  getTokenContract(network: string): string | null {
    const n = String(network || '').toUpperCase();
    if (n === 'TRC20') return process.env.TRC20_TOKEN_CONTRACT || null;
    if (n === 'BEP20') return process.env.BEP20_TOKEN_CONTRACT || null;
    if (n === 'ERC20') return process.env.ERC20_TOKEN_CONTRACT || null;
    return null;
  }

  getTokenDecimals(network: string): number {
    const n = String(network || '').toUpperCase();
    if (n === 'TRC20') return Number(process.env.TRON_USDT_DECIMALS || 6);
    if (n === 'BEP20') return Number(process.env.BEP20_TOKEN_DECIMALS || 18);
    if (n === 'ERC20') return Number(process.env.ERC20_TOKEN_DECIMALS || 6);
    return 6;
  }

  /** Ledger stores USDT in minor units with a fixed precision regardless of chain. */
  private getLedgerDecimals() {
    return Number(process.env.TRON_USDT_DECIMALS || 6);
  }

  getExplorerTxUrl(network: string | null | undefined, txHash: string | null | undefined) {
    if (!txHash) return null;
    const n = String(network || 'TRC20').toUpperCase();
    if (n === 'TRC20') {
      const tronNet =
        process.env.TRON_NETWORK ||
        (process.env.TRON_PROVIDER_URL && process.env.TRON_PROVIDER_URL.includes('shasta') ? 'shasta' : 'mainnet');
      const base = tronNet === 'mainnet' ? 'https://tronscan.org/#/transaction/' : 'https://shasta.tronscan.org/#/transaction/';
      return `${base}${txHash}`;
    }
    if (n === 'BEP20') return `${process.env.BSC_EXPLORER_TX_BASE || 'https://bscscan.com/tx/'}${txHash}`;
    if (n === 'ERC20') return `${process.env.ETH_EXPLORER_TX_BASE || 'https://etherscan.io/tx/'}${txHash}`;
    return null;
  }

  /** Legacy rows encode the network in btcpayStatus ("NEW:TRC20"). */
  inferNetwork(dep: { network?: string | null; btcpayStatus?: string | null }): DepositNetwork {
    const direct = this.normalizeNetwork(dep?.network);
    if (direct) return direct;
    const raw = String(dep?.btcpayStatus || '').toUpperCase();
    if (raw.includes(':BEP20')) return 'BEP20';
    if (raw.includes(':ERC20')) return 'ERC20';
    return 'TRC20';
  }

  private resolveTronReceiver(): { address: string | null; reason: string | null } {
    const address = process.env.TRON_DEFAULT_RECEIVER || null;
    if (address && this.isValidAddressForNetwork(address, 'TRC20')) return { address, reason: null };
    return { address: null, reason: 'configure TRON_DEFAULT_RECEIVER' };
  }

  private capabilitiesCache: { at: number; value: { networks: NetworkCapability[]; supported: NetworkCapability[] } } | null = null;

  async getNetworkCapabilities(): Promise<{ networks: NetworkCapability[]; supported: NetworkCapability[] }> {
    const ttl = Math.max(0, Number(process.env.DEPOSIT_NETWORKS_CACHE_MS || 60_000));
    if (this.capabilitiesCache && Date.now() - this.capabilitiesCache.at < ttl) return this.capabilitiesCache.value;
    const value = await this.computeNetworkCapabilities();
    this.capabilitiesCache = { at: Date.now(), value };
    return value;
  }

  private async computeNetworkCapabilities(): Promise<{ networks: NetworkCapability[]; supported: NetworkCapability[] }> {
    const trcContract = this.getTokenContract('TRC20');
    const tron = this.resolveTronReceiver();
    const trc: NetworkCapability = {
      key: 'TRC20',
      label: 'TRC20 (Tron)',
      available: Boolean(tron.address && trcContract && this.isValidAddressForNetwork(trcContract, 'TRC20')),
      autoSendSupported: true,
      address: tron.address,
      tokenContract: trcContract,
      tokenDecimals: this.getTokenDecimals('TRC20'),
      reason: null,
    };
    if (!trc.available) {
      trc.reason = tron.reason || (!trcContract ? 'configure TRC20_TOKEN_CONTRACT' : 'TRC20_TOKEN_CONTRACT is not a valid Tron address');
    }

    const evm = (key: 'BEP20' | 'ERC20', label: string, receiverEnv: string, rpcEnv: string): NetworkCapability => {
      const receiver = process.env[receiverEnv] || null;
      const rpc = process.env[rpcEnv] || null;
      const contract = this.getTokenContract(key);
      const available = Boolean(
        receiver &&
          this.isValidAddressForNetwork(receiver, key) &&
          rpc &&
          contract &&
          this.isValidAddressForNetwork(contract, key),
      );
      return {
        key,
        label,
        available,
        autoSendSupported: available,
        address: available ? this.normalizeAddress(receiver, key) : null,
        tokenContract: contract,
        tokenDecimals: this.getTokenDecimals(key),
        reason: available ? null : `configure ${receiverEnv}, ${rpcEnv}, and ${key}_TOKEN_CONTRACT`,
      };
    };

    const networks = [
      trc,
      evm('BEP20', 'BEP20 (BNB Smart Chain)', 'BEP20_DEFAULT_RECEIVER', 'BSC_RPC_URL'),
      evm('ERC20', 'ERC20 (Ethereum)', 'ERC20_DEFAULT_RECEIVER', 'ETH_RPC_URL'),
    ];
    return { networks, supported: networks.filter((n) => n.available) };
  }

  async getNetworkCapability(network: string) {
    const caps = await this.getNetworkCapabilities();
    return caps.networks.find((n) => n.key === String(network || '').toUpperCase()) || null;
  }

  // ---------------------------------------------------------------------------
  // Pending deposit creation helpers
  // ---------------------------------------------------------------------------

  getExpiryMinutes() {
    return Math.max(5, Number(process.env.DEPOSIT_EXPIRY_MINUTES || 120));
  }

  getLateMatchHours() {
    return Math.max(1, Number(process.env.DEPOSIT_LATE_MATCH_HOURS || 24));
  }

  getMinAmount() {
    return Math.max(50, Number(process.env.DEPOSIT_MIN_AMOUNT) || 50);
  }

  private roundTo(value: number, decimals: number) {
    const f = Math.pow(10, decimals);
    return Math.round(value * f) / f;
  }

  /**
   * Pick an amount the user must send so that a transfer landing on the shared
   * receiving address can be attributed to exactly one pending deposit.
   * The requested amount is used as-is when free; otherwise a small random
   * suffix (default: cents) is added. The user is always credited what actually
   * arrives, so the suffix never costs them anything.
   */
  async allocateExpectedAmount(network: DepositNetwork, requested: number): Promise<number> {
    const decimals = Math.min(6, Math.max(0, Number(process.env.DEPOSIT_UNIQUE_DECIMALS || 2)));
    const unit = Math.pow(10, -decimals);
    const base = this.roundTo(Math.ceil(requested / unit - 1e-9) * unit, decimals);

    const since = new Date(Date.now() - this.getLateMatchHours() * 3600 * 1000);
    const active = await this.prisma.deposit.findMany({
      where: {
        network,
        status: { in: ['PENDING', 'EXPIRED'] as any },
        createdAt: { gte: since },
        expectedAmount: { not: null },
      },
      select: { expectedAmount: true },
    });
    const taken = new Set(active.map((d) => this.roundTo(Number(d.expectedAmount), decimals)));

    if (!taken.has(base)) return base;

    const offsets = Array.from({ length: 99 }, (_, i) => i + 1).sort(() => Math.random() - 0.5);
    for (const k of offsets) {
      const candidate = this.roundTo(base + k * unit, decimals);
      if (!taken.has(candidate)) return candidate;
    }
    // Extremely unlikely: more than 99 collisions. Fall back to a wider spread.
    for (let k = 100; k < 10000; k++) {
      const candidate = this.roundTo(base + k * unit, decimals);
      if (!taken.has(candidate)) return candidate;
    }
    return base;
  }

  // ---------------------------------------------------------------------------
  // Confirmation (single place that posts to the ledger)
  // ---------------------------------------------------------------------------

  /**
   * Mark a deposit as CONFIRMED and post ledger entries exactly once.
   * Safe to call multiple times; returns the fresh deposit row.
   */
  async confirmDeposit(
    depositId: string,
    input: { txHash?: string | null; amount?: number | null; senderAddress?: string | null; network?: string | null; source: string },
    audit?: { actorId: string; note: string },
  ) {
    const txHash = input.txHash?.trim().toLowerCase();
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.deposit.findUnique({ where: { id: depositId } });
      if (!current) return null;
      if (current.status === 'CONFIRMED') {
        if (audit) throw new ConflictException('Deposit was already confirmed; refresh the list');
        return current;
      }

      if (txHash) {
        const clash = await tx.deposit.findFirst({ where: { txHash: { equals: txHash, mode: 'insensitive' }, NOT: { id: depositId } } });
        if (clash) {
          this.logger.warn(`txHash ${txHash} already attached to deposit ${clash.id}; refusing to confirm ${depositId}`);
          throw new ConflictException('Transaction is already attached to another deposit');
        }
      }

      const finalAmount = input.amount != null && Number.isFinite(Number(input.amount)) && Number(input.amount) > 0
        ? Number(input.amount)
        : Number(current.amount || 0);
      const network = this.normalizeNetwork(input.network) || this.inferNetwork(current);

      const updated = await tx.deposit.updateMany({
        where: { id: depositId, status: { not: 'CONFIRMED' } },
        data: {
          status: 'CONFIRMED',
          amount: finalAmount,
          txHash: txHash || current.txHash || null,
          senderAddress: input.senderAddress || current.senderAddress || null,
          network,
          btcpayStatus: `${input.source.toUpperCase()}:${network}`,
          confirmedAt: new Date(),
        },
      });
      if (updated.count === 0) {
        if (audit) throw new ConflictException('Deposit was already confirmed; refresh the list');
        return tx.deposit.findUnique({ where: { id: depositId } });
      }

      const decimals = this.getLedgerDecimals();
      const minor = Math.round(finalAmount * Math.pow(10, decimals));
      const currency = current.currency || 'USDT';
      await tx.ledgerEntry.createMany({ data: [
        { userId: null, account: `Assets:Custody:${currency}`, deltaMinor: BigInt(minor), currency, refType: 'deposit', refId: depositId },
        { userId: current.userId, account: `Liabilities:User:${current.userId}:${currency}`, deltaMinor: BigInt(-minor), currency, refType: 'deposit', refId: depositId },
      ] });
      if (audit) {
        await tx.adminAuditLog.create({ data: {
          actorId: audit.actorId, action: 'DEPOSIT_VERIFIED', targetType: 'deposit', targetId: depositId,
          details: { note: audit.note, previousStatus: current.status, txHash, amount: finalAmount, network },
        } });
      }
      if (txHash) {
        await this.rememberTransfer(
          {
            network, txHash,
            from: input.senderAddress || null,
            to: current.walletAddress || null,
            contract: this.getTokenContract(network),
            amount: finalAmount,
          },
          depositId, tx,
        );
      }
      return tx.deposit.findUnique({ where: { id: depositId } });
    }).catch((error: unknown) => {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('This transaction has already been credited; refresh before retrying');
      }
      throw error;
    });
  }

  /**
   * Persist every transfer we observe on a platform address, whether or not it
   * matched a deposit. This is the payment log (hash, sender, amount, time).
   */
  async rememberTransfer(transfer: IncomingTransfer, depositId?: string | null, db: Prisma.TransactionClient = this.prisma) {
    if (!transfer?.txHash) return;
    const link = depositId ? { depositId, matchedAt: new Date() } : {};
    await db.incomingTransfer.upsert({
      where: { network_txHash: { network: transfer.network, txHash: transfer.txHash } },
      create: {
        network: transfer.network,
        txHash: transfer.txHash,
        fromAddress: transfer.from,
        toAddress: transfer.to,
        contract: transfer.contract,
        amount: transfer.amount,
        ...link,
      },
      update: {
        ...(transfer.from ? { fromAddress: transfer.from } : {}),
        ...(transfer.to ? { toAddress: transfer.to } : {}),
        ...(transfer.contract ? { contract: transfer.contract } : {}),
        ...(transfer.amount != null ? { amount: transfer.amount } : {}),
        ...link,
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Matching
  // ---------------------------------------------------------------------------

  private amountsEqual(a: number | null | undefined, b: number | null | undefined) {
    if (a == null || b == null) return false;
    return Math.abs(Number(a) - Number(b)) < AMOUNT_EPSILON;
  }

  /**
   * Exact match on the unique "send exactly" amount first. Optionally fall back
   * to the originally requested amount when exactly one candidate asked for it
   * (covers users who ignored the cents suffix or whose exchange rounded it).
   */
  private pickByAmount<T extends { expectedAmount?: number | null; amount?: number | null; createdAt?: Date | null }>(
    candidates: T[],
    amount: number | null,
    allowRequestedFallback = true,
  ): T | null {
    if (amount == null) return null;
    const byExpected = candidates.filter((c) => this.amountsEqual(c.expectedAmount, amount));
    if (byExpected.length) return this.oldest(byExpected);
    if (!allowRequestedFallback) return null;
    const byRequested = candidates.filter((c) => this.amountsEqual(c.amount, amount));
    if (byRequested.length === 1) return byRequested[0];
    return null;
  }

  private oldest<T extends { createdAt?: Date | null }>(rows: T[]) {
    return [...rows].sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime())[0];
  }

  /**
   * Called by the chain watcher for every incoming token transfer to the
   * platform address. Attributes it to a pending deposit when unambiguous.
   */
  async processIncomingTransfer(transfer: IncomingTransfer): Promise<{ matched: boolean; depositId?: string; reason?: string }> {
    const network = transfer.network;
    if (!transfer.txHash) return { matched: false, reason: 'missing txHash' };

    const existing = await this.prisma.deposit.findFirst({ where: { txHash: transfer.txHash } });
    if (existing) {
      await this.rememberTransfer(transfer, existing.id);
      return { matched: true, depositId: existing.id, reason: 'already recorded' };
    }

    const configuredContract = this.getTokenContract(network);
    if (configuredContract && transfer.contract && !this.sameAddress(configuredContract, transfer.contract, network)) {
      await this.rememberTransfer(transfer, null);
      return { matched: false, reason: 'contract mismatch' };
    }

    const now = new Date();
    const lateSince = new Date(now.getTime() - this.getLateMatchHours() * 3600 * 1000);
    const candidates = await this.prisma.deposit.findMany({
      where: {
        network,
        status: { in: ['PENDING', 'EXPIRED'] as any },
        createdAt: { gte: lateSince },
      },
      orderBy: { createdAt: 'asc' },
    });

    const live = candidates.filter((c) => c.status === 'PENDING' && (!c.expiresAt || c.expiresAt > now));
    // Live requests may use the requested-amount fallback; expired ones must match exactly.
    const match = this.pickByAmount(live, transfer.amount, true) || this.pickByAmount(candidates, transfer.amount, false);
    if (!match) {
      await this.rememberTransfer(transfer, null);
      return { matched: false, reason: 'no pending deposit with this amount' };
    }
    if (match.walletAddress && transfer.to && !this.sameAddress(match.walletAddress, transfer.to, network)) {
      await this.rememberTransfer(transfer, null);
      return { matched: false, reason: 'receiver mismatch' };
    }

    const confirmed = await this.confirmDeposit(match.id, {
      txHash: transfer.txHash,
      amount: transfer.amount,
      senderAddress: transfer.from,
      network,
      source: 'onchain',
    });
    return { matched: Boolean(confirmed), depositId: confirmed?.id };
  }

  /**
   * A signed-in user tells us "I sent this transaction". The transfer has
   * already been verified on-chain by the caller.
   */
  async claimTransferForUser(
    userId: string,
    transfer: IncomingTransfer,
    preferredDepositId?: string | null,
  ): Promise<{ ok: boolean; deposit?: any; error?: string }> {
    const network = transfer.network;
    const existing = await this.prisma.deposit.findFirst({ where: { txHash: transfer.txHash } });
    if (existing) {
      if (existing.userId !== userId) return { ok: false, error: 'This transaction has already been used for another deposit.' };
      return { ok: true, deposit: existing };
    }

    const mine = await this.prisma.deposit.findMany({
      where: { userId, network, status: { in: ACTIVE_CLAIM_STATUSES as any } },
      orderBy: { createdAt: 'desc' },
    });
    const pool = preferredDepositId ? mine.filter((d) => d.id === preferredDepositId) : mine;

    let target = this.pickByAmount(pool, transfer.amount);
    if (!target && pool.length === 1) target = pool[0];
    if (!target && pool.length > 1 && transfer.amount != null) {
      // Closest requested amount, but only if reasonably close (within 20%).
      const sorted = [...pool].sort(
        (a, b) => Math.abs(Number(a.amount) - Number(transfer.amount)) - Math.abs(Number(b.amount) - Number(transfer.amount)),
      );
      const best = sorted[0];
      const tolerance = Math.max(0.5, Number(best.amount) * 0.2);
      if (Math.abs(Number(best.amount) - Number(transfer.amount)) <= tolerance) target = best;
    }

    if (!target) {
      // Does this payment belong to somebody else's pending deposit?
      const lateSince = new Date(Date.now() - this.getLateMatchHours() * 3600 * 1000);
      const others = await this.prisma.deposit.findMany({
        where: { network, status: { in: ['PENDING', 'EXPIRED'] as any }, createdAt: { gte: lateSince }, NOT: { userId } },
      });
      if (others.some((o) => this.amountsEqual(o.expectedAmount, transfer.amount))) {
        return { ok: false, error: "This payment matches a different deposit request, so we can't add it to your account automatically." };
      }
      if (!mine.length) {
        // No request from this user: hold for a manual check instead of crediting blindly.
        const held = await this.prisma.deposit.create({
          data: {
            userId,
            invoiceId: `tx-${transfer.txHash}`,
            txHash: transfer.txHash,
            amount: Number(transfer.amount || 0),
            currency: 'USDT',
            status: 'PENDING_REVIEW',
            network,
            walletAddress: this.normalizeAddress(transfer.to, network),
            senderAddress: transfer.from,
            btcpayStatus: `REVIEW:${network}`,
          } as any,
        });
        await this.rememberTransfer(transfer, held.id);
        return { ok: true, deposit: held };
      }
      target = pool[0] || mine[0];
    }

    const confirmed = await this.confirmDeposit(target.id, {
      txHash: transfer.txHash,
      amount: transfer.amount,
      senderAddress: transfer.from,
      network,
      source: 'onchain',
    });
    return { ok: true, deposit: confirmed };
  }

  /** Flip stale PENDING deposits to EXPIRED. They can still be matched for a while. */
  async expireStalePending() {
    const res = await this.prisma.deposit.updateMany({
      where: { status: 'PENDING', expiresAt: { lt: new Date() } },
      data: { status: 'EXPIRED' as any },
    });
    if (res.count) this.logger.log(`expired ${res.count} stale pending deposit(s)`);
    return res.count;
  }

  // ---------------------------------------------------------------------------
  // Presentation
  // ---------------------------------------------------------------------------

  toClient(dep: any, extra: Record<string, any> = {}) {
    if (!dep) return null;
    const network = this.inferNetwork(dep);
    const expiresAt = dep.expiresAt ? new Date(dep.expiresAt) : null;
    const expired = dep.status === 'EXPIRED' || (dep.status === 'PENDING' && expiresAt != null && expiresAt.getTime() < Date.now());
    return {
      depositId: dep.id,
      status: dep.status,
      network,
      currency: dep.currency,
      amount: dep.amount,
      expectedAmount: dep.expectedAmount ?? dep.amount,
      receiveAddress: dep.walletAddress || null,
      // legacy alias
      walletAddress: dep.walletAddress || null,
      senderAddress: dep.senderAddress || null,
      payFrom: dep.payFrom || null,
      tokenContract: this.getTokenContract(network),
      txHash: dep.txHash || null,
      explorerUrl: this.getExplorerTxUrl(network, dep.txHash),
      expiresAt: expiresAt ? expiresAt.toISOString() : null,
      expired,
      createdAt: dep.createdAt,
      confirmedAt: dep.confirmedAt || null,
      ...extra,
    };
  }
}

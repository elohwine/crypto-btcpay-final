import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { TronService } from '../tron/tron.service';
import { EvmService } from '../evm/evm.service';
import { DepositsService, DepositNetwork } from './deposits.service';

type WatchedTransfer = {
  network: DepositNetwork;
  txHash: string;
  from: string | null;
  to: string | null;
  contract: string | null;
  amount: number | null;
};

/**
 * Polls the platform receiving addresses for incoming USDT transfers and
 * confirms matching pending deposits. This is what lets a user pay from any
 * wallet or exchange (Binance, OKX, Trust Wallet, ...) without telling us the
 * sending address or pasting a transaction id.
 *
 * Scan state lives in memory: on restart we re-scan the late-match window and
 * rely on the unique txHash constraint for idempotency.
 */
@Injectable()
export class DepositWatcherService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DepositWatcherService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private tronLastScanMs: number | null = null;
  private evmLastBlock: Partial<Record<DepositNetwork, number>> = {};
  /**
   * Transfers we saw but could not attribute yet (e.g. the user paid a few
   * seconds before pressing "Continue"). Retried every tick until they match
   * or fall outside the late-match window.
   */
  private unmatched = new Map<string, { transfer: WatchedTransfer; firstSeen: number }>();

  constructor(
    private deposits: DepositsService,
    private tron: TronService,
    private evm: EvmService,
  ) {}

  onModuleInit() {
    if (String(process.env.DEPOSIT_WATCHER_DISABLED || '').toLowerCase() === 'true') {
      this.logger.warn('deposit watcher disabled via DEPOSIT_WATCHER_DISABLED');
      return;
    }
    const interval = Math.max(10_000, Number(process.env.DEPOSIT_WATCH_INTERVAL_MS || 30_000));
    this.timer = setInterval(() => void this.tick(), interval);
    if (typeof this.timer.unref === 'function') this.timer.unref();
    // first pass shortly after boot so a restart does not delay confirmations
    setTimeout(() => void this.tick(), 3_000).unref?.();
    this.logger.log(`deposit watcher started (every ${Math.round(interval / 1000)}s)`);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** One scan of every enabled network. Exposed so an operator can trigger it. */
  async tick() {
    if (this.running) return;
    this.running = true;
    try {
      await this.deposits.expireStalePending();
      const caps = await this.deposits.getNetworkCapabilities();
      for (const net of caps.supported) {
        try {
          if (net.key === 'TRC20') await this.scanTron(net.address!, net.tokenContract!);
          else await this.scanEvm(net.key, net.address!, net.tokenContract!);
        } catch (e: any) {
          this.logger.warn(`${net.key} scan failed: ${e?.message || e}`);
        }
      }
      await this.retryUnmatched();
    } catch (e: any) {
      this.logger.warn(`watcher tick failed: ${e?.message || e}`);
    } finally {
      this.running = false;
    }
  }

  private async scanTron(receiver: string, contract: string) {
    const lateMs = this.deposits.getLateMatchHours() * 3600 * 1000;
    const overlapMs = 10 * 60 * 1000;
    const since = this.tronLastScanMs == null ? Date.now() - lateMs : this.tronLastScanMs - overlapMs;
    const startedAt = Date.now();
    const transfers = await this.tron.listIncomingTransfers(receiver, contract, since);
    for (const t of transfers) {
      if (!t.txHash) continue;
      if (!this.deposits.sameAddress(t.to, receiver, 'TRC20')) continue;
      await this.handle({ network: 'TRC20', txHash: t.txHash, from: t.from, to: t.to, contract: t.contract, amount: t.amount });
    }
    this.tronLastScanMs = startedAt;
  }

  private async scanEvm(network: DepositNetwork, receiver: string, contract: string) {
    if (!this.evm.isConfigured(network)) return;
    const latest = await this.evm.getLatestBlockNumber(network);
    const confirmations = Math.max(0, Number(process.env.EVM_MIN_CONFIRMATIONS || 3));
    const safeHead = latest - confirmations;
    const lookback = Math.max(100, Number(process.env.EVM_WATCH_LOOKBACK_BLOCKS || 5000));
    const last = this.evmLastBlock[network];
    const fromBlock = last == null ? Math.max(0, safeHead - lookback) : Math.max(0, last - 20);
    if (fromBlock > safeHead) return;
    const transfers = await this.evm.listIncomingTransfers(network, receiver, contract, fromBlock, safeHead);
    for (const t of transfers) {
      if (!t.txHash) continue;
      await this.handle({ network, txHash: t.txHash, from: t.from, to: t.to, contract: t.contract, amount: t.amount });
    }
    this.evmLastBlock[network] = safeHead;
  }

  private async handle(transfer: WatchedTransfer) {
    const key = `${transfer.network}:${transfer.txHash}`;
    const res = await this.deposits.processIncomingTransfer(transfer);
    if (res.matched) {
      this.unmatched.delete(key);
      if (res.reason !== 'already recorded') {
        this.logger.log(`${transfer.network} ${transfer.txHash} -> deposit ${res.depositId} (${transfer.amount} USDT)`);
      }
      return true;
    }
    if (!this.unmatched.has(key)) {
      if (this.unmatched.size < 2000) this.unmatched.set(key, { transfer, firstSeen: Date.now() });
      this.logger.warn(`unmatched ${transfer.network} transfer ${transfer.txHash} amount=${transfer.amount} from=${transfer.from}: ${res.reason}`);
    }
    return false;
  }

  private async retryUnmatched() {
    if (!this.unmatched.size) return;
    const ttl = this.deposits.getLateMatchHours() * 3600 * 1000;
    const cutoff = Date.now() - ttl;
    for (const [key, entry] of Array.from(this.unmatched.entries())) {
      if (entry.firstSeen < cutoff) {
        this.unmatched.delete(key);
        continue;
      }
      try {
        await this.handle(entry.transfer);
      } catch (e: any) {
        this.logger.warn(`retry ${key} failed: ${e?.message || e}`);
      }
    }
  }
}

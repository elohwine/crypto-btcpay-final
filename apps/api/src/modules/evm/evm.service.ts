import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import axios, { AxiosInstance } from 'axios';

type VerifyInput = {
  network: 'BEP20' | 'ERC20' | string;
  txHash: string;
  expectedContract?: string | null;
};

@Injectable()
export class EvmService {
  // keccak256("Transfer(address,address,uint256)")
  private readonly transferTopicFull =
    '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

  private getRpcUrl(network: string) {
    const n = String(network || '').toUpperCase();
    if (n === 'BEP20') return process.env.BSC_RPC_URL || '';
    if (n === 'ERC20') return process.env.ETH_RPC_URL || '';
    return '';
  }

  private getClient(network: string): AxiosInstance {
    const url = this.getRpcUrl(network);
    if (!url) {
      throw new HttpException(
        `RPC URL is not configured for ${network}`,
        HttpStatus.BAD_REQUEST,
      );
    }
    return axios.create({ baseURL: url, timeout: 20000 });
  }

  private async rpcCall(network: string, method: string, params: any[]) {
    const client = this.getClient(network);
    const payload = {
      jsonrpc: '2.0',
      id: Date.now(),
      method,
      params,
    };
    const res = await client.post('', payload);
    if (res?.data?.error) {
      throw new HttpException(
        `${network} RPC error: ${JSON.stringify(res.data.error)}`,
        HttpStatus.BAD_GATEWAY,
      );
    }
    return res?.data?.result;
  }

  private normalizeHexAddress(value: string | null | undefined) {
    if (!value) return null;
    const v = String(value).toLowerCase();
    if (!v.startsWith('0x') || v.length !== 42) return null;
    return v;
  }

  private parseAddressFromTopic(topic: string | null | undefined) {
    if (!topic) return null;
    const value = String(topic).toLowerCase();
    if (!value.startsWith('0x') || value.length !== 66) return null;
    return `0x${value.slice(26)}`;
  }

  private parseAmountFromData(data: string | null | undefined) {
    if (!data || !String(data).startsWith('0x')) return null;
    try {
      return BigInt(data);
    } catch {
      return null;
    }
  }

  isConfigured(network: string) {
    return Boolean(this.getRpcUrl(network));
  }

  async getLatestBlockNumber(network: string): Promise<number> {
    const hex = await this.rpcCall(network, 'eth_blockNumber', []);
    return parseInt(String(hex), 16);
  }

  private getDecimals(network: string) {
    return Number(
      String(network).toUpperCase() === 'BEP20'
        ? process.env.BEP20_TOKEN_DECIMALS || 18
        : process.env.ERC20_TOKEN_DECIMALS || 6,
    );
  }

  /**
   * List ERC-20 Transfer events of `contract` sent to `receiver` in the block range.
   * Public RPCs cap log ranges, so the range is scanned in chunks.
   */
  async listIncomingTransfers(network: string, receiver: string, contract: string, fromBlock: number, toBlock: number) {
    const to = this.normalizeHexAddress(receiver);
    const token = this.normalizeHexAddress(contract);
    if (!to || !token) {
      throw new HttpException('receiver and contract must be 0x addresses', HttpStatus.BAD_REQUEST);
    }
    const paddedTo = `0x${to.slice(2).padStart(64, '0')}`;
    const chunk = Math.max(100, Number(process.env.EVM_LOG_CHUNK_BLOCKS || 2000));
    const decimals = this.getDecimals(network);
    const out: Array<{ txHash: string; from: string | null; to: string | null; contract: string | null; amount: number | null; block: number }> = [];

    for (let start = fromBlock; start <= toBlock; start += chunk) {
      const end = Math.min(toBlock, start + chunk - 1);
      const logs = await this.rpcCall(network, 'eth_getLogs', [
        {
          address: token,
          topics: [this.transferTopicFull, null, paddedTo],
          fromBlock: `0x${start.toString(16)}`,
          toBlock: `0x${end.toString(16)}`,
        },
      ]);
      for (const log of Array.isArray(logs) ? logs : []) {
        if (log?.removed) continue;
        const topics = Array.isArray(log?.topics) ? log.topics : [];
        const raw = this.parseAmountFromData(log?.data);
        out.push({
          txHash: log?.transactionHash,
          from: this.parseAddressFromTopic(topics[1]),
          to: this.parseAddressFromTopic(topics[2]),
          contract: this.normalizeHexAddress(log?.address),
          amount: raw != null ? Number(raw) / Math.pow(10, decimals) : null,
          block: parseInt(String(log?.blockNumber || '0x0'), 16),
        });
      }
    }
    return out;
  }

  async verifyErc20Transfer(input: VerifyInput) {
    const network = String(input.network || '').toUpperCase();
    if (!['BEP20', 'ERC20'].includes(network)) {
      throw new HttpException(
        `Unsupported EVM network: ${network}`,
        HttpStatus.BAD_REQUEST,
      );
    }

    const txHash = String(input.txHash || '').trim();
    if (!txHash) {
      throw new HttpException('txHash required', HttpStatus.BAD_REQUEST);
    }

    const expectedContract = this.normalizeHexAddress(input.expectedContract || undefined);

    const [receipt, tx] = await Promise.all([
      this.rpcCall(network, 'eth_getTransactionReceipt', [txHash]),
      this.rpcCall(network, 'eth_getTransactionByHash', [txHash]),
    ]);

    if (!receipt || !tx) {
      return { ok: false, raw: { receipt, tx } };
    }

    if (receipt.status !== '0x1') {
      return { ok: false, raw: { receipt, tx } };
    }

    const logs = Array.isArray(receipt.logs) ? receipt.logs : [];
    const matched = logs.find((log: any) => {
      const address = this.normalizeHexAddress(log?.address);
      const topics = Array.isArray(log?.topics) ? log.topics : [];
      const topic0 = String(topics?.[0] || '').toLowerCase();
      if (topic0 !== this.transferTopicFull) return false;
      if (expectedContract && address !== expectedContract) return false;
      return true;
    });

    if (!matched) {
      return { ok: false, raw: { receipt, tx }, error: 'no matching transfer log' };
    }

    const topics = Array.isArray(matched.topics) ? matched.topics : [];
    const from = this.parseAddressFromTopic(topics[1]);
    const to = this.parseAddressFromTopic(topics[2]);
    const amountRaw = this.parseAmountFromData(matched.data);
    const decimals = Number(
      network === 'BEP20'
        ? process.env.BEP20_TOKEN_DECIMALS || 18
        : process.env.ERC20_TOKEN_DECIMALS || 6,
    );

    let amount: number | null = null;
    if (amountRaw != null) {
      const denom = Math.pow(10, decimals);
      amount = Number(amountRaw) / denom;
    }

    return {
      ok: true,
      from,
      to,
      amount,
      amountRaw: amountRaw ? amountRaw.toString() : null,
      contract: this.normalizeHexAddress(matched.address),
      raw: { receipt, tx },
      confirmations: receipt.blockNumber ? 1 : 0,
      block: receipt.blockNumber,
    };
  }
}

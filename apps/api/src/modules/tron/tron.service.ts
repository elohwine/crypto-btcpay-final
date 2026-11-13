import { Injectable, HttpException, HttpStatus, Logger } from '@nestjs/common';
import axios from 'axios';

@Injectable()
export class TronService {
  private readonly logger = new Logger(TronService.name);
  private provider = process.env.TRON_PROVIDER_URL || 'https://api.trongrid.io';
  private apiKey = process.env.TRON_PROVIDER_KEY || '';
  private client = null as any;
  // default USDT on TRON decimals
  private defaultDecimals = Number(process.env.TRON_USDT_DECIMALS || 6);

  constructor(){
    this.reloadClient();
  }

  reloadClient(){
    this.provider = process.env.TRON_PROVIDER_URL || this.provider;
    this.apiKey = process.env.TRON_PROVIDER_KEY || this.apiKey;
    this.client = axios.create({ baseURL: this.provider, timeout: 15000, headers: this.apiKey ? { 'TRON-PRO-API-KEY': this.apiKey } : {} });
  }

  // Normalize token transfer amount using decimals
  private normalizeAmount(rawAmount: any, decimals?: number){
    const dec = typeof decimals === 'number' ? decimals : this.defaultDecimals;
    // rawAmount is usually integer string
    const n = Number(rawAmount);
    if(Number.isNaN(n)) return null;
    return n / Math.pow(10, dec);
  }

  // Verify a TRC-20 transfer by txHash. Returns { ok, to, amount, contract, raw }
  async verifyTx(txHash: string){
    if(!txHash) throw new HttpException('txHash required', HttpStatus.BAD_REQUEST);
    try {
      // Use TronScan API for better TRC20 transaction info
      const network = process.env.TRON_NETWORK || (process.env.TRON_PROVIDER_URL && process.env.TRON_PROVIDER_URL.includes('shasta') ? 'shasta' : 'mainnet');
      const tronscanBase = network === 'mainnet' ? 'https://apilist.tronscan.org' : 'https://shastapi.tronscan.org';
      const url = `${tronscanBase}/api/transaction-info?hash=${txHash}`;
      
      const resp = await this.client.get(url);
      const tx = resp.data;
      
      // Basic mined + executed checks
      if (!tx) {
        return { ok: false, raw: tx };
      }

      // tronscan may return `confirmed: false` even when confirmations are present
      // (different API semantics). Prefer confirmations >= 1 or explicit confirmed === true.
      const confirmations = (typeof tx.confirmations === 'number') ? tx.confirmations : (tx.confirmed ? 1 : 0);
      if (confirmations < 1 && tx.confirmed !== true) {
        return { ok: false, raw: tx };
      }

      // Ensure the contract execution succeeded (contractRet) when available
      if ((tx.contractRet || '').toString().toUpperCase() !== 'SUCCESS') {
        return { ok: false, raw: tx };
      }
      
      // Find TRC20 transfer info
      const tinfo = (tx.trc20TransferInfo && tx.trc20TransferInfo[0]) || (tx.tokenTransferInfo && tx.tokenTransferInfo[0]) || null;
      if (!tinfo) {
        return { ok: false, raw: tx };
      }
      
      // Extract transfer details
      const contract = tinfo.contract_address || tinfo.token_address;
      const to = tinfo.to_address;
      const from = tinfo.from_address || tx.ownerAddress || null;
      const amountStr = tinfo.amount_str;
      const decimals = tinfo.decimals || this.defaultDecimals;
      
      // Convert amount to human readable
      const amount = amountStr ? Number(amountStr) / Math.pow(10, decimals) : null;
      
      return { 
        ok: true, 
        from,
        to, 
        amount, 
        contract, 
        raw: tx,
        confirmations: tx.confirmations,
        block: tx.block
      };
      
    } catch (e: any) {
      if (e instanceof HttpException) throw e;
      const detail = e?.response?.data || e?.message || String(e);
      throw new HttpException(`TRON provider error: ${detail}`, HttpStatus.BAD_GATEWAY);
    }
  }

  /**
   * List confirmed incoming TRC-20 transfers to `receiver` for `contract`
   * since `minTimestampMs` (TronGrid account API).
   */
  async listIncomingTransfers(receiver: string, contract: string, minTimestampMs: number, limit = 200) {
    if (!receiver) throw new HttpException('receiver required', HttpStatus.BAD_REQUEST);
    const results: Array<{ txHash: string; from: string | null; to: string | null; contract: string | null; amount: number | null; timestamp: number }> = [];
    let fingerprint: string | null = null;
    let pages = 0;
    do {
      const params: Record<string, any> = {
        only_to: true,
        only_confirmed: true,
        limit: Math.min(200, limit),
        min_timestamp: Math.max(0, Math.floor(minTimestampMs)),
        order_by: 'block_timestamp,desc',
      };
      if (contract) params.contract_address = contract;
      if (fingerprint) params.fingerprint = fingerprint;
      const resp = await this.client.get(`/v1/accounts/${receiver}/transactions/trc20`, { params });
      const rows: any[] = Array.isArray(resp?.data?.data) ? resp.data.data : [];
      for (const row of rows) {
        if (String(row?.type || 'Transfer') !== 'Transfer') continue;
        const decimals = Number(row?.token_info?.decimals ?? this.defaultDecimals);
        const amount = row?.value != null ? this.normalizeAmount(row.value, decimals) : null;
        results.push({
          txHash: row?.transaction_id,
          from: row?.from || null,
          to: row?.to || null,
          contract: row?.token_info?.address || null,
          amount,
          timestamp: Number(row?.block_timestamp || 0),
        });
      }
      fingerprint = resp?.data?.meta?.fingerprint || null;
      pages++;
    } while (fingerprint && pages < 5 && results.length < limit);
    return results;
  }

  /**
   * Send USDT withdrawal to recipient address (requires TRON_PRIVATE_KEY)
   * Returns transaction hash on success
   */
  async sendUSDTO(toAddress: string, amount: number): Promise<string> {
    const privateKey = process.env.TRON_PRIVATE_KEY;
    if (!privateKey) {
      throw new HttpException('TRON_PRIVATE_KEY not configured', HttpStatus.INTERNAL_SERVER_ERROR);
    }

    const usdtContract = process.env.TRC20_TOKEN_CONTRACT;
    if (!usdtContract) {
      throw new HttpException('TRC20_TOKEN_CONTRACT not configured', HttpStatus.INTERNAL_SERVER_ERROR);
    }

    try {
      // Lazy load tronweb to avoid build-time dependency issues
      let TronWeb: any;
      try {
        TronWeb = require('tronweb');
      } catch {
        throw new HttpException('tronweb package not installed', HttpStatus.INTERNAL_SERVER_ERROR);
      }
      
      const fullHost = this.provider.includes('shasta') ? 'https://api.shasta.trongrid.io' : 'https://api.trongrid.io';
      const tronWeb = new TronWeb({
        fullHost,
        headers: this.apiKey ? { 'TRON-PRO-API-KEY': this.apiKey } : {},
        privateKey
      });

      // Validate recipient address
      if (!tronWeb.isAddress(toAddress)) {
        throw new HttpException('Invalid TRON address', HttpStatus.BAD_REQUEST);
      }

      const fromAddress = tronWeb.address.fromPrivateKey(privateKey);
      const recipient = tronWeb.address.toHex(toAddress);

      // Convert amount to token minor units (USDT has 6 decimals)
      const tokenAmount = Math.floor(amount * Math.pow(10, this.defaultDecimals)).toString();

      // Build transfer transaction
      const contract = await tronWeb.contract().at(usdtContract);
      
      // Create the transfer transaction
      const tx = await contract.transfer(recipient, tokenAmount).send({
        feeLimit: 100_000_000, // 100 TRX
      });

      return tx;
    } catch (e: any) {
      this.logger.error(`Failed to send USDT: ${e?.message}`);
      const detail = e?.message || String(e);
      throw new HttpException(`Failed to send USDT: ${detail}`, HttpStatus.BAD_GATEWAY);
    }
  }
}

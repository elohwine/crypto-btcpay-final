import { Controller, Post, Req, Res, Inject } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { BtcpayService } from '../btcpay/btcpay.service';
import { DepositsService } from '../deposits/deposits.service';

@Controller('api/webhooks')
export class WebhooksController {
  constructor(
    @Inject('PRISMA') private prisma: PrismaClient,
    private btcpayService: BtcpayService,
    private depositsService: DepositsService,
  ){}

  @Post('btcpay')
  async handleBtcpay(@Req() req, @Res() res){
    try {
      const sig = req.headers['btcpay-sig'] || req.headers['btcpay_sig'] || req.headers['btcpaysig'] || '';
      const raw = req.rawBody || Buffer.from('');
      console.log(`[Webhooks] received -> sig=${sig} rawLength=${raw?.length}`);
      const verified = this.btcpayService.verifySignature(raw, sig);
      const payload = req.body;
      const eventId = payload?.id || payload?.eventId || payload?.invoiceId || ('evt_' + Date.now());
      console.log(`[Webhooks] payload -> eventId=${eventId} payloadType=${payload?.type || payload?.event}`);
      // idempotency: upsert webhook event by eventId
      const existing = await this.prisma.webhookEvent.findUnique({ where: { eventId } });
      if(existing && existing.processed){ return res.json({ ok:true, reason:'already processed' }); }
      await this.prisma.webhookEvent.upsert({ where: { eventId }, create: { eventId, eventType: payload?.type || payload?.event || 'btcpay', payload }, update: { payload } });
      if(!verified){ console.warn('invalid webhook signature'); return res.status(400).json({ ok:false, reason:'invalid signature' }); }
      // process invoice status
      const status = payload?.status || payload?.data?.status;
      const invoiceId = payload?.invoiceId || payload?.id || payload?.data?.id;
      const normalized = String(status || '').toLowerCase();
      if(invoiceId && (normalized === 'complete' || normalized === 'paid' || normalized === 'settled')){
        const dep = await this.prisma.deposit.findUnique({ where: { invoiceId } });
        if(dep && dep.status !== 'CONFIRMED'){
          const paidAmount = payload?.data?.amount?.value != null ? Number(payload.data.amount.value) : null;
          await this.depositsService.confirmDeposit(dep.id, {
            amount: paidAmount && paidAmount > 0 ? paidAmount : null,
            source: 'btcpay',
          });
          console.log(`[Webhooks] deposit confirmed -> depositId=${dep.id} invoiceId=${invoiceId}`);
        }
      }
      await this.prisma.webhookEvent.update({ where: { eventId }, data: { processed: true } });
      return res.json({ ok:true });
    } catch(e){
      console.error(e);
      return res.status(500).json({ error: e.message });
    }
  }
}

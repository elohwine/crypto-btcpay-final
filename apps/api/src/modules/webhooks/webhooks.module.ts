import { Module } from '@nestjs/common';
import { WebhooksController } from './webhooks.controller';
import { BtcpayModule } from '../btcpay/btcpay.module';
import { PrismaModule } from '../../prisma/prisma.module';
import { DepositsModule } from '../deposits/deposits.module';

@Module({ imports: [BtcpayModule, PrismaModule, DepositsModule], controllers: [WebhooksController] })
export class WebhooksModule {}

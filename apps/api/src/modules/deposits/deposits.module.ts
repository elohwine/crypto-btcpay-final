import { Module } from '@nestjs/common';
import { DepositsController } from './deposits.controller';
import { DepositsService } from './deposits.service';
import { DepositWatcherService } from './deposit-watcher.service';
import { PrismaModule } from '../../prisma/prisma.module';
import { TronModule } from '../tron/tron.module';
import { EvmModule } from '../evm/evm.module';
import { LedgerModule } from '../ledger/ledger.module';

@Module({
  imports: [PrismaModule, TronModule, EvmModule, LedgerModule],
  controllers: [DepositsController],
  providers: [DepositsService, DepositWatcherService],
  exports: [DepositsService],
})
export class DepositsModule {}

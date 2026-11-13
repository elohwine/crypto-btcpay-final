import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { LedgerModule } from './modules/ledger/ledger.module';
import { DepositsModule } from './modules/deposits/deposits.module';
import { SpotModule } from './modules/spot/spot.module';
import { WithdrawalsModule } from './modules/withdrawals/withdrawals.module';
import { AdminModule } from './modules/admin/admin.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        '.env',          // apps/api/.env (local dev)
        '../../.env',    // repo root .env (docker compose / alternative dev)
      ],
    }),
    PrismaModule,
    AuthModule,
    LedgerModule,
    DepositsModule,
    SpotModule,
    WithdrawalsModule,
    AdminModule,
  ],
})
export class AppModule {}

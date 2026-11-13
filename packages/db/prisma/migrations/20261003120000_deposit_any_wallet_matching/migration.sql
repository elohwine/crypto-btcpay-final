-- AlterEnum
ALTER TYPE "DepositStatus" ADD VALUE IF NOT EXISTS 'EXPIRED';
ALTER TYPE "DepositStatus" ADD VALUE IF NOT EXISTS 'PENDING_REVIEW';

-- AlterTable
ALTER TABLE "Deposit"
  ADD COLUMN "network" TEXT,
  ADD COLUMN "expectedAmount" DOUBLE PRECISION,
  ADD COLUMN "senderAddress" TEXT,
  ADD COLUMN "expiresAt" TIMESTAMP(3);

-- Backfill network from the legacy "NEW:<NETWORK>" / "ONCHAIN:<NETWORK>" btcpayStatus encoding
UPDATE "Deposit"
SET "network" = CASE
  WHEN UPPER(COALESCE("btcpayStatus", '')) LIKE '%:BEP20' THEN 'BEP20'
  WHEN UPPER(COALESCE("btcpayStatus", '')) LIKE '%:ERC20' THEN 'ERC20'
  ELSE 'TRC20'
END
WHERE "network" IS NULL;

-- Pending deposits created before unique-amount matching existed: expect the requested amount
UPDATE "Deposit" SET "expectedAmount" = "amount" WHERE "expectedAmount" IS NULL AND "status" = 'PENDING';

-- CreateIndex
CREATE INDEX "Deposit_status_network_idx" ON "Deposit"("status", "network");
CREATE INDEX "Deposit_userId_status_idx" ON "Deposit"("userId", "status");

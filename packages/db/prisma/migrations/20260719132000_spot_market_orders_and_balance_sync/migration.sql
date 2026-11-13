-- AlterEnum
ALTER TYPE "SpotOrderType" ADD VALUE 'MARKET';

-- AlterTable
ALTER TABLE "SpotBalance" ADD COLUMN "creditedDeposits" DOUBLE PRECISION NOT NULL DEFAULT 0;
/*
  Warnings:

  - A unique constraint covering the columns `[txHash]` on the table `Deposit` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "SpotOrderSide" AS ENUM ('BUY', 'SELL');

-- CreateEnum
CREATE TYPE "SpotOrderType" AS ENUM ('LIMIT');

-- CreateEnum
CREATE TYPE "SpotOrderStatus" AS ENUM ('OPEN', 'PARTIALLY_FILLED', 'FILLED', 'CANCELLED');

-- AlterTable
ALTER TABLE "Deposit" ADD COLUMN     "txHash" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "dateOfBirth" TIMESTAMP(3),
ADD COLUMN     "phone" TEXT;

-- CreateTable
CREATE TABLE "RefreshToken" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revoked" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SpotOrder" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "side" "SpotOrderSide" NOT NULL,
    "type" "SpotOrderType" NOT NULL,
    "status" "SpotOrderStatus" NOT NULL DEFAULT 'OPEN',
    "price" DOUBLE PRECISION NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL,
    "remainingQuantity" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SpotOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SpotTrade" (
    "id" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "price" DOUBLE PRECISION NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL,
    "makerOrderId" TEXT NOT NULL,
    "takerOrderId" TEXT NOT NULL,
    "makerUserId" TEXT NOT NULL,
    "takerUserId" TEXT NOT NULL,
    "takerSide" "SpotOrderSide" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SpotTrade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SpotBalance" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "available" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "locked" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SpotBalance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RefreshToken_tokenHash_key" ON "RefreshToken"("tokenHash");

-- CreateIndex
CREATE INDEX "SpotOrder_symbol_side_status_price_createdAt_idx" ON "SpotOrder"("symbol", "side", "status", "price", "createdAt");

-- CreateIndex
CREATE INDEX "SpotOrder_userId_createdAt_idx" ON "SpotOrder"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "SpotTrade_symbol_createdAt_idx" ON "SpotTrade"("symbol", "createdAt");

-- CreateIndex
CREATE INDEX "SpotTrade_makerOrderId_idx" ON "SpotTrade"("makerOrderId");

-- CreateIndex
CREATE INDEX "SpotTrade_takerOrderId_idx" ON "SpotTrade"("takerOrderId");

-- CreateIndex
CREATE INDEX "SpotBalance_userId_idx" ON "SpotBalance"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SpotBalance_userId_currency_key" ON "SpotBalance"("userId", "currency");

-- CreateIndex
CREATE UNIQUE INDEX "Deposit_txHash_key" ON "Deposit"("txHash");

-- AddForeignKey
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpotOrder" ADD CONSTRAINT "SpotOrder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpotTrade" ADD CONSTRAINT "SpotTrade_makerOrderId_fkey" FOREIGN KEY ("makerOrderId") REFERENCES "SpotOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpotTrade" ADD CONSTRAINT "SpotTrade_takerOrderId_fkey" FOREIGN KEY ("takerOrderId") REFERENCES "SpotOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpotTrade" ADD CONSTRAINT "SpotTrade_makerUserId_fkey" FOREIGN KEY ("makerUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpotTrade" ADD CONSTRAINT "SpotTrade_takerUserId_fkey" FOREIGN KEY ("takerUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpotBalance" ADD CONSTRAINT "SpotBalance_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

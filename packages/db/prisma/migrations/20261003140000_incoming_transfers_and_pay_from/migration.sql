-- AlterTable
ALTER TABLE "Deposit" ADD COLUMN "payFrom" TEXT;

-- CreateTable
CREATE TABLE "IncomingTransfer" (
    "id" TEXT NOT NULL,
    "network" TEXT NOT NULL,
    "txHash" TEXT NOT NULL,
    "fromAddress" TEXT,
    "toAddress" TEXT,
    "contract" TEXT,
    "amount" DOUBLE PRECISION,
    "depositId" TEXT,
    "matchedAt" TIMESTAMP(3),
    "seenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IncomingTransfer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "IncomingTransfer_network_txHash_key" ON "IncomingTransfer"("network", "txHash");
CREATE INDEX "IncomingTransfer_depositId_idx" ON "IncomingTransfer"("depositId");

-- AddForeignKey
ALTER TABLE "IncomingTransfer" ADD CONSTRAINT "IncomingTransfer_depositId_fkey" FOREIGN KEY ("depositId") REFERENCES "Deposit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

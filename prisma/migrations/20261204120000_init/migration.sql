-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "CountStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED');

-- CreateEnum
CREATE TYPE "BatchStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED');

-- CreateEnum
CREATE TYPE "ScanSource" AS ENUM ('INDUSTRIAL_SCANNER', 'CAMERA');

-- CreateTable
CREATE TABLE "CountSession" (
    "id" TEXT NOT NULL,
    "status" "CountStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CountSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BlockBatch" (
    "id" TEXT NOT NULL,
    "countSessionId" TEXT NOT NULL,
    "blockName" TEXT NOT NULL,
    "status" "BatchStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BlockBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VehicleRecord" (
    "id" TEXT NOT NULL,
    "countSessionId" TEXT NOT NULL,
    "blockBatchId" TEXT NOT NULL,
    "vin" TEXT NOT NULL,
    "blockName" TEXT NOT NULL,
    "sequenceNumber" INTEGER NOT NULL,
    "scanSource" "ScanSource" NOT NULL,
    "clientRequestId" TEXT,
    "scannedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VehicleRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "countSessionId" TEXT NOT NULL,
    "vehicleRecordId" TEXT,
    "action" TEXT NOT NULL,
    "previousData" JSONB,
    "newData" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CountSession_status_idx" ON "CountSession"("status");

-- CreateIndex
CREATE INDEX "CountSession_startedAt_idx" ON "CountSession"("startedAt");

-- CreateIndex
CREATE INDEX "BlockBatch_countSessionId_idx" ON "BlockBatch"("countSessionId");

-- CreateIndex
CREATE INDEX "BlockBatch_blockName_idx" ON "BlockBatch"("blockName");

-- CreateIndex
CREATE INDEX "BlockBatch_status_idx" ON "BlockBatch"("status");

-- CreateIndex
CREATE UNIQUE INDEX "VehicleRecord_clientRequestId_key" ON "VehicleRecord"("clientRequestId");

-- CreateIndex
CREATE INDEX "VehicleRecord_vin_idx" ON "VehicleRecord"("vin");

-- CreateIndex
CREATE INDEX "VehicleRecord_scannedAt_idx" ON "VehicleRecord"("scannedAt");

-- CreateIndex
CREATE INDEX "VehicleRecord_blockName_idx" ON "VehicleRecord"("blockName");

-- CreateIndex
CREATE INDEX "VehicleRecord_countSessionId_sequenceNumber_idx" ON "VehicleRecord"("countSessionId", "sequenceNumber");

-- CreateIndex
CREATE INDEX "VehicleRecord_blockBatchId_idx" ON "VehicleRecord"("blockBatchId");

-- CreateIndex
CREATE UNIQUE INDEX "VehicleRecord_countSessionId_vin_key" ON "VehicleRecord"("countSessionId", "vin");

-- CreateIndex
CREATE INDEX "AuditLog_countSessionId_idx" ON "AuditLog"("countSessionId");

-- CreateIndex
CREATE INDEX "AuditLog_action_idx" ON "AuditLog"("action");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- AddForeignKey
ALTER TABLE "BlockBatch" ADD CONSTRAINT "BlockBatch_countSessionId_fkey" FOREIGN KEY ("countSessionId") REFERENCES "CountSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleRecord" ADD CONSTRAINT "VehicleRecord_countSessionId_fkey" FOREIGN KEY ("countSessionId") REFERENCES "CountSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleRecord" ADD CONSTRAINT "VehicleRecord_blockBatchId_fkey" FOREIGN KEY ("blockBatchId") REFERENCES "BlockBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_countSessionId_fkey" FOREIGN KEY ("countSessionId") REFERENCES "CountSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

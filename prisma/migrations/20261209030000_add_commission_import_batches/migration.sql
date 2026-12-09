-- CreateTable
CREATE TABLE "commission_import_batches" (
    "id" TEXT NOT NULL,
    "carrierName" TEXT NOT NULL,
    "presetName" TEXT,
    "filename" TEXT NOT NULL,
    "rowCount" INTEGER NOT NULL,
    "matchedCount" INTEGER NOT NULL,
    "unmappedCount" INTEGER NOT NULL,
    "updatedCount" INTEGER NOT NULL,
    "importedById" TEXT,
    "revertedAt" TIMESTAMP(3),
    "revertedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "commission_import_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commission_import_batch_rows" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "policyId" TEXT NOT NULL,
    "fromStatus" "PolicyStatus" NOT NULL,
    "toStatus" "PolicyStatus" NOT NULL,
    "fromStageId" TEXT,
    "toStageId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "commission_import_batch_rows_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "commission_import_batches_createdAt_idx" ON "commission_import_batches"("createdAt");

-- CreateIndex
CREATE INDEX "commission_import_batch_rows_batchId_idx" ON "commission_import_batch_rows"("batchId");

-- CreateIndex
CREATE INDEX "commission_import_batch_rows_policyId_idx" ON "commission_import_batch_rows"("policyId");

-- AddForeignKey
ALTER TABLE "commission_import_batches" ADD CONSTRAINT "commission_import_batches_importedById_fkey" FOREIGN KEY ("importedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_import_batches" ADD CONSTRAINT "commission_import_batches_revertedById_fkey" FOREIGN KEY ("revertedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_import_batch_rows" ADD CONSTRAINT "commission_import_batch_rows_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "commission_import_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_import_batch_rows" ADD CONSTRAINT "commission_import_batch_rows_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "policies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

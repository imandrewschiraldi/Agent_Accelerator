-- CreateTable
CREATE TABLE "commission_import_presets" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "carrierName" TEXT NOT NULL,
    "policyNumberField" TEXT NOT NULL,
    "statusField" TEXT NOT NULL,
    "issuedDateField" TEXT,
    "statusValueMap" JSONB NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "commission_import_presets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "commission_import_presets_name_key" ON "commission_import_presets"("name");

-- AddForeignKey
ALTER TABLE "commission_import_presets" ADD CONSTRAINT "commission_import_presets_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

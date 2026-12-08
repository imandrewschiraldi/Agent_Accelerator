-- AlterTable
ALTER TABLE "users" ADD COLUMN "licenseExpiresAt" TIMESTAMP(3),
ADD COLUMN "eoExpiresAt" TIMESTAMP(3),
ADD COLUMN "amlExpiresAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "agent_carrier_writing_numbers" ADD COLUMN "wholesaler" TEXT;

-- AlterTable
ALTER TABLE "training_modules" ADD COLUMN "isAnnuityReadinessModule" BOOLEAN NOT NULL DEFAULT false;

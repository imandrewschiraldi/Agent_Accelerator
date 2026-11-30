-- CreateEnum
CREATE TYPE "AgencyOptionKind" AS ENUM ('TAG', 'LEAD_TYPE', 'LEAD_SOURCE');

-- AlterTable
ALTER TABLE "leads" ADD COLUMN     "leadTypeOptionId" TEXT;

-- AlterTable
ALTER TABLE "policies" ADD COLUMN     "leadTypeOptionId" TEXT;

-- CreateTable
CREATE TABLE "agency_options" (
    "id" TEXT NOT NULL,
    "kind" "AgencyOptionKind" NOT NULL,
    "label" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "category" TEXT,
    "colorToken" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "ownerId" TEXT NOT NULL,
    "isGlobal" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agency_options_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "agency_options_kind_isGlobal_idx" ON "agency_options"("kind", "isGlobal");

-- CreateIndex
CREATE INDEX "agency_options_ownerId_idx" ON "agency_options"("ownerId");

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_leadTypeOptionId_fkey" FOREIGN KEY ("leadTypeOptionId") REFERENCES "agency_options"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policies" ADD CONSTRAINT "policies_leadTypeOptionId_fkey" FOREIGN KEY ("leadTypeOptionId") REFERENCES "agency_options"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agency_options" ADD CONSTRAINT "agency_options_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

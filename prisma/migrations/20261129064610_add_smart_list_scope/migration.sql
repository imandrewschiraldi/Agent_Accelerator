-- CreateEnum
CREATE TYPE "SmartListScope" AS ENUM ('CONTACTS', 'BOB_LEAD', 'BOB_CLIENT');

-- DropIndex
DROP INDEX "smart_lists_ownerId_order_idx";

-- AlterTable
ALTER TABLE "smart_lists" ADD COLUMN     "scope" "SmartListScope" NOT NULL DEFAULT 'CONTACTS';

-- CreateIndex
CREATE INDEX "smart_lists_ownerId_scope_order_idx" ON "smart_lists"("ownerId", "scope", "order");

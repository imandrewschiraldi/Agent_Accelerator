/*
  Warnings:

  - Added the required column `sourceType` to the `campaigns` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "ContactListSourceType" AS ENUM ('CSV', 'MANUAL', 'EXISTING_CRM');

-- CreateEnum
CREATE TYPE "CampaignSourceType" AS ENUM ('LIST', 'LIVE_SHEET');

-- CreateEnum
CREATE TYPE "OutboundQueueKind" AS ENUM ('CAMPAIGN_STEP', 'APPOINTMENT_CONFIRMATION', 'APPOINTMENT_REMINDER');

-- AlterTable
ALTER TABLE "calendar_events" ADD COLUMN     "contactId" TEXT;

-- AlterTable
ALTER TABLE "campaigns" ADD COLUMN     "listId" TEXT,
ADD COLUMN     "sourceType" "CampaignSourceType" NOT NULL;

-- AlterTable
ALTER TABLE "contacts" ADD COLUMN     "listId" TEXT,
ALTER COLUMN "sheetRowHash" DROP NOT NULL;

-- AlterTable
ALTER TABLE "outbound_agent_settings" ADD COLUMN     "appointmentConfirmationTemplate" TEXT,
ADD COLUMN     "appointmentReminderLeadHours" INTEGER NOT NULL DEFAULT 24,
ADD COLUMN     "appointmentReminderTemplate" TEXT;

-- AlterTable
ALTER TABLE "outbound_queue" ADD COLUMN     "calendarEventId" TEXT,
ADD COLUMN     "kind" "OutboundQueueKind" NOT NULL DEFAULT 'CAMPAIGN_STEP';

-- CreateTable
CREATE TABLE "contact_lists" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sourceType" "ContactListSourceType" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contact_lists_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "contact_lists_agentId_idx" ON "contact_lists"("agentId");

-- CreateIndex
CREATE INDEX "calendar_events_contactId_idx" ON "calendar_events"("contactId");

-- CreateIndex
CREATE INDEX "campaigns_listId_idx" ON "campaigns"("listId");

-- CreateIndex
CREATE INDEX "contacts_listId_idx" ON "contacts"("listId");

-- CreateIndex
CREATE INDEX "outbound_queue_calendarEventId_idx" ON "outbound_queue"("calendarEventId");

-- AddForeignKey
ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "contacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_listId_fkey" FOREIGN KEY ("listId") REFERENCES "contact_lists"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_lists" ADD CONSTRAINT "contact_lists_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_listId_fkey" FOREIGN KEY ("listId") REFERENCES "contact_lists"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outbound_queue" ADD CONSTRAINT "outbound_queue_calendarEventId_fkey" FOREIGN KEY ("calendarEventId") REFERENCES "calendar_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

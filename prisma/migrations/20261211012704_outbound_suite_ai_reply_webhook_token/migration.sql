/*
  Warnings:

  - A unique constraint covering the columns `[webhookToken]` on the table `outbound_agent_settings` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterEnum
ALTER TYPE "OutboundQueueKind" ADD VALUE 'AI_REPLY';

-- AlterTable
ALTER TABLE "outbound_agent_settings" ADD COLUMN     "webhookToken" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "outbound_agent_settings_webhookToken_key" ON "outbound_agent_settings"("webhookToken");

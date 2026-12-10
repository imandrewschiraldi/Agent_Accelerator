-- CreateEnum
CREATE TYPE "ContactSentiment" AS ENUM ('NEW', 'POSITIVE', 'INTERESTED', 'NEUTRAL', 'NEGATIVE', 'BOOKED');

-- CreateEnum
CREATE TYPE "ContactTextingStatus" AS ENUM ('UNTEXTED', 'QUEUED', 'TEXTED', 'REPLIED', 'OPTED_OUT', 'SKIPPED');

-- CreateEnum
CREATE TYPE "ContactPhoneStatus" AS ENUM ('ACTIVE', 'REPLIED', 'OPTED_OUT', 'INVALID');

-- CreateEnum
CREATE TYPE "CommunicationDirection" AS ENUM ('INBOUND', 'OUTBOUND');

-- CreateEnum
CREATE TYPE "CampaignStatus" AS ENUM ('DRAFT', 'RUNNING', 'PAUSED', 'DONE');

-- CreateEnum
CREATE TYPE "CampaignEnrollmentStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'STOPPED');

-- CreateEnum
CREATE TYPE "OutboundQueueStatus" AS ENUM ('PENDING', 'SENDING', 'SENT', 'CANCELLED', 'FAILED', 'SKIPPED');

-- CreateTable
CREATE TABLE "contacts" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "leadId" TEXT,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "dob" TIMESTAMP(3),
    "age" INTEGER,
    "state" TEXT,
    "city" TEXT,
    "zip" TEXT,
    "address" TEXT,
    "email" TEXT,
    "productInterest" TEXT,
    "coverageAmount" DECIMAL(12,2),
    "beneficiary" TEXT,
    "leadSource" TEXT,
    "leadDate" TIMESTAMP(3),
    "consent" TEXT,
    "extra" JSONB NOT NULL DEFAULT '{}',
    "sentimentTag" "ContactSentiment" NOT NULL DEFAULT 'NEW',
    "textingStatus" "ContactTextingStatus" NOT NULL DEFAULT 'UNTEXTED',
    "skipReason" TEXT,
    "aiPaused" BOOLEAN NOT NULL DEFAULT false,
    "aiSummary" TEXT,
    "lastInboundAt" TIMESTAMP(3),
    "lastOutboundAt" TIMESTAMP(3),
    "sheetRowHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contact_phones" (
    "id" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "phoneE164" TEXT NOT NULL,
    "priority" INTEGER NOT NULL,
    "status" "ContactPhoneStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contact_phones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "opt_outs" (
    "phoneE164" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "opt_outs_pkey" PRIMARY KEY ("phoneE164")
);

-- CreateTable
CREATE TABLE "communications" (
    "id" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "phoneId" TEXT,
    "direction" "CommunicationDirection" NOT NULL,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "providerId" TEXT,
    "aiGenerated" BOOLEAN NOT NULL DEFAULT false,
    "mediaUrls" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "communications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaigns" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" "CampaignStatus" NOT NULL DEFAULT 'DRAFT',
    "isMain" BOOLEAN NOT NULL DEFAULT false,
    "sendStartHour" INTEGER NOT NULL DEFAULT 10,
    "sendEndHour" INTEGER NOT NULL DEFAULT 19,
    "sendDays" INTEGER[] DEFAULT ARRAY[1, 2, 3, 4, 5]::INTEGER[],
    "startsAt" TIMESTAMP(3),
    "aiReplies" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaign_steps" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "stepOrder" INTEGER NOT NULL,
    "dayOffset" INTEGER NOT NULL,
    "phonePriority" INTEGER NOT NULL,
    "messageTemplate" TEXT NOT NULL,
    "variants" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "useAi" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "campaign_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaign_enrollments" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "currentStep" INTEGER NOT NULL DEFAULT 0,
    "status" "CampaignEnrollmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "stopReason" TEXT,
    "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "campaign_enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbound_queue" (
    "id" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "phoneId" TEXT NOT NULL,
    "enrollmentId" TEXT,
    "stepId" TEXT,
    "scheduledFor" TIMESTAMP(3) NOT NULL,
    "status" "OutboundQueueStatus" NOT NULL DEFAULT 'PENDING',
    "variant" INTEGER NOT NULL DEFAULT 0,
    "body" TEXT NOT NULL,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "outbound_queue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alerts" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "contactId" TEXT,
    "kind" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_runs" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "rowsRead" INTEGER NOT NULL DEFAULT 0,
    "rowsNew" INTEGER NOT NULL DEFAULT 0,
    "rowsUpdated" INTEGER NOT NULL DEFAULT 0,
    "rowsSkipped" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sync_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbound_agent_settings" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sendblueNumber" TEXT,
    "dailySendCap" INTEGER NOT NULL DEFAULT 150,
    "sendIntervalMinSec" INTEGER NOT NULL DEFAULT 30,
    "sendIntervalMaxSec" INTEGER NOT NULL DEFAULT 60,
    "aiSystemPrompt" TEXT,
    "aiQualifyingRules" TEXT,
    "bookingLink" TEXT,
    "aiAutoReplyEnabled" BOOLEAN NOT NULL DEFAULT false,
    "sheetId" TEXT,
    "sheetTab" TEXT,
    "columnMap" JSONB NOT NULL DEFAULT '{}',
    "driveChannelId" TEXT,
    "driveResourceId" TEXT,
    "driveChannelExpiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "outbound_agent_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbound_secrets" (
    "id" TEXT NOT NULL,
    "agentUserId" TEXT,
    "key" TEXT NOT NULL,
    "iv" TEXT NOT NULL,
    "authTag" TEXT NOT NULL,
    "ciphertext" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "outbound_secrets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "contacts_agentId_textingStatus_idx" ON "contacts"("agentId", "textingStatus");

-- CreateIndex
CREATE INDEX "contacts_agentId_sentimentTag_idx" ON "contacts"("agentId", "sentimentTag");

-- CreateIndex
CREATE UNIQUE INDEX "contacts_agentId_sheetRowHash_key" ON "contacts"("agentId", "sheetRowHash");

-- CreateIndex
CREATE INDEX "contact_phones_phoneE164_idx" ON "contact_phones"("phoneE164");

-- CreateIndex
CREATE UNIQUE INDEX "contact_phones_contactId_phoneE164_key" ON "contact_phones"("contactId", "phoneE164");

-- CreateIndex
CREATE UNIQUE INDEX "communications_providerId_key" ON "communications"("providerId");

-- CreateIndex
CREATE INDEX "communications_contactId_createdAt_idx" ON "communications"("contactId", "createdAt");

-- CreateIndex
CREATE INDEX "campaigns_agentId_status_idx" ON "campaigns"("agentId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "campaign_steps_campaignId_stepOrder_key" ON "campaign_steps"("campaignId", "stepOrder");

-- CreateIndex
CREATE UNIQUE INDEX "campaign_enrollments_campaignId_contactId_key" ON "campaign_enrollments"("campaignId", "contactId");

-- CreateIndex
CREATE INDEX "outbound_queue_status_scheduledFor_idx" ON "outbound_queue"("status", "scheduledFor");

-- CreateIndex
CREATE INDEX "alerts_agentId_readAt_idx" ON "alerts"("agentId", "readAt");

-- CreateIndex
CREATE INDEX "sync_runs_agentId_createdAt_idx" ON "sync_runs"("agentId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "outbound_agent_settings_userId_key" ON "outbound_agent_settings"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "outbound_secrets_agentUserId_key_key" ON "outbound_secrets"("agentUserId", "key");

-- AddForeignKey
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_phones" ADD CONSTRAINT "contact_phones_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "contacts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "communications" ADD CONSTRAINT "communications_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "contacts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "communications" ADD CONSTRAINT "communications_phoneId_fkey" FOREIGN KEY ("phoneId") REFERENCES "contact_phones"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_steps" ADD CONSTRAINT "campaign_steps_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_enrollments" ADD CONSTRAINT "campaign_enrollments_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_enrollments" ADD CONSTRAINT "campaign_enrollments_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "contacts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outbound_queue" ADD CONSTRAINT "outbound_queue_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "contacts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outbound_queue" ADD CONSTRAINT "outbound_queue_phoneId_fkey" FOREIGN KEY ("phoneId") REFERENCES "contact_phones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outbound_queue" ADD CONSTRAINT "outbound_queue_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "campaign_enrollments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outbound_queue" ADD CONSTRAINT "outbound_queue_stepId_fkey" FOREIGN KEY ("stepId") REFERENCES "campaign_steps"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "contacts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_runs" ADD CONSTRAINT "sync_runs_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outbound_agent_settings" ADD CONSTRAINT "outbound_agent_settings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outbound_secrets" ADD CONSTRAINT "outbound_secrets_agentUserId_fkey" FOREIGN KEY ("agentUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

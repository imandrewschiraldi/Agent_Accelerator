-- CreateIndex
CREATE INDEX "leads_assignedAgentId_leadType_updatedAt_idx" ON "leads"("assignedAgentId", "leadType", "updatedAt");

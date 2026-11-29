-- CreateIndex
CREATE INDEX "leads_sourceImportId_idx" ON "leads"("sourceImportId");

-- CreateIndex
CREATE INDEX "leads_phone_idx" ON "leads"("phone");

-- CreateIndex
CREATE INDEX "leads_assignedAgentId_assignedAt_idx" ON "leads"("assignedAgentId", "assignedAt");

-- CreateIndex
CREATE INDEX "policies_agentId_leadType_idx" ON "policies"("agentId", "leadType");

-- CreateIndex
CREATE INDEX "policies_leadId_idx" ON "policies"("leadId");

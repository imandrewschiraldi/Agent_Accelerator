-- CreateTable
CREATE TABLE "client_intake_links" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),

    CONSTRAINT "client_intake_links_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "client_intake_links_tokenHash_key" ON "client_intake_links"("tokenHash");

-- CreateIndex
CREATE INDEX "client_intake_links_leadId_idx" ON "client_intake_links"("leadId");

-- AddForeignKey
ALTER TABLE "client_intake_links" ADD CONSTRAINT "client_intake_links_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_intake_links" ADD CONSTRAINT "client_intake_links_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

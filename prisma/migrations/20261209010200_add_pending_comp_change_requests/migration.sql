-- CreateEnum
CREATE TYPE "CompChangeRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'DECLINED');

-- CreateTable
CREATE TABLE "pending_comp_change_requests" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fromCompLevel" TEXT,
    "toCompLevel" TEXT,
    "status" "CompChangeRequestStatus" NOT NULL DEFAULT 'PENDING',
    "requestedById" TEXT NOT NULL,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pending_comp_change_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pending_comp_change_requests_userId_status_idx" ON "pending_comp_change_requests"("userId", "status");

-- CreateIndex
CREATE INDEX "pending_comp_change_requests_status_createdAt_idx" ON "pending_comp_change_requests"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "pending_comp_change_requests" ADD CONSTRAINT "pending_comp_change_requests_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pending_comp_change_requests" ADD CONSTRAINT "pending_comp_change_requests_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pending_comp_change_requests" ADD CONSTRAINT "pending_comp_change_requests_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "commission_level_change_history" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fromCompLevel" TEXT,
    "toCompLevel" TEXT,
    "changedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "commission_level_change_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "commission_level_change_history_userId_createdAt_idx" ON "commission_level_change_history"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "commission_level_change_history" ADD CONSTRAINT "commission_level_change_history_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_level_change_history" ADD CONSTRAINT "commission_level_change_history_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

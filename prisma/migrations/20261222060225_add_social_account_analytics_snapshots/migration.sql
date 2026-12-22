-- AlterTable
ALTER TABLE "social_accounts" ADD COLUMN     "followerCount" INTEGER,
ADD COLUMN     "followerCountSyncedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "social_account_snapshots" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "followerCount" INTEGER NOT NULL,
    "profileViews" INTEGER NOT NULL DEFAULT 0,
    "takenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_account_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "social_account_snapshots_accountId_takenAt_idx" ON "social_account_snapshots"("accountId", "takenAt");

-- AddForeignKey
ALTER TABLE "social_account_snapshots" ADD CONSTRAINT "social_account_snapshots_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "social_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

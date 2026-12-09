-- AlterTable
ALTER TABLE "promotion_threshold_alerts" ADD COLUMN "targetPct" INTEGER NOT NULL DEFAULT 0;

-- DropIndex
DROP INDEX "promotion_threshold_alerts_userId_yearMonth_pct_key";

-- CreateIndex
CREATE UNIQUE INDEX "promotion_threshold_alerts_userId_yearMonth_targetPct_pct_key" ON "promotion_threshold_alerts"("userId", "yearMonth", "targetPct", "pct");

-- CreateTable
CREATE TABLE "promotion_threshold_alerts" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "yearMonth" TEXT NOT NULL,
    "pct" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "promotion_threshold_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "promotion_threshold_alerts_userId_yearMonth_pct_key" ON "promotion_threshold_alerts"("userId", "yearMonth", "pct");

-- AddForeignKey
ALTER TABLE "promotion_threshold_alerts" ADD CONSTRAINT "promotion_threshold_alerts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

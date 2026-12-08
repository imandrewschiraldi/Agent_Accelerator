-- CreateTable
CREATE TABLE "issued_premium_milestone_awards" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "milestone" INTEGER NOT NULL,
    "achievedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "issued_premium_milestone_awards_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "issued_premium_milestone_awards_userId_milestone_key" ON "issued_premium_milestone_awards"("userId", "milestone");

-- AddForeignKey
ALTER TABLE "issued_premium_milestone_awards" ADD CONSTRAINT "issued_premium_milestone_awards_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

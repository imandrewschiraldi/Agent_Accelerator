-- CreateTable
CREATE TABLE "social_brand_profiles" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tone" TEXT,
    "goToPhrases" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "avoidPhrases" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "complianceNotes" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "social_brand_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "social_brand_profiles_userId_key" ON "social_brand_profiles"("userId");

-- AddForeignKey
ALTER TABLE "social_brand_profiles" ADD CONSTRAINT "social_brand_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

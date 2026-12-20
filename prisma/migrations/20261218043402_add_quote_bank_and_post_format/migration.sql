-- CreateEnum
CREATE TYPE "SocialPostFormat" AS ENUM ('FEED', 'STORY');

-- AlterTable
ALTER TABLE "social_posts" ADD COLUMN     "format" "SocialPostFormat" NOT NULL DEFAULT 'FEED';

-- CreateTable
CREATE TABLE "quote_bank_items" (
    "id" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "usedAt" TIMESTAMP(3),
    "socialPostId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quote_bank_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "quote_bank_items_sequence_key" ON "quote_bank_items"("sequence");

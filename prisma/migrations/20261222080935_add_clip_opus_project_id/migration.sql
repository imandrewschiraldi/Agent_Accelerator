-- AlterTable
ALTER TABLE "clips" ADD COLUMN     "opusProjectId" TEXT;

-- CreateIndex
CREATE INDEX "clips_opusProjectId_idx" ON "clips"("opusProjectId");

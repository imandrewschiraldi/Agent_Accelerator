-- AlterTable
ALTER TABLE "pipeline_stage_history" ADD COLUMN     "lostReason" TEXT;

-- AlterTable
ALTER TABLE "pipeline_stages" ADD COLUMN     "isLostStage" BOOLEAN NOT NULL DEFAULT false;

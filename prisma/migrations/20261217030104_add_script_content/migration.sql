-- AlterTable
ALTER TABLE "promotion_threshold_alerts" ALTER COLUMN "targetPct" DROP DEFAULT;

-- CreateTable
CREATE TABLE "script_types" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "heading" TEXT NOT NULL,
    "mindset" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedByName" TEXT,

    CONSTRAINT "script_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "script_sections" (
    "id" TEXT NOT NULL,
    "scriptTypeId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "objectionsKey" TEXT,

    CONSTRAINT "script_sections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "script_blocks" (
    "id" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "html" TEXT,
    "text" TEXT,
    "heading" TEXT,
    "label" TEXT,
    "items" JSONB,

    CONSTRAINT "script_blocks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "objection_categories" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "sub" TEXT NOT NULL,
    "items" JSONB NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedByName" TEXT,

    CONSTRAINT "objection_categories_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "script_types_key_key" ON "script_types"("key");

-- CreateIndex
CREATE UNIQUE INDEX "objection_categories_key_key" ON "objection_categories"("key");

-- AddForeignKey
ALTER TABLE "script_sections" ADD CONSTRAINT "script_sections_scriptTypeId_fkey" FOREIGN KEY ("scriptTypeId") REFERENCES "script_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "script_blocks" ADD CONSTRAINT "script_blocks_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "script_sections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

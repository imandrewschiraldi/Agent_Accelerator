-- CreateTable
CREATE TABLE "manager_brandings" (
    "id" TEXT NOT NULL,
    "managerId" TEXT NOT NULL,
    "logoUrl" TEXT,
    "accentColor" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "manager_brandings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "manager_brandings_managerId_key" ON "manager_brandings"("managerId");

-- AddForeignKey
ALTER TABLE "manager_brandings" ADD CONSTRAINT "manager_brandings_managerId_fkey" FOREIGN KEY ("managerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

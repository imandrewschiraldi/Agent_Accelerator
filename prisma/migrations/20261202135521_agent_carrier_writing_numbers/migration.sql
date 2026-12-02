/*
  Warnings:

  - You are about to drop the `agent_carrier_routing_numbers` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "agent_carrier_routing_numbers" DROP CONSTRAINT "agent_carrier_routing_numbers_carrierId_fkey";

-- DropForeignKey
ALTER TABLE "agent_carrier_routing_numbers" DROP CONSTRAINT "agent_carrier_routing_numbers_userId_fkey";

-- DropTable
DROP TABLE "agent_carrier_routing_numbers";

-- CreateTable
CREATE TABLE "agent_carrier_writing_numbers" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "carrierId" TEXT NOT NULL,
    "writingNumber" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agent_carrier_writing_numbers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "agent_carrier_writing_numbers_userId_carrierId_key" ON "agent_carrier_writing_numbers"("userId", "carrierId");

-- AddForeignKey
ALTER TABLE "agent_carrier_writing_numbers" ADD CONSTRAINT "agent_carrier_writing_numbers_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_carrier_writing_numbers" ADD CONSTRAINT "agent_carrier_writing_numbers_carrierId_fkey" FOREIGN KEY ("carrierId") REFERENCES "carriers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

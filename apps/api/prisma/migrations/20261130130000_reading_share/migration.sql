-- AlterTable
ALTER TABLE "Reading" ADD COLUMN     "shareId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Reading_shareId_key" ON "Reading"("shareId");


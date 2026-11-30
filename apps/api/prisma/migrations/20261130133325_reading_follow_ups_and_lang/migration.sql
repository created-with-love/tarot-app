-- AlterEnum
ALTER TYPE "SpreadType" ADD VALUE 'CLARIFY';

-- AlterTable
ALTER TABLE "Reading" ADD COLUMN     "lang" TEXT NOT NULL DEFAULT 'uk',
ADD COLUMN     "parentId" TEXT;

-- CreateIndex
CREATE INDEX "Reading_parentId_idx" ON "Reading"("parentId");

-- AddForeignKey
ALTER TABLE "Reading" ADD CONSTRAINT "Reading_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Reading"("id") ON DELETE CASCADE ON UPDATE CASCADE;

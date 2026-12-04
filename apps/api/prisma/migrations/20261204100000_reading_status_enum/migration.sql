-- Reading.status: free-form text → enum. Existing values are cast in place (no data loss).
CREATE TYPE "ReadingStatus" AS ENUM ('pending', 'streaming', 'done', 'failed');

ALTER TABLE "Reading" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Reading" ALTER COLUMN "status" TYPE "ReadingStatus" USING "status"::"ReadingStatus";
ALTER TABLE "Reading" ALTER COLUMN "status" SET DEFAULT 'pending';

-- When the current generation was claimed (stale-claim detection for the SSE stream).
ALTER TABLE "Reading" ADD COLUMN "claimedAt" TIMESTAMP(3);

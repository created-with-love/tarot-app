-- CreateEnum
CREATE TYPE "Horizon" AS ENUM ('NOW', 'QUARTER', 'YEAR');

-- AlterTable
ALTER TABLE "Reading" ADD COLUMN     "horizon" "Horizon" NOT NULL DEFAULT 'NOW';


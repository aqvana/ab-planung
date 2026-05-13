-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "TerminStatus" ADD VALUE 'ENTWURF';
ALTER TYPE "TerminStatus" ADD VALUE 'EINGEPLANT';

-- AlterTable
ALTER TABLE "termine" ADD COLUMN     "freigegebenAm" TIMESTAMP(3),
ADD COLUMN     "freigegebenVon" TEXT;

-- Backfill: bestehende „zugewiesene" Termine sind im Ist-Plan → EINGEPLANT
-- (Müsste in einer eigenen Migration laufen wegen ENUM_ADD-Commit, daher per
-- separater Statement-Block — Postgres committet ADD VALUE sofort.)
COMMIT;
BEGIN;
UPDATE "termine" SET "status" = 'EINGEPLANT' WHERE "status" = 'MITARBEITER_ZUGEWIESEN';
UPDATE "termine" SET "freigegebenAm" = "updatedAt" WHERE "status" = 'EINGEPLANT' AND "freigegebenAm" IS NULL;

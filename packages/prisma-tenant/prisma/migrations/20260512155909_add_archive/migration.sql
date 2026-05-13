-- AlterTable
ALTER TABLE "mitarbeiter" ADD COLUMN     "archived" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "archivedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "patienten" ADD COLUMN     "archived" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "archivedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "termine" ADD COLUMN     "archived" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "archivedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "mitarbeiter_archived_idx" ON "mitarbeiter"("archived");

-- CreateIndex
CREATE INDEX "patienten_archived_idx" ON "patienten"("archived");

-- CreateIndex
CREATE INDEX "termine_archived_idx" ON "termine"("archived");

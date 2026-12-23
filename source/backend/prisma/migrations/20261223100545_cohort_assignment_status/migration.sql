BEGIN;
-- CreateEnum
CREATE TYPE "CohortVersionAction" AS ENUM ('DISABLE', 'RESTORE');

-- AlterTable
ALTER TABLE "CohortVersion" ADD COLUMN     "disabledAt" TIMESTAMPTZ(3),
ADD COLUMN     "statusRevision" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "CohortVersionEvent" (
    "assignmentId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "action" "CohortVersionAction" NOT NULL,
    "recordedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorId" TEXT NOT NULL,
    "programVersionId" TEXT NOT NULL,
    "fromSemesterId" TEXT NOT NULL,

    CONSTRAINT "CohortVersionEvent_pkey" PRIMARY KEY ("assignmentId","revision")
);

-- CreateIndex
CREATE INDEX "CohortVersionEvent_actorId_recordedAt_idx" ON "CohortVersionEvent"("actorId", "recordedAt");

-- CreateIndex
CREATE INDEX "CohortVersionEvent_programVersionId_idx" ON "CohortVersionEvent"("programVersionId");

-- CreateIndex
CREATE INDEX "CohortVersionEvent_fromSemesterId_idx" ON "CohortVersionEvent"("fromSemesterId");

-- AddForeignKey
ALTER TABLE "CohortVersionEvent" ADD CONSTRAINT "CohortVersionEvent_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "CohortVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CohortVersionEvent" ADD CONSTRAINT "CohortVersionEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CohortVersionEvent" ADD CONSTRAINT "CohortVersionEvent_programVersionId_fkey" FOREIGN KEY ("programVersionId") REFERENCES "ProgramVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CohortVersionEvent" ADD CONSTRAINT "CohortVersionEvent_fromSemesterId_fkey" FOREIGN KEY ("fromSemesterId") REFERENCES "Semester"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CohortVersion" ADD CONSTRAINT "CohortVersion_statusRevision_check"
  CHECK ("statusRevision" >= 0);
ALTER TABLE "CohortVersionEvent" ADD CONSTRAINT "CohortVersionEvent_revision_check"
  CHECK ("revision" > 0);
COMMIT;

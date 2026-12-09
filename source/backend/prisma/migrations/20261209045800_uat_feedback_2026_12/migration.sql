-- AlterEnum
ALTER TYPE "ChangeDocumentType" ADD VALUE 'APPROVAL_DECISION';

-- DropIndex
DROP INDEX "RoleAssignment_userId_roleId_scopeUnitId_validFrom_key";

-- AlterTable
ALTER TABLE "AssessmentComponent" ADD COLUMN     "assessmentItem" TEXT,
ADD COLUMN     "itemWeight" DECIMAL(5,2),
ADD COLUMN     "rubricCriteria" TEXT;

-- AlterTable
ALTER TABLE "CLO" ADD COLUMN     "autonomyLevel" TEXT,
ADD COLUMN     "knowledgeLevel" TEXT,
ADD COLUMN     "piIndicators" TEXT,
ADD COLUMN     "skillLevel" TEXT;

-- AlterTable
ALTER TABLE "Course" ADD COLUMN     "courseSymbol" TEXT,
ADD COLUMN     "isCore" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "knowledgeBlockId" TEXT,
ADD COLUMN     "requiresDirectorApprovalOverride" BOOLEAN;

-- AlterTable
ALTER TABLE "CoursePLOMapping" ADD COLUMN     "contributionLevel" TEXT;

-- AlterTable
ALTER TABLE "CurriculumItem" ADD COLUMN     "isCore" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "KnowledgeBlock" ADD COLUMN     "requiresDirectorApproval" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Syllabus" ADD COLUMN     "academicEthics" TEXT,
ADD COLUMN     "approvalSigners" JSONB,
ADD COLUMN     "otherContent" TEXT,
ADD COLUMN     "primaryReferences" TEXT,
ADD COLUMN     "studentDuties" TEXT,
ADD COLUMN     "timeAllocation" JSONB;

-- AlterTable
ALTER TABLE "WeeklyContent" ADD COLUMN     "assessmentRefs" TEXT;

-- CreateTable
CREATE TABLE "CourseLecturer" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "lecturerId" TEXT NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "assignedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourseLecturer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CourseLecturer_lecturerId_idx" ON "CourseLecturer"("lecturerId");

-- CreateIndex
CREATE INDEX "CourseLecturer_courseId_isPrimary_idx" ON "CourseLecturer"("courseId", "isPrimary");

-- CreateIndex
CREATE UNIQUE INDEX "CourseLecturer_courseId_lecturerId_key" ON "CourseLecturer"("courseId", "lecturerId");

-- CreateIndex
CREATE INDEX "Course_knowledgeBlockId_idx" ON "Course"("knowledgeBlockId");

-- AddForeignKey
ALTER TABLE "Course" ADD CONSTRAINT "Course_knowledgeBlockId_fkey" FOREIGN KEY ("knowledgeBlockId") REFERENCES "KnowledgeBlock"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseLecturer" ADD CONSTRAINT "CourseLecturer_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseLecturer" ADD CONSTRAINT "CourseLecturer_lecturerId_fkey" FOREIGN KEY ("lecturerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseLecturer" ADD CONSTRAINT "CourseLecturer_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Partial unique index: only active (non-revoked) role assignments are unique per (user, role, scopeUnit, validFrom),
-- fixing the revoke-and-reappoint bug on the same day.
CREATE UNIQUE INDEX "RoleAssignment_active_unique"
ON "RoleAssignment"("userId", "roleId", COALESCE("scopeUnitId", ''), "validFrom")
WHERE "revokedAt" IS NULL;

-- At most one primary lecturer per course.
CREATE UNIQUE INDEX "CourseLecturer_one_primary_per_course"
ON "CourseLecturer"("courseId")
WHERE "isPrimary" = true;

-- UAT2-01: Rename "Phòng Đào tạo" -> "Phòng Đào tạo và Bảo đảm chất lượng"
UPDATE "OrgUnit"
SET "unitName" = 'Phòng Đào tạo và Bảo đảm chất lượng', "updatedAt" = NOW()
WHERE "unitCode" = 'PDT' AND "unitName" = 'Phòng Đào tạo';

UPDATE "Role"
SET "roleName" = 'Phòng Đào tạo và Bảo đảm chất lượng', "updatedAt" = NOW()
WHERE "roleCode" = 'R1' AND "roleName" = 'Phòng Đào tạo';

UPDATE "ApprovalLevelConfig"
SET "levelName" = 'Phòng Đào tạo và Bảo đảm chất lượng', "updatedAt" = NOW()
WHERE "approvalLevel" = 4 AND "levelName" = 'Phòng Đào tạo';

-- UAT2-05 / UAT2-16: Seed the 7 official DUT knowledge blocks (Mau DCCT 2026, Section 8)
INSERT INTO "KnowledgeBlock" ("id", "blockCode", "blockName", "requiresDirectorApproval", "sortOrder", "createdAt", "updatedAt")
VALUES
  ('kb_gddc', 'GDDC', 'Giáo dục đại cương', true, 1, NOW(), NOW()),
  ('kb_toan_khcb', 'TOAN_KHCB', 'Toán và KH cơ bản', true, 2, NOW(), NOW()),
  ('kb_bo_tro', 'BO_TRO', 'Kiến thức bổ trợ', true, 3, NOW(), NOW()),
  ('kb_csn', 'CSN', 'Kiến thức Cơ sở ngành', true, 4, NOW(), NOW()),
  ('kb_cn', 'CN', 'Kiến thức Chuyên ngành', true, 5, NOW(), NOW()),
  ('kb_cncs', 'CNCS', 'Kiến thức Chuyên ngành chuyên sâu', true, 6, NOW(), NOW()),
  ('kb_da_tt_tn', 'DA_TT_TN', 'Dự án/Đồ án/Thực tập/Tốt nghiệp', true, 7, NOW(), NOW())
ON CONFLICT ("blockCode") DO UPDATE
SET "blockName" = EXCLUDED."blockName",
    "sortOrder" = EXCLUDED."sortOrder",
    "updatedAt" = NOW();

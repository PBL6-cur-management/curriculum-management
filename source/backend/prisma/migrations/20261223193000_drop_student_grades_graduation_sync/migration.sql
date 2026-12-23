BEGIN;

-- 1. Drop 16 tables belonging to Student / AcademicResult / Graduation / SchoolSync domains.
DROP TABLE IF EXISTS "GraduationReauditTask" CASCADE;
DROP TABLE IF EXISTS "GraduationResultChangeReceipt" CASCADE;
DROP TABLE IF EXISTS "GraduationBatchItem" CASCADE;
DROP TABLE IF EXISTS "GraduationBatch" CASCADE;
DROP TABLE IF EXISTS "GraduationAudit" CASCADE;
DROP TABLE IF EXISTS "GraduationAuditContext" CASCADE;
DROP TABLE IF EXISTS "SyncConflict" CASCADE;
DROP TABLE IF EXISTS "SyncLog" CASCADE;
DROP TABLE IF EXISTS "SchoolClassMirror" CASCADE;
DROP TABLE IF EXISTS "SchoolReferenceMapping" CASCADE;
DROP TABLE IF EXISTS "SchoolSyncConfiguration" CASCADE;
DROP TABLE IF EXISTS "StudentCredentialDelivery" CASCADE;
DROP TABLE IF EXISTS "AcademicResultChange" CASCADE;
DROP TABLE IF EXISTS "AcademicResult" CASCADE;
DROP TABLE IF EXISTS "ProgramEnrollment" CASCADE;
DROP TABLE IF EXISTS "Student" CASCADE;

-- 2. Narrow ImportType (drop STUDENT_LIST, ACADEMIC_RESULT, PROGRAM_TRANSFER).
DELETE FROM "ImportBatch"
WHERE "importType"::text IN ('STUDENT_LIST', 'ACADEMIC_RESULT', 'PROGRAM_TRANSFER');

ALTER TABLE "ImportBatch" DROP CONSTRAINT IF EXISTS "ImportBatch_program_for_curriculum";

CREATE TYPE "ImportType_new" AS ENUM ('COURSE_CATALOG', 'CURRICULUM');
ALTER TABLE "ImportBatch"
  ALTER COLUMN "importType" TYPE "ImportType_new"
  USING ("importType"::text::"ImportType_new");
DROP TYPE "ImportType";
ALTER TYPE "ImportType_new" RENAME TO "ImportType";

ALTER TABLE "ImportBatch" ADD CONSTRAINT "ImportBatch_program_for_curriculum"
  CHECK (("importType" = 'CURRICULUM') = ("programId" IS NOT NULL));

-- 3. Narrow ScopeSource (drop OWN_ENROLLMENT).
UPDATE "Role"
SET "scopeSource" = 'NONE'
WHERE "scopeSource"::text = 'OWN_ENROLLMENT';

ALTER TABLE "Role" ALTER COLUMN "scopeSource" DROP DEFAULT;

CREATE TYPE "ScopeSource_new" AS ENUM (
  'NONE',
  'PROGRAM_DIRECTOR',
  'SUBJECT_GROUP_COORDINATOR',
  'SUBJECT_GROUP_MEMBER'
);
ALTER TABLE "Role"
  ALTER COLUMN "scopeSource" TYPE "ScopeSource_new"
  USING ("scopeSource"::text::"ScopeSource_new");
DROP TYPE "ScopeSource";
ALTER TYPE "ScopeSource_new" RENAME TO "ScopeSource";

ALTER TABLE "Role" ALTER COLUMN "scopeSource" SET DEFAULT 'NONE';

-- 4. Remove student/graduation/sync permissions and narrow FunctionGroup (drop STUDENT_LOOKUP).
DELETE FROM "RolePermission"
WHERE "permissionId" IN (
  SELECT "id" FROM "Permission"
  WHERE "functionGroup"::text = 'STUDENT_LOOKUP'
     OR "permissionCode" IN (
       'sync.configure',
       'student.viewProgress',
       'student.viewRegistrationEligibility',
       'graduation.view',
       'graduation.audit'
     )
);

DELETE FROM "Permission"
WHERE "functionGroup"::text = 'STUDENT_LOOKUP'
   OR "permissionCode" IN (
     'sync.configure',
     'student.viewProgress',
     'student.viewRegistrationEligibility',
     'graduation.view',
     'graduation.audit'
   );

CREATE TYPE "FunctionGroup_new" AS ENUM (
  'SYSTEM_ADMIN',
  'COURSE_CATALOG',
  'PROGRAM',
  'LEARNING_OUTCOME',
  'SYLLABUS',
  'APPROVAL',
  'VERSION',
  'DATA_REPORT'
);
ALTER TABLE "Permission"
  ALTER COLUMN "functionGroup" TYPE "FunctionGroup_new"
  USING ("functionGroup"::text::"FunctionGroup_new");
DROP TYPE "FunctionGroup";
ALTER TYPE "FunctionGroup_new" RENAME TO "FunctionGroup";

-- 5. Narrow NotificationType (drop GRADUATION_CONCLUSION_CHANGED, SCHOOL_SYNC_FAILED).
DELETE FROM "Notification"
WHERE "notificationType"::text IN ('GRADUATION_CONCLUSION_CHANGED', 'SCHOOL_SYNC_FAILED');

CREATE TYPE "NotificationType_new" AS ENUM (
  'REQUEST_AWAITING_YOU',
  'REQUEST_RETURNED',
  'REQUEST_REJECTED',
  'REQUEST_APPROVED',
  'REQUEST_OVERRIDDEN',
  'REQUEST_COMMENTED',
  'REQUEST_EFFECTIVE',
  'DELEGATION_RECEIVED',
  'REQUEST_DEADLINE_REMINDER'
);
ALTER TABLE "Notification"
  ALTER COLUMN "notificationType" TYPE "NotificationType_new"
  USING ("notificationType"::text::"NotificationType_new");
DROP TYPE "NotificationType";
ALTER TYPE "NotificationType_new" RENAME TO "NotificationType";

-- 6. Clean IntegrationCallLog (drop studentCode column/index and student resources).
SET LOCAL ctdt.integration_log_maintenance = 'on';
DELETE FROM "IntegrationCallLog"
WHERE "resource" NOT IN ('PROGRAM_VERSION', 'SYLLABUS', 'COURSE_CATALOG', 'COURSE_DETAIL');

DROP INDEX IF EXISTS "IntegrationCallLog_studentCode_occurredAt_idx";
ALTER TABLE "IntegrationCallLog" DROP COLUMN IF EXISTS "studentCode";

ALTER TABLE "IntegrationCallLog" DROP CONSTRAINT IF EXISTS "IntegrationCallLog_resource_check";
ALTER TABLE "IntegrationCallLog" ADD CONSTRAINT "IntegrationCallLog_resource_check"
  CHECK ("resource" IN ('PROGRAM_VERSION', 'SYLLABUS', 'COURSE_CATALOG', 'COURSE_DETAIL'));

-- 7. Drop the 17 unused enums.
DROP TYPE IF EXISTS "StudentStatus";
DROP TYPE IF EXISTS "StudentDataSource";
DROP TYPE IF EXISTS "EnrollmentType";
DROP TYPE IF EXISTS "EnrollmentStatus";
DROP TYPE IF EXISTS "AcademicResultStatus";
DROP TYPE IF EXISTS "GraduationConclusion";
DROP TYPE IF EXISTS "GraduationAuditTrigger";
DROP TYPE IF EXISTS "GraduationBatchStatus";
DROP TYPE IF EXISTS "GraduationBatchItemStatus";
DROP TYPE IF EXISTS "GraduationReauditStatus";
DROP TYPE IF EXISTS "SchoolSyncMode";
DROP TYPE IF EXISTS "SchoolSyncProfile";
DROP TYPE IF EXISTS "SchoolSyncCadence";
DROP TYPE IF EXISTS "SchoolSyncStatus";
DROP TYPE IF EXISTS "SchoolSyncTrigger";
DROP TYPE IF EXISTS "SchoolMappingKind";
DROP TYPE IF EXISTS "SchoolConflictEntity";

COMMIT;

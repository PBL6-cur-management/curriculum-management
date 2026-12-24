import {
  CourseRelationType,
  CourseStatus,
  SyllabusStatus,
  type Prisma,
} from '../../generated/prisma/client.js';
import type { AccessContext } from '../../shared/authz/access-context.js';
import type { EditState } from '../../shared/authz/edit-path.js';
import {
  PERMISSIONS,
  type PermissionCode,
} from '../../shared/authz/permission-codes.js';
import {
  assertEditPath,
  REQUEST_DRAFT_SELECT,
} from '../../shared/change-requests/request-draft.js';
import { canActAsDelegate } from '../../shared/authz/delegate-eligibility.js';
import { delegatedVisibleWhere } from '../../shared/change-requests/delegation-authority.js';
import { todayDate } from '../../shared/time/today.js';
import { COMMON_ERRORS } from '../../shared/exception/error-codes.js';
import { courseTarget } from '../../shared/courses/course-target.js';
import { AppException } from '../../shared/exception/app.exception.js';
import { HOME_FACULTY_CODE } from '../../shared/org-units/home-faculty.js';
import type { PrismaService } from '../../shared/prisma/prisma.service.js';
import { lockSyllabusAssessment } from '../../shared/syllabi/syllabus-assessment-lock.js';
import { SYLLABUS_ERRORS } from './syllabus.errors.js';

export const SYLLABUS_COURSE_SELECT = {
  id: true,
  courseCode: true,
  courseSymbol: true,
  courseName: true,
  englishName: true,
  credits: true,
  status: true,
  ownerFacultyId: true,
  ownerGroupId: true,
  ownerFaculty: { select: { unitCode: true, unitName: true } },
  ownerGroup: { select: { groupName: true } },
  knowledgeBlock: { select: { blockName: true } },
  relationsAsTarget: {
    where: {
      relationType: {
        in: [
          CourseRelationType.PREREQUISITE,
          CourseRelationType.PRIOR,
          CourseRelationType.COREQUISITE,
        ],
      },
      sourceCourse: { status: { not: CourseStatus.CANCELLED } },
    },
    select: {
      relationType: true,
      sourceCourse: { select: { courseCode: true, courseName: true } },
    },
    orderBy: { sourceCourse: { courseCode: 'asc' } },
  },
  // Corequisites are symmetric even when the catalog stores only one direction.
  relationsAsSource: {
    where: {
      relationType: CourseRelationType.COREQUISITE,
      targetCourse: { status: { not: CourseStatus.CANCELLED } },
    },
    select: {
      relationType: true,
      targetCourse: { select: { courseCode: true, courseName: true } },
    },
    orderBy: { targetCourse: { courseCode: 'asc' } },
  },
  curriculumItems: {
    where: { version: { sourceRequestId: null } },
    select: { version: { select: { programId: true } } },
  },
  lecturers: {
    select: {
      lecturerId: true,
      isPrimary: true,
      lecturer: { select: { fullName: true } },
    },
    orderBy: [
      { isPrimary: 'desc' as const },
      { lecturer: { fullName: 'asc' as const } },
    ],
  },
} as const satisfies Prisma.CourseSelect;
export type SyllabusCourseRow = Prisma.CourseGetPayload<{
  select: typeof SYLLABUS_COURSE_SELECT;
}>;

export const SYLLABUS_ACCESS_SELECT = {
  id: true,
  status: true,
  courseId: true,
  sourceRequestId: true,
  course: { select: SYLLABUS_COURSE_SELECT },
  ...REQUEST_DRAFT_SELECT,
} as const satisfies Prisma.SyllabusSelect;
export type SyllabusAccessRow = Prisma.SyllabusGetPayload<{
  select: typeof SYLLABUS_ACCESS_SELECT;
}>;

export function syllabusTarget(course: SyllabusCourseRow) {
  return {
    ...courseTarget(course),
    programIds:
      course.curriculumItems?.map((item) => item.version.programId) ?? [],
  };
}

// Group membership alone does not confer authorship of every syllabus in the group.
export function assignedToCourse(
  access: AccessContext,
  course: SyllabusCourseRow,
): boolean {
  return (
    !access.isOnlyRole('R5') ||
    !!course.lecturers?.some((row) => row.lecturerId === access.userId)
  );
}

export function assertCourseAssignment(
  access: AccessContext,
  course: SyllabusCourseRow,
): void {
  if (!assignedToCourse(access, course))
    throw new AppException(COMMON_ERRORS.OUT_OF_SCOPE);
}

// Never-submitted drafts are private. Submitted copies also follow the named, pool and delegated approvers.
export async function assertCopyReadable(
  db: PrismaService,
  access: AccessContext,
  row: {
    sourceRequestId: string | null;
    sourceRequest: { createdById: string; id: string } | null;
  },
): Promise<void> {
  const id = row.sourceRequestId ?? row.sourceRequest?.id;
  if (!id || row.sourceRequest?.createdById === access.userId) return;
  if (access.has(PERMISSIONS.CHANGE_REQUEST_VIEW) && canActAsDelegate(access)) {
    const scope = access.scopeFor(PERMISSIONS.CHANGE_REQUEST_VIEW);
    const approvers: Prisma.ChangeRequestWhereInput[] = [
      { steps: { some: { approverId: access.userId } } },
      { steps: { some: { performedById: access.userId } } },
    ];
    if (access.isOnlyRole('R2')) {
      approvers.push({
        steps: {
          some: {
            forFacultyId: scope.all
              ? { not: null }
              : { in: [...scope.orgUnitIds] },
          },
        },
      });
    }
    if (!access.isOnlyRole('R1')) {
      approvers.push(
        ...(await delegatedVisibleWhere(db, access.userId, todayDate(), id)),
      );
    }
    const visible = await db.changeRequest.findFirst({
      where: {
        id,
        submissionRound: { gt: 0 },
        ...(!access.isOnlyRole('R1') && { OR: approvers }),
      },
      select: { id: true },
    });
    if (visible) return;
  }
  throw new AppException(SYLLABUS_ERRORS.SYLLABUS_NOT_FOUND);
}

// The syllabus follows the course: home-faculty courses are open to request holders until a revision is published.
// HISTORICAL counts as released too: a superseded revision still means the syllabus has been published.
export async function syllabusEditState(
  prisma: Pick<PrismaService, 'syllabus'>,
  course: SyllabusCourseRow,
): Promise<EditState> {
  const published = await prisma.syllabus.findFirst({
    where: { courseId: course.id, status: { not: SyllabusStatus.DRAFT } },
    select: { id: true },
  });
  return {
    released: published !== null,
    draftOpenToRequestHolders:
      course.ownerFaculty.unitCode === HOME_FACULTY_CODE,
  };
}

// Students (program.view scoped to their own program) read published revisions only.
export function seesDrafts(access: AccessContext): boolean {
  return (
    access.has(PERMISSIONS.PROGRAM_VIEW) &&
    access.scopeFor(PERMISSIONS.PROGRAM_VIEW).all
  );
}

export function assertCourseVisible(
  course: SyllabusCourseRow | null,
  access: AccessContext,
): asserts course is SyllabusCourseRow {
  if (
    !course ||
    (course.status === CourseStatus.CANCELLED &&
      !access.has(PERMISSIONS.COURSE_EDIT))
  ) {
    throw new AppException(SYLLABUS_ERRORS.COURSE_NOT_FOUND);
  }
}

export function assertRevisionVisible(
  row: SyllabusAccessRow | null,
  access: AccessContext,
): asserts row is SyllabusAccessRow {
  if (!row || (row.status === SyllabusStatus.DRAFT && !seesDrafts(access))) {
    throw new AppException(SYLLABUS_ERRORS.SYLLABUS_NOT_FOUND);
  }
  assertCourseVisible(row.course, access);
}

// Every write to a revision or its rows goes through here, in this order. CLO writes pass clo.edit.
// A request's working copy is writable by its creator while the request is a Draft (F-13); published data is not.
export async function assertDraftWrite(
  prisma: Pick<PrismaService, 'syllabus'>,
  access: AccessContext,
  row: SyllabusAccessRow | null,
  permission: PermissionCode = PERMISSIONS.SYLLABUS_EDIT,
): Promise<SyllabusAccessRow> {
  assertRevisionVisible(row, access);
  assertCourseAssignment(access, row.course);
  await assertEditPath(
    access,
    permission,
    syllabusTarget(row.course),
    row.sourceRequest,
    () => syllabusEditState(prisma, row.course),
    row.course.ownerFaculty.unitCode !== HOME_FACULTY_CODE,
  );
  if (row.status !== SyllabusStatus.DRAFT) {
    throw new AppException(SYLLABUS_ERRORS.SYLLABUS_NOT_DRAFT);
  }
  if (row.course.status === CourseStatus.CANCELLED) {
    throw new AppException(SYLLABUS_ERRORS.COURSE_CANCELLED);
  }
  return row;
}

// Submission locks the request before the revision. Read both after acquiring those locks.
export async function lockDraftForWrite(
  tx: Prisma.TransactionClient,
  syllabusId: string,
  access: AccessContext,
  permission: PermissionCode = PERMISSIONS.SYLLABUS_EDIT,
) {
  await lockSyllabusAssessment(tx, syllabusId);
  const row = await tx.syllabus.findUnique({
    where: { id: syllabusId },
    select: SYLLABUS_ACCESS_SELECT,
  });
  return assertDraftWrite(tx, access, row, permission);
}

// Every write to a revision's rows touches the revision's updatedAt ("Cập nhật lúc").
export function touchSyllabus(
  client: Pick<PrismaService, 'syllabus'>,
  syllabusId: string,
): Promise<unknown> {
  return client.syllabus.update({
    where: { id: syllabusId },
    data: { updatedAt: new Date() },
  });
}

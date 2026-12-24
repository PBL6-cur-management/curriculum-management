import { Prisma, ProgramVersionStatus } from '../../generated/prisma/client.js';
import { AppException } from '../../shared/exception/app.exception.js';
import { gradingRequest } from '../../shared/releases/grading-changes.js';
import {
  lockPrograms,
  lockCourses,
} from '../../shared/releases/release-locks.js';
import { RELEASE_ERRORS } from '../../shared/releases/release.errors.js';
import { toIsoDay } from '../../shared/time/today.js';
import { assertCohortScheduleDates } from './cohort-schedule-check.js';
import { SEMESTER_ERRORS } from './semesters.errors.js';

// The semester itself is already locked. Two different semesters can move
// opposite ends of the same dependency or assignment, so serialize by program
// and read the actual dates only after the locks have been acquired.
export async function assertSemesterStartChange(
  tx: Prisma.TransactionClient,
  semesterId: string,
  start: Date | null,
  today: Date,
): Promise<void> {
  const affected = await tx.programVersion.findMany({
    where: {
      OR: [
        {
          effectiveSemesterId: semesterId,
          status: ProgramVersionStatus.PENDING,
        },
        { cohortVersions: { some: { fromSemesterId: semesterId } } },
      ],
    },
    select: {
      programId: true,
      status: true,
      effectiveSemesterId: true,
      originRequestId: true,
    },
  });
  const pending = affected.filter(
    (row) =>
      row.effectiveSemesterId === semesterId &&
      row.status === ProgramVersionStatus.PENDING,
  );
  const syllabi = await tx.syllabus.findMany({
    where: { effectiveSemesterId: semesterId, status: 'PENDING' },
    select: { courseId: true, originRequestId: true },
  });
  if ((pending.length || syllabi.length) && !start) {
    throw new AppException({
      ...SEMESTER_ERRORS.SEMESTER_IN_USE,
      message:
        'Không thể xóa ngày bắt đầu của học kỳ có phiên bản chờ hiệu lực.',
    });
  }

  // Match VersionActivator's semester → request → program lock order when
  // this edit can also activate releases and close their approval requests.
  if (start && start <= today) {
    const requests = [
      ...new Set(
        [...pending, ...syllabi].flatMap((row) =>
          row.originRequestId ? [row.originRequestId] : [],
        ),
      ),
    ];
    if (requests.length) {
      await tx.$queryRaw`SELECT "id" FROM "ChangeRequest" WHERE "id" IN (${Prisma.join(requests)}) ORDER BY "id" FOR UPDATE`;
      const origins = await tx.changeRequest.findMany({
        where: { id: { in: requests } },
        select: { id: true, requestType: true },
      });
      for (const origin of origins)
        if (await gradingRequest(tx, origin))
          throw new AppException(RELEASE_ERRORS.SEMESTER_ALREADY_STARTED);
    }
  }
  await lockPrograms(
    tx,
    affected.map((row) => row.programId),
  );

  const standing = await tx.programVersion.count({
    where: {
      effectiveSemesterId: semesterId,
      OR: [
        { status: 'ACTIVE' },
        {
          status: 'HISTORICAL',
          NOT: {
            effectiveSemester: { startDate: { gt: today } },
            correctedBy: { status: { not: 'DRAFT' } },
          },
        },
      ],
    },
  });
  if (standing) throw new AppException(SEMESTER_ERRORS.SEMESTER_IN_USE);
  await lockCourses(
    tx,
    syllabi.map((row) => row.courseId),
  );
  if (start && syllabi.length) {
    const semester = {
      select: { effectiveSemester: { select: { startDate: true, id: true } } },
    } as const;
    const revisions = await tx.syllabus.findMany({
      where: { effectiveSemesterId: semesterId, status: 'PENDING' },
      select: { previousVersion: semester, nextVersion: semester },
    });
    for (const revision of revisions) {
      const prev = revision.previousVersion?.effectiveSemester;
      const next = revision.nextVersion?.effectiveSemester;
      if (
        (prev?.startDate && prev.id !== semesterId && prev.startDate > start) ||
        (next?.startDate && next.id !== semesterId && next.startDate < start)
      )
        throw new AppException(RELEASE_ERRORS.EFFECTIVE_BEFORE_BASE);
    }
  }
  if (start && pending.length) await assertPendingOrder(tx, semesterId, start);
  await assertCohortScheduleDates(tx, semesterId, start);
}

// Follow only explicit lineage. A correction may have a higher minor number
// than an unrelated successor. Releases in the same semester move together.
async function assertPendingOrder(
  tx: Prisma.TransactionClient,
  semesterId: string,
  start: Date,
): Promise<void> {
  const semester = { select: { id: true, startDate: true } } as const;
  const versions = await tx.programVersion.findMany({
    where: {
      effectiveSemesterId: semesterId,
      status: ProgramVersionStatus.PENDING,
    },
    select: {
      previousVersion: { select: { effectiveSemester: semester } },
      nextVersions: {
        where: { status: { not: ProgramVersionStatus.DRAFT } },
        select: { effectiveSemester: semester },
      },
    },
  });
  for (const version of versions) {
    const base = version.previousVersion?.effectiveSemester;
    if (base?.startDate && base.id !== semesterId && start < base.startDate) {
      throw new AppException({
        ...RELEASE_ERRORS.EFFECTIVE_BEFORE_BASE,
        message: `Ngày bắt đầu không được sớm hơn ngày hiệu lực của phiên bản gốc (${toIsoDay(base.startDate)}).`,
      });
    }
    for (const { effectiveSemester: next } of version.nextVersions) {
      if (next?.startDate && next.id !== semesterId && start > next.startDate) {
        throw new AppException({
          ...RELEASE_ERRORS.EFFECTIVE_BEFORE_BASE,
          message: `Ngày bắt đầu không được muộn hơn ngày hiệu lực của phiên bản kế tiếp (${toIsoDay(next.startDate)}).`,
        });
      }
    }
  }
}

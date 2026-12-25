import type { Prisma } from '../../generated/prisma/client.js';
import { lockRequisiteGraph } from '../courses/requisite-graph.js';
import { AppException } from '../exception/app.exception.js';
import { todayDate } from '../time/today.js';
import { moveAssignments } from './assignment-move.js';
import { gradingRequest } from './grading-changes.js';
import {
  lockSemesters,
  lockRequest,
  lockPrograms,
  lockCourses,
} from './release-locks.js';
import { RELEASE_ERRORS } from './release.errors.js';
import {
  requireSemesterStart,
  type StartedSemester,
} from './semester-start.js';
import type { RescheduleDto } from './reschedule.dto.js';
import type { VersionActivator } from './version.activator.js';
import { APPLIED_VERSION_ERRORS } from './applied-version.errors.js';

type Tx = Prisma.TransactionClient;
type Target = { programId: string; versionId: string } | { requestId: string };
const effective = {
  select: { effectiveSemester: { select: { startDate: true } } },
} as const;

export async function assertRescheduleDate(
  tx: Tx,
  semester: StartedSemester,
  today: Date,
  requestId: string | null,
  confirmed: boolean,
) {
  if (semester.startDate > today) return;
  if (
    !confirmed ||
    (requestId &&
      (await gradingRequest(
        tx,
        await tx.changeRequest.findUniqueOrThrow({
          where: { id: requestId },
          select: { id: true, requestType: true },
        }),
      )))
  )
    throw new AppException(RELEASE_ERRORS.SEMESTER_ALREADY_STARTED);
}

export async function assertVersionOrder(
  tx: Tx,
  versionId: string,
  semester: StartedSemester,
) {
  const visited = new Set<string>();
  let cursor: string | null = versionId;
  while (cursor && !visited.has(cursor)) {
    visited.add(cursor);
    const row: {
      correctionOfId?: string | null;
      previousVersion: { effectiveSemester: { startDate: Date | null } | null } | null;
      nextVersions: {
        id?: string;
        effectiveSemester: { startDate: Date | null } | null;
      }[];
    } = await tx.programVersion.findUniqueOrThrow({
      where: { id: cursor },
      select: {
        correctionOfId: true,
        previousVersion: effective,
        nextVersions: {
          where: { status: { not: 'DRAFT' } },
          select: {
            id: true,
            effectiveSemester: { select: { startDate: true } },
          },
        },
      },
    });
    const start = row.previousVersion?.effectiveSemester?.startDate;
    if (
      (start && start > semester.startDate) ||
      row.nextVersions.some(
        (next) =>
          (!next.id || !visited.has(next.id)) &&
          next.effectiveSemester?.startDate &&
          next.effectiveSemester.startDate < semester.startDate,
      )
    )
      throw new AppException(RELEASE_ERRORS.EFFECTIVE_BEFORE_BASE);
    cursor = row.correctionOfId ?? null;
  }
}

// Guard BR-16: a version cannot take effect before any pinned syllabus revision that does not move with it.
export async function assertPinnedSyllabiEffective(
  tx: Tx,
  versionId: string,
  semester: StartedSemester,
  movingSyllabusIds?: ReadonlySet<string>,
) {
  if (!tx.curriculumItem) return;
  const pinned = await tx.curriculumItem.findMany({
    where: { versionId, syllabusId: { not: null } },
    select: {
      syllabus: {
        select: {
          id: true,
          effectiveSemester: { select: { startDate: true } },
        },
      },
    },
  });
  for (const item of pinned) {
    const pin = item.syllabus;
    if (!pin || movingSyllabusIds?.has(pin.id)) continue;
    const pinStart = pin.effectiveSemester?.startDate;
    if (pinStart && pinStart > semester.startDate) {
      throw new AppException(RELEASE_ERRORS.EFFECTIVE_BEFORE_BASE);
    }
  }
}

async function syncPendingSyllabi(
  tx: Tx,
  requestId: string,
  semester: StartedSemester,
) {
  const where = { originRequestId: requestId, status: 'PENDING' } as const;
  const courses = await tx.syllabus.findMany({
    where,
    select: { courseId: true },
  });
  await lockCourses(
    tx,
    courses.map((row) => row.courseId),
  );
  const rows = await tx.syllabus.findMany({
    where,
    select: {
      id: true,
      courseId: true,
      previousVersion: effective,
      nextVersion: effective,
    },
  });
  for (const row of rows) {
    const before = row.previousVersion?.effectiveSemester?.startDate;
    const after = row.nextVersion?.effectiveSemester?.startDate;
    if (
      (before && before > semester.startDate) ||
      (after && after < semester.startDate)
    )
      throw new AppException(RELEASE_ERRORS.EFFECTIVE_BEFORE_BASE);
    await tx.syllabus.update({
      where: { id: row.id, status: 'PENDING' },
      data: { effectiveSemesterId: semester.id },
    });
  }
}

async function pending(tx: Tx, target: Target) {
  const group = 'requestId' in target;
  const versions = await tx.programVersion.findMany({
    where: {
      status: 'PENDING',
      ...(group
        ? { originRequestId: target.requestId }
        : { id: target.versionId, programId: target.programId }),
    },
    select: {
      id: true,
      programId: true,
      originRequestId: true,
      effectiveSemesterId: true,
      correctionOfId: true,
    },
    orderBy: { id: 'asc' },
  });
  if (!group && !versions.length)
    throw new AppException(RELEASE_ERRORS.NOT_PENDING);
  const requestId = group ? target.requestId : versions[0].originRequestId;
  const syllabi = requestId
    ? await tx.syllabus.findMany({
        where: { originRequestId: requestId, status: 'PENDING' },
        select: { id: true, effectiveSemesterId: true },
        orderBy: { id: 'asc' },
      })
    : [];
  if (!versions.length && !syllabi.length)
    throw new AppException(RELEASE_ERRORS.NOT_PENDING);
  const siblings =
    !group && requestId && syllabi.length
      ? await tx.programVersion.findMany({
          where: {
            originRequestId: requestId,
            status: 'PENDING',
            id: { not: target.versionId },
          },
          select: { id: true, effectiveSemesterId: true },
          orderBy: { id: 'asc' },
        })
      : [];
  return { versions, syllabi, requestId, siblings };
}

// Read lock keys optimistically. After waiting for all locks, fail closed if any key changed.
export async function reschedule(
  tx: Tx,
  target: Target,
  dto: RescheduleDto,
  actorId: string,
  activator: VersionActivator,
) {
  const snapshot = await pending(tx, target);
  const { versions, syllabi, requestId } = snapshot;
  const group = 'requestId' in target;
  const locked = new Set([
    dto.effectiveSemesterId,
    ...[...versions, ...syllabi, ...snapshot.siblings].map(
      (row) => row.effectiveSemesterId,
    ),
  ]);
  await lockSemesters(tx, [...locked]);
  if (requestId) {
    await lockRequest(tx, requestId);
    const request = await tx.changeRequest.findUnique({
      where: { id: requestId },
      select: { status: true },
    });
    if (request?.status !== 'APPROVED')
      throw new AppException(RELEASE_ERRORS.NOT_PENDING);
  }
  await lockRequisiteGraph(tx);
  await lockPrograms(
    tx,
    versions.map((row) => row.programId),
  );
  if (JSON.stringify(await pending(tx, target)) !== JSON.stringify(snapshot))
    throw new AppException(RELEASE_ERRORS.APPROVAL_PREVIEW_CHANGED);
  const semester = await requireSemesterStart(tx, dto.effectiveSemesterId);
  const today = todayDate();
  const due = semester.startDate <= today;
  await assertRescheduleDate(
    tx,
    semester,
    today,
    requestId,
    dto.allowPastSemester === true,
  );

  const movingSyllabusIds = new Set(syllabi.map((row) => row.id));
  for (const row of versions) {
    await assertVersionOrder(tx, row.id, semester);
    await assertPinnedSyllabiEffective(tx, row.id, semester, movingSyllabusIds);
    if (row.effectiveSemesterId !== semester.id) {
      if ((dto.moveCohorts ?? true) && row.effectiveSemesterId)
        await moveAssignments(tx, row, semester, actorId);
      if (
        await tx.cohortVersion.findFirst({
          where: {
            programVersionId: row.id,
            disabledAt: null,
            fromSemester: { startDate: { lt: semester.startDate } },
          },
          select: { id: true },
        })
      )
        throw new AppException(
          APPLIED_VERSION_ERRORS.ASSIGNMENT_BEFORE_VERSION,
        );
    }
    await tx.programVersion.update({
      where: { id: row.id, status: 'PENDING' },
      data: {
        effectiveSemesterId: semester.id,
        ...(!row.correctionOfId && { correctionReason: dto.reason }),
      },
    });
  }
  if (requestId)
    await syncRequestSchedule(
      tx,
      requestId,
      semester,
      today,
      group,
      syllabi.length > 0,
      locked,
    );
  if (due) {
    for (const row of versions) await activator.activate(tx, row.id, today);
    for (const row of syllabi)
      await activator.activateSyllabus(tx, row.id, today);
  }
  return snapshot;
}

// A split release must make the revision available at the earliest pending pin.
// The decision itself moves only when all remaining programs agree on the new semester.
export async function syncRequestSchedule(
  tx: Tx,
  requestId: string,
  semester: StartedSemester,
  today: Date,
  wholeRequest: boolean,
  hasSyllabi: boolean,
  locked: ReadonlySet<string | null>,
) {
  const other = wholeRequest
    ? null
    : await tx.programVersion.findFirst({
        where: {
          originRequestId: requestId,
          status: 'PENDING',
          effectiveSemesterId: { not: semester.id },
        },
        orderBy: [{ effectiveSemester: { startDate: 'asc' } }, { id: 'asc' }],
        select: { effectiveSemesterId: true },
      });
  if (!other)
    await tx.changeRequest.update({
      where: { id: requestId },
      data: {
        effectiveSemesterId: semester.id,
        pastSemesterAllowed: semester.startDate <= today,
      },
    });
  if (!hasSyllabi) return;
  let earliest = semester;
  if (other?.effectiveSemesterId) {
    if (!locked.has(other.effectiveSemesterId))
      throw new AppException(RELEASE_ERRORS.APPROVAL_PREVIEW_CHANGED);
    const sibling = await requireSemesterStart(tx, other.effectiveSemesterId);
    if (sibling.startDate < semester.startDate) earliest = sibling;
  }
  await syncPendingSyllabi(tx, requestId, earliest);
}

import type { Prisma } from '../../generated/prisma/client.js';
import { AppException } from '../exception/app.exception.js';
import { APPLIED_VERSION_ERRORS as ERRORS } from './applied-version.errors.js';
import { lockCohorts } from './release-locks.js';
import {
  isBeforeCohortIntake,
  type StartedSemester,
} from './semester-start.js';

export async function moveAssignments(
  tx: Prisma.TransactionClient,
  original: {
    id: string;
    programId: string;
    effectiveSemesterId: string | null;
  },
  semester: StartedSemester,
  actorId: string,
  correctionId?: string,
  lockedSemesterIds?: Set<string>,
) {
  const rows = await tx.cohortVersion.findMany({
    where: {
      programVersionId: original.id,
      disabledAt: null,
      ...(!correctionId && {
        fromSemesterId: original.effectiveSemesterId ?? semester.id,
      }),
    },
    include: { fromSemester: { select: { startDate: true } } },
  });
  if (!rows.length) return;
  await lockCohorts(
    tx,
    rows.map((row) => row.cohortId),
  );
  const cohorts = await tx.cohort.findMany({
    where: { id: { in: rows.map((row) => row.cohortId) } },
    select: { id: true, intakeYear: true },
  });
  const years = new Map(cohorts.map((row) => [row.id, row.intakeYear]));
  const recordedAt = new Date();
  for (const row of rows) {
    // Correction events reference both semesters via foreign keys. Never acquire a new semester lock after the program.
    if (lockedSemesterIds && !lockedSemesterIds.has(row.fromSemesterId))
      throw new AppException(ERRORS.ASSIGNMENT_STATE_CHANGED);
    const followsRelease = row.fromSemesterId === original.effectiveSemesterId;
    const fromSemesterId = followsRelease ? semester.id : row.fromSemesterId;
    const startDate = followsRelease
      ? semester.startDate
      : row.fromSemester.startDate;
    if (!startDate || startDate < semester.startDate)
      throw new AppException(ERRORS.ASSIGNMENT_BEFORE_VERSION);
    if (isBeforeCohortIntake({ startDate }, years.get(row.cohortId)!))
      throw new AppException(ERRORS.BEFORE_COHORT_INTAKE);
    if (
      fromSemesterId !== row.fromSemesterId &&
      (await tx.cohortVersion.findFirst({
        where: {
          id: { not: row.id },
          disabledAt: null,
          cohortId: row.cohortId,
          programVersion: { programId: original.programId },
          fromSemester: { startDate },
        },
        select: { id: true },
      }))
    )
      throw new AppException(ERRORS.ASSIGNMENT_START_CONFLICT);
    const programVersionId = correctionId ?? row.programVersionId;
    const { statusRevision } = await tx.cohortVersion.update({
      where: { id: row.id, statusRevision: row.statusRevision },
      data: {
        programVersionId,
        fromSemesterId,
        statusRevision: { increment: 2 },
      },
      select: { statusRevision: true },
    });
    // The event enum records leaving the old placement and entering the new one.
    const event = { assignmentId: row.id, recordedAt, actorId };
    await tx.cohortVersionEvent.createMany({
      data: [
        {
          ...event,
          action: 'DISABLE',
          revision: statusRevision - 1,
          programVersionId: row.programVersionId,
          fromSemesterId: row.fromSemesterId,
        },
        {
          ...event,
          action: 'RESTORE',
          revision: statusRevision,
          programVersionId,
          fromSemesterId,
        },
      ],
    });
  }
}

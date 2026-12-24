import type { Prisma } from '../../generated/prisma/client.js';
import { AppException } from '../../shared/exception/app.exception.js';
import { APPLIED_VERSION_ERRORS } from '../../shared/releases/applied-version.errors.js';
import { lockCohorts } from '../../shared/releases/release-locks.js';
import { isBeforeCohortIntake } from '../../shared/releases/semester-start.js';
import { SEMESTER_ERRORS } from './semesters.errors.js';

// Both ends of the comparison can move when a pending release is rescheduled.
// Disabled rows still need valid dates so they can be read and restored.
export async function assertCohortScheduleDates(
  tx: Prisma.TransactionClient,
  semesterId: string,
  start: Date | null,
): Promise<void> {
  const links = await tx.cohortVersion.findMany({
    where: {
      OR: [
        { fromSemesterId: semesterId },
        { programVersion: { effectiveSemesterId: semesterId } },
      ],
    },
    select: {
      cohortId: true,
      disabledAt: true,
      fromSemester: { select: { id: true, startDate: true } },
      programVersion: {
        select: {
          programId: true,
          effectiveSemester: { select: { id: true, startDate: true } },
        },
      },
    },
  });
  const ids = [...new Set(links.map((link) => link.cohortId))];
  await lockCohorts(tx, ids);
  const cohorts = ids.length
    ? await tx.cohort.findMany({
        where: { id: { in: ids } },
        select: { id: true, intakeYear: true },
      })
    : [];
  const years = new Map(cohorts.map((row) => [row.id, row.intakeYear]));
  const moving = new Map<string, Set<string>>();
  for (const link of links) {
    const { programId, effectiveSemester } = link.programVersion;
    const changesStart = link.fromSemester.id === semesterId;
    const from = changesStart ? start : link.fromSemester.startDate;
    const effective =
      effectiveSemester?.id === semesterId
        ? start
        : effectiveSemester?.startDate;
    if (!from || !effective)
      throw new AppException(SEMESTER_ERRORS.SEMESTER_IN_USE);
    if (isBeforeCohortIntake({ startDate: from }, years.get(link.cohortId)!))
      throw new AppException(APPLIED_VERSION_ERRORS.BEFORE_COHORT_INTAKE);
    if (from < effective)
      throw new AppException(APPLIED_VERSION_ERRORS.ASSIGNMENT_BEFORE_VERSION);
    if (changesStart && !link.disabledAt) {
      const programs = moving.get(link.cohortId) ?? new Set<string>();
      programs.add(programId);
      moving.set(link.cohortId, programs);
    }
  }
  if (moving.size === 0) return;
  const collisions = await tx.cohortVersion.findMany({
    where: {
      disabledAt: null,
      cohortId: { in: [...moving.keys()] },
      fromSemesterId: { not: semesterId },
      fromSemester: { startDate: start },
    },
    select: { cohortId: true, programVersion: { select: { programId: true } } },
  });
  if (
    collisions.some((row) =>
      moving.get(row.cohortId)?.has(row.programVersion.programId),
    )
  )
    throw new AppException(APPLIED_VERSION_ERRORS.ASSIGNMENT_START_CONFLICT);
}

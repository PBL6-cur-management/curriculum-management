import { createHash } from 'node:crypto';
import {
  ApprovalAction,
  type ChangeRequest,
  type Prisma,
} from '../../generated/prisma/client.js';
import {
  APPROVAL_LEVEL,
  SKIP_REASONS,
} from '../../shared/change-requests/approval.constants.js';
import type { PrismaService } from '../../shared/prisma/prisma.service.js';
import type { TargetVersion } from '../../shared/releases/fan-out-targets.js';

type Subject = Pick<ChangeRequest, 'id' | 'submissionRound'>;
type Impact = Pick<TargetVersion, 'id' | 'programId' | 'program'>;
type ImpactEdition = Pick<TargetVersion, 'id' | 'programId'>;

export interface ActiveAssignmentSnapshot {
  id: string;
  cohortId: string;
  programId: string;
  programVersionId: string;
  fromSemesterId: string;
  statusRevision: number;
}

// Bind confirmation to the exact set of program editions and active cohort assignments displayed to the approver.
// The routing check below is mandatory even for older clients without a preview token.
export function impactRevision(
  request: Subject,
  targets: readonly ImpactEdition[],
  activeAssignments: readonly ActiveAssignmentSnapshot[] = [],
): string {
  const editions = targets
    .map((row) => [row.programId, row.id])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const assignments = activeAssignments
    .map(
      (row) =>
        [
          row.programId,
          row.cohortId,
          row.id,
          row.programVersionId,
          row.fromSemesterId,
          row.statusRevision,
        ] as const,
    )
    .sort((left, right) => {
      for (let i = 0; i < 5; i += 1) {
        const a = String(left[i]);
        const b = String(right[i]);
        if (a !== b) return a < b ? -1 : 1;
      }
      return left[5] - right[5];
    });
  return createHash('sha256')
    .update(
      JSON.stringify([
        request.id,
        request.submissionRound,
        editions,
        assignments,
      ]),
    )
    .digest('hex');
}

export async function readActiveAssignmentsForImpact(
  db: PrismaService | Prisma.TransactionClient,
  programIds: readonly string[],
): Promise<ActiveAssignmentSnapshot[]> {
  if (!programIds.length || !db.cohortVersion) return [];
  const rows = await db.cohortVersion.findMany({
    where: {
      disabledAt: null,
      programVersion: { programId: { in: [...programIds] } },
    },
    select: {
      id: true,
      cohortId: true,
      programVersionId: true,
      fromSemesterId: true,
      statusRevision: true,
      programVersion: { select: { programId: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    cohortId: row.cohortId,
    programId: row.programVersion.programId,
    programVersionId: row.programVersionId,
    fromSemesterId: row.fromSemesterId,
    statusRevision: row.statusRevision,
  }));
}

// Decisions are scoped to the current submission round. A changed plan may drop a
// course. It may not introduce a program or faculty whose required review is missing.
export async function approvalScope(
  db: PrismaService | Prisma.TransactionClient,
  request: Subject,
  targets: readonly Impact[],
) {
  const activeAssignments = await readActiveAssignmentsForImpact(
    db,
    targets.map((t) => t.programId),
  );
  const revision = impactRevision(request, targets, activeAssignments);
  if (!targets.length)
    return { impactRevision: revision, unreviewedProgramCodes: [] as string[] };
  const steps = await db.approvalStep.findMany({
    where: {
      changeRequestId: request.id,
      submissionRound: request.submissionRound,
      approvalLevel: {
        in: [APPROVAL_LEVEL.DIRECTOR, APPROVAL_LEVEL.FACULTY_LEADERSHIP],
      },
    },
    select: {
      approvalLevel: true,
      forProgramId: true,
      forFacultyId: true,
      action: true,
      isSkipped: true,
      skipReason: true,
    },
  });
  const directors = steps.filter(
    (row) => row.approvalLevel === APPROVAL_LEVEL.DIRECTOR,
  );
  const faculties = steps.filter(
    (row) => row.approvalLevel === APPROVAL_LEVEL.FACULTY_LEADERSHIP,
  );
  function satisfied(rows: typeof steps) {
    return (
      rows.length > 0 &&
      rows.every((row) =>
        row.isSkipped
          ? row.skipReason === SKIP_REASONS.CREATOR
          : row.action === ApprovalAction.APPROVE,
      )
    );
  }
  function exempt(rows: typeof steps, reason: string) {
    return (
      rows.length === 1 &&
      rows[0].isSkipped &&
      !rows[0].forProgramId &&
      !rows[0].forFacultyId &&
      rows[0].skipReason === reason
    );
  }
  const foreign =
    exempt(directors, SKIP_REASONS.FOREIGN_COURSE) &&
    exempt(faculties, SKIP_REASONS.FOREIGN_COURSE);
  if (foreign)
    return { impactRevision: revision, unreviewedProgramCodes: [] as string[] };
  const waiveDirector = exempt(directors, SKIP_REASONS.DIRECTOR_EXEMPT);
  const programs = await db.program.findMany({
    where: { id: { in: targets.map((t) => t.programId) } },
    select: { id: true, facultyId: true },
  });
  const owner = new Map(programs.map((p) => [p.id, p.facultyId]));
  const unreviewedProgramCodes = targets
    .filter((t) => {
      const facultyId = owner.get(t.programId);
      return (
        !facultyId ||
        !satisfied(faculties.filter((row) => row.forFacultyId === facultyId)) ||
        (!waiveDirector &&
          !satisfied(
            directors.filter((row) => row.forProgramId === t.programId),
          ))
      );
    })
    .map((t) => t.program.programCode)
    .sort();
  return { impactRevision: revision, unreviewedProgramCodes };
}

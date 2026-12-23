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

// Bind confirmation to the exact set of program editions displayed to the approver.
// The routing check below is mandatory even for older clients without a preview token.
export function impactRevision(
  request: Subject,
  targets: readonly Impact[],
): string {
  const editions = targets
    .map((row) => [row.programId, row.id])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return createHash('sha256')
    .update(JSON.stringify([request.id, request.submissionRound, editions]))
    .digest('hex');
}

// Decisions are scoped to the current submission round. A changed plan may drop a
// course. It may not introduce a program or faculty whose required review is missing.
export async function approvalScope(
  db: PrismaService | Prisma.TransactionClient,
  request: Subject,
  targets: readonly Impact[],
) {
  const revision = impactRevision(request, targets);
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

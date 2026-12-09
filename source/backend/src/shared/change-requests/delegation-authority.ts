import {
  ApprovalAction,
  ApprovalDelegationStatus,
  UserStatus,
  type Prisma,
} from '../../generated/prisma/client.js';
import { USER_REF_SELECT, type UserRefDto } from '../dtos/ref.dto.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { levelOfStatus } from './approval-rules.js';
import { APPROVAL_LEVEL } from './approval.constants.js';
import {
  facultyLeadershipScope,
  facultyLeadershipStepScope,
} from './faculty-leadership.js';

type GrantReader = Pick<PrismaService, 'approvalDelegation'>;
export type DelegatedVisibilityDb = GrantReader &
  Pick<PrismaService, 'changeRequest' | 'roleAssignment'>;

export interface UsableGrant {
  id: string;
  delegatorId: string;
  scopeLevel: number | null;
  delegator: UserRefDto;
}

// F-25 (US-114): a grant counts only while ACTIVE, inside its inclusive Viet Nam days and with both accounts
// active. Checked on every read and again under the decision lock, so a late expiry job never extends authority.
export function usableGrantWhere(
  delegateId: string,
  today: Date,
): Prisma.ApprovalDelegationWhereInput {
  return {
    delegateId,
    status: ApprovalDelegationStatus.ACTIVE,
    validFrom: { lte: today },
    validTo: { gte: today },
    delegator: { status: UserStatus.ACTIVE },
    delegate: { status: UserStatus.ACTIVE },
  };
}

// Oldest grant first, so overlapping grants for one delegator always leave the same evidence (D3).
export function usableGrants(
  db: GrantReader,
  delegateId: string,
  today: Date,
): Promise<UsableGrant[]> {
  return db.approvalDelegation.findMany({
    where: usableGrantWhere(delegateId, today),
    select: {
      id: true,
      delegatorId: true,
      scopeLevel: true,
      delegator: { select: USER_REF_SELECT },
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
}

export const grantCovers = (grant: UsableGrant, level: number): boolean =>
  grant.scopeLevel === null || grant.scopeLevel === level;

export function facultyLeadershipGrants(
  db: Pick<PrismaService, 'roleAssignment'>,
  grants: readonly UsableGrant[],
  today: Date,
) {
  return Promise.all(
    grants
      .filter((grant) => grantCovers(grant, APPROVAL_LEVEL.FACULTY_LEADERSHIP))
      .map(async (grant) => ({
        grant,
        scope: await facultyLeadershipScope(db, grant.delegatorId, today),
      })),
  );
}

// The grant that stands behind deciding one row of `approverId` at `level`, or null.
export function grantFor(
  grants: readonly UsableGrant[],
  approverId: string | null,
  level: number,
): UsableGrant | null {
  if (approverId === null) return null;
  return (
    grants.find(
      (grant) => grant.delegatorId === approverId && grantCovers(grant, level),
    ) ?? null
  );
}

// Delegates can read requests awaiting their decision, and requests they already decided through a grant.
export async function delegatedVisibleWhere(
  db: DelegatedVisibilityDb,
  userId: string,
  today: Date,
  requestId: string,
): Promise<Prisma.ChangeRequestWhereInput[]> {
  const grants = await usableGrants(db, userId, today);
  const decided: Prisma.ChangeRequestWhereInput = {
    steps: { some: { delegation: { delegateId: userId } } },
  };
  if (grants.length === 0) return [decided];
  const request = await db.changeRequest.findUnique({
    where: { id: requestId },
    select: { status: true, submissionRound: true },
  });
  if (!request) return [decided];
  const level = levelOfStatus(request.status);
  if (level === null || level === APPROVAL_LEVEL.ACADEMIC_OFFICE)
    return [decided];
  const covered = grants.filter((grant) => grantCovers(grant, level));
  if (!covered.length) return [decided];
  const scope =
    level === APPROVAL_LEVEL.FACULTY_LEADERSHIP
      ? facultyLeadershipStepScope(
          (await facultyLeadershipGrants(db, covered, today)).map(
            ({ scope }) => scope,
          ),
        )
      : { approverId: { in: covered.map((grant) => grant.delegatorId) } };
  if (!scope) return [decided];
  return [
    decided,
    {
      status: request.status,
      submissionRound: request.submissionRound,
      ...(level !== APPROVAL_LEVEL.FACULTY_LEADERSHIP && {
        createdById: { not: userId },
      }),
      steps: {
        some: {
          ...scope,
          action: ApprovalAction.PENDING,
          approvalLevel: level,
          submissionRound: request.submissionRound,
        },
      },
    },
  ];
}

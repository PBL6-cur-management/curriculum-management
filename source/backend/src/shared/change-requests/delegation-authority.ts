import {
  ApprovalAction,
  ApprovalDelegationStatus,
  ChangeRequestStatus,
  UserStatus,
  type Prisma,
} from '../../generated/prisma/client.js';
import { USER_REF_SELECT, type UserRefDto } from '../dtos/ref.dto.js';
import type { PrismaService } from '../prisma/prisma.service.js';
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
  const facultyGrants = await facultyLeadershipGrants(db, grants, today);
  const facultyWhere = facultyLeadershipStepScope(
    facultyGrants.map(({ scope }) => scope),
  );
  const facultyPending = ChangeRequestStatus.PENDING_FACULTY_LEADERSHIP;
  // Use the same round on the request and its step so a returned round cannot grant access.
  const facultyRequest =
    facultyWhere &&
    (await db.changeRequest.findUnique({
      where: { id: requestId, status: facultyPending },
      select: { submissionRound: true },
    }));
  return [
    decided,
    {
      status: {
        in: [
          ChangeRequestStatus.PENDING_COORDINATOR,
          ChangeRequestStatus.PENDING_DIRECTOR,
        ],
      },
      createdById: { not: userId },
      steps: {
        some: {
          action: ApprovalAction.PENDING,
          OR: grants.map((grant) => ({
            approverId: grant.delegatorId,
            ...(grant.scopeLevel !== null && {
              approvalLevel: grant.scopeLevel,
            }),
          })),
        },
      },
    },
    ...(facultyRequest && facultyWhere
      ? [
          {
            status: facultyPending,
            submissionRound: facultyRequest.submissionRound,
            steps: {
              some: {
                ...facultyWhere,
                action: ApprovalAction.PENDING,
                approvalLevel: APPROVAL_LEVEL.FACULTY_LEADERSHIP,
                submissionRound: facultyRequest.submissionRound,
              },
            },
          },
        ]
      : []),
  ];
}

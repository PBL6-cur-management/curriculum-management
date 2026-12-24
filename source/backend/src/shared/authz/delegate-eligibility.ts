import type { Prisma } from '../../generated/prisma/client.js';
import { activeDirectorWhere } from '../programs/active-director.js';
import { activeMembershipWhere } from '../subject-groups/active-membership.js';
import { coversDay } from '../time/validity.js';
import type { AccessContext } from './access-context.js';

const STAFF_ROLES = ['R1', 'R2', 'R3', 'R4', 'R5'];

export function canActAsDelegate(access: AccessContext): boolean {
  return access.assignments.some(
    ({ roleCode }) =>
      (!access.activeRoleCode || access.activeRoleCode === roleCode) &&
      STAFF_ROLES.includes(roleCode),
  );
}

// Mirror manual and derived role sources. A student account alone never qualifies.
export function eligibleDelegateWhere(today: Date): Prisma.UserWhereInput {
  return {
    status: 'ACTIVE',
    OR: [
      {
        roleAssignments: {
          some: {
            revokedAt: null,
            ...coversDay(today),
            role: { roleCode: { in: STAFF_ROLES } },
          },
        },
      },
      { programDirectorships: { some: activeDirectorWhere(today) } },
      { subjectGroupMemberships: { some: activeMembershipWhere(today) } },
      {
        courseTeachingAssignments: {
          some: { course: { ownerGroupId: { not: null } } },
        },
      },
    ],
  };
}

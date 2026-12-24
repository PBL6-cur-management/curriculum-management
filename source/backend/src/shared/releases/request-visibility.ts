import type { Prisma } from '../../generated/prisma/client.js';
import type { AccessContext } from '../authz/access-context.js';
import { PERMISSIONS } from '../authz/permission-codes.js';
// D9: unscoped viewers see every submitted request; everyone sees their own; a never-submitted draft is private.
// A scoped viewer also sees what they approve and what lies inside their scope.
export function visibleWhere(
  access: AccessContext,
): Prisma.ChangeRequestWhereInput {
  const mine: Prisma.ChangeRequestWhereInput = { createdById: access.userId };
  const scope = access.scopeFor(PERMISSIONS.CHANGE_REQUEST_VIEW);
  if (scope.all) {
    return { OR: [mine, { submissionRound: { gt: 0 } }] };
  }
  const orgUnitIds = [...scope.orgUnitIds];
  const subjectGroupIds = [...scope.subjectGroupIds];
  const programIds = [...scope.programIds];
  return {
    OR: [
      mine,
      {
        submissionRound: { gt: 0 },
        OR: [
          { steps: { some: { approverId: access.userId } } },
          { steps: { some: { forFacultyId: { in: orgUnitIds } } } },
          {
            course: {
              OR: [
                { ownerGroupId: { in: subjectGroupIds } },
                { ownerFacultyId: { in: orgUnitIds } },
              ],
            },
          },
          {
            program: {
              OR: [
                { id: { in: programIds } },
                { facultyId: { in: orgUnitIds } },
              ],
            },
          },
          {
            subjectGroup: {
              OR: [
                { id: { in: subjectGroupIds } },
                { facultyId: { in: orgUnitIds } },
              ],
            },
          },
        ],
      },
    ],
  };
}

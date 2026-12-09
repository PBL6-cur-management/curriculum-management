import { describe, expect, it, vi } from 'vitest';
import {
  ApprovalAction,
  ApprovalDelegationStatus,
  ChangeRequestStatus,
  ScopeSource,
  ScopeType,
  type PermissionScope,
} from '../../generated/prisma/client.js';
import {
  AccessContext,
  type ActiveAssignment,
} from '../../shared/authz/access-context.js';
import { PERMISSIONS } from '../../shared/authz/permission-codes.js';
import { APPROVAL_LEVEL } from '../../shared/change-requests/approval.constants.js';
import type { DelegatedVisibilityDb } from '../../shared/change-requests/delegation-authority.js';
import { findVisibleRequest, visibleWhere } from './request-visibility.js';

function viewer(
  scope: PermissionScope,
  groupIds: string[] = [],
): AccessContext {
  const assignment: ActiveAssignment = {
    assignmentId: null,
    roleId: 'r',
    roleCode: 'R',
    roleName: 'R',
    scopeSource: ScopeSource.NONE,
    scopeType: ScopeType.ASSIGNMENT,
    scopeUnit: null,
    scope: {
      all: false,
      orgUnitIds: new Set(['f1']),
      subjectGroupIds: new Set(groupIds),
      programIds: new Set(['p1']),
      studentIds: new Set(),
    },
    permissions: new Map([
      [PERMISSIONS.CHANGE_REQUEST_VIEW, { mode: 'DIRECT', scope }],
    ]),
  };
  return new AccessContext('u1', [assignment]);
}

describe('visibleWhere', () => {
  it('shows an unscoped viewer their own drafts and every submitted request', () => {
    expect(visibleWhere(viewer('ALL'))).toEqual({
      OR: [{ createdById: 'u1' }, { submissionRound: { gt: 0 } }],
    });
  });

  it('shows a scoped viewer their own, what they approve and what lies in their scope, never an unsubmitted draft of others', () => {
    const where = visibleWhere(viewer('SCOPED', ['g1']));
    const [mine, submitted] = where.OR as [
      object,
      { submissionRound: object; OR: object[] },
    ];
    expect(mine).toEqual({ createdById: 'u1' });
    expect(submitted.submissionRound).toEqual({ gt: 0 });
    expect(submitted.OR).toContainEqual({
      steps: { some: { approverId: 'u1' } },
    });
    expect(JSON.stringify(submitted.OR)).toContain(
      '"ownerGroupId":{"in":["g1"]}',
    );
    expect(JSON.stringify(submitted.OR)).toContain('"id":{"in":["p1"]}');
  });
});

describe('delegated request visibility', () => {
  it('limits named delegation visibility to the pending director step of the current round', async () => {
    const status = ChangeRequestStatus.PENDING_DIRECTOR;
    const db = {
      approvalDelegation: {
        findMany: vi.fn().mockResolvedValue([
          { delegatorId: 'director', scopeLevel: 2 },
          { delegatorId: 'coordinator', scopeLevel: 1 },
        ]),
      },
      changeRequest: {
        findUnique: vi.fn().mockResolvedValue({ status, submissionRound: 3 }),
        findFirst: vi.fn().mockResolvedValue({ id: 'request' }),
      },
    };
    await findVisibleRequest(
      db as unknown as DelegatedVisibilityDb,
      'request',
      viewer('SCOPED'),
    );
    expect(db.changeRequest.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: expect.arrayContaining([
            {
              status,
              submissionRound: 3,
              createdById: { not: 'u1' },
              steps: {
                some: {
                  approverId: { in: ['director'] },
                  approvalLevel: 2,
                  submissionRound: 3,
                  action: ApprovalAction.PENDING,
                },
              },
            },
          ]),
        }),
      }),
    );
  });

  it('allows a Level 3 delegate outside the faculty to open a request with a current pending step there', async () => {
    const status = ChangeRequestStatus.PENDING_FACULTY_LEADERSHIP;
    const level = APPROVAL_LEVEL.FACULTY_LEADERSHIP;
    const request = { id: 'request', status, submissionRound: 2 };
    const db = {
      approvalDelegation: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            { id: 'grant', delegatorId: 'dean', scopeLevel: level },
          ]),
      },
      roleAssignment: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            { scopeType: ScopeType.UNIT, scopeUnitId: 'delegated-faculty' },
          ]),
      },
      changeRequest: {
        findUnique: vi.fn().mockResolvedValue(request),
        findFirst: vi.fn().mockResolvedValue(request),
      },
    };

    await expect(
      findVisibleRequest(
        db as unknown as DelegatedVisibilityDb,
        request.id,
        viewer('SCOPED'),
      ),
    ).resolves.toEqual(request);
    expect(db.approvalDelegation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          delegateId: 'u1',
          status: ApprovalDelegationStatus.ACTIVE,
        }),
      }),
    );
    expect(db.roleAssignment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userId: 'dean',
          role: { roleCode: 'R2' },
          revokedAt: null,
        }),
      }),
    );
    expect(db.changeRequest.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: request.id },
      }),
    );
    expect(db.changeRequest.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: request.id,
          OR: expect.arrayContaining([
            {
              status,
              submissionRound: 2,
              steps: {
                some: {
                  forFacultyId: { in: ['delegated-faculty'] },
                  action: ApprovalAction.PENDING,
                  submissionRound: 2,
                  approvalLevel: level,
                },
              },
            },
          ]),
        },
      }),
    );
  });
});

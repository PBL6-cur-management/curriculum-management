import { describe, expect, it, vi } from 'vitest';
import { AccessContext } from '../../shared/authz/access-context.js';
import { PERMISSIONS } from '../../shared/authz/permission-codes.js';
import { ApprovalDelegationsService } from './approval-delegations.service.js';

const actor = (roleCode: string) =>
  new AccessContext(
    'caller',
    [
      {
        roleCode,
        assignmentId: null,
        roleId: 'r',
        roleName: roleCode,
        scopeSource: 'NONE',
        scopeType: 'SYSTEM',
        scope: { all: true },
        scopeUnit: null,
        permissions: new Map([
          [PERMISSIONS.DELEGATION_MANAGE, { mode: 'DIRECT', scope: 'ALL' }],
        ]),
      },
    ],
    roleCode,
    [
      { roleCode: 'R1', roleName: 'Office' },
      { roleCode, roleName: roleCode },
    ],
  );

function setup() {
  const db = {
    user: {
      findMany: vi.fn().mockResolvedValue([
        { id: 'caller', status: 'ACTIVE' },
        { id: 'student', status: 'ACTIVE' },
      ]),
      findFirst: vi.fn().mockResolvedValue(null),
    },
    subjectGroupMember: { findFirst: vi.fn().mockResolvedValue({ id: 'g' }) },
    roleAssignment: { findFirst: vi.fn().mockResolvedValue({ id: 'office' }) },
    programDirectorAssignment: { findFirst: vi.fn().mockResolvedValue(null) },
    approvalDelegation: {
      create: vi.fn(),
      findMany: vi.fn().mockResolvedValue([{ id: 'grant' }]),
    },
    $transaction: vi.fn(),
  };
  db.$transaction.mockImplementation((work: (tx: unknown) => unknown) =>
    work(db),
  );
  return {
    db,
    service: new ApprovalDelegationsService(db as never, {} as never),
  };
}

describe('ApprovalDelegationsService', () => {
  it('does not mix a held R1 with the active R4 role', async () => {
    const { service } = setup();
    expect((await service.access(actor('R4'))).canManageOthers).toBe(false);
    await expect(service.levels(actor('R4'), 'other')).rejects.toMatchObject({
      code: 'DELEGATION_OUT_OF_SCOPE',
    });
    expect((await service.access(actor('R1'))).canManageOthers).toBe(true);
  });
  it('ignores grants when the current role is R6', async () => {
    const { service, db } = setup();
    expect((await service.access(actor('R6'))).hasIncomingDelegation).toBe(
      false,
    );
    expect(db.approvalDelegation.findMany).not.toHaveBeenCalled();
  });
  it('rechecks eligibility in the transaction before creating a grant', async () => {
    const { service, db } = setup();
    await expect(
      service.create(actor('R4'), {
        delegateId: 'student',
        validFrom: '2026-01-01',
        validTo: '2099-01-01',
      }),
    ).rejects.toMatchObject({ code: 'DELEGATION_RECIPIENT_INELIGIBLE' });
    expect(db.user.findFirst.mock.calls[0][0].where).toMatchObject({
      id: 'student',
      status: 'ACTIVE',
      OR: expect.arrayContaining([
        expect.objectContaining({
          roleAssignments: {
            some: expect.objectContaining({
              role: { roleCode: { in: ['R1', 'R2', 'R3', 'R4', 'R5'] } },
            }),
          },
        }),
      ]),
    });
    expect(db.approvalDelegation.create).not.toHaveBeenCalled();
  });
});

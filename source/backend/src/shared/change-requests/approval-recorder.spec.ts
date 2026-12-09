import {
  ApprovalAction,
  ChangeRequestStatus,
  ChangeRequestType,
  ScopeType,
  type Prisma,
} from '../../generated/prisma/client.js';
import { fromIsoDay } from '../time/today.js';
import { PENDING_STATUS_BY_LEVEL } from './approval.constants.js';
import { ApprovalRecorder, type DecisionSubject } from './approval-recorder.js';

const TODAY = fromIsoDay('2026-10-20');
const request: DecisionSubject = {
  id: 'r1',
  status: ChangeRequestStatus.PENDING_COORDINATOR,
  submissionRound: 1,
  createdById: 'creator',
  requestType: ChangeRequestType.SYLLABUS_CONTENT,
};

function client() {
  return {
    changeRequest: {
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      update: vi.fn().mockResolvedValue({}),
    },
    approvalStep: {
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      findMany: vi.fn().mockResolvedValue([]),
    },
    roleAssignment: {
      findFirst: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
    },
    approvalDelegation: { findMany: vi.fn().mockResolvedValue([]) },
    user: { findUnique: vi.fn().mockResolvedValue(null) },
  };
}
const asTx = (db: ReturnType<typeof client>) =>
  db as unknown as Prisma.TransactionClient;

describe('ApprovalRecorder', () => {
  const recorder = new ApprovalRecorder();

  it('refuses a claim when the status or round moved', async () => {
    const db = client();
    db.changeRequest.updateMany.mockResolvedValue({ count: 0 });
    await expect(recorder.claim(asTx(db), request)).rejects.toMatchObject({
      code: 'REQUEST_STATE_CHANGED',
    });
  });

  it('refuses to record a row that is no longer PENDING', async () => {
    const db = client();
    db.approvalStep.updateMany.mockResolvedValue({ count: 1 });
    await expect(
      recorder.record(asTx(db), ['a', 'b'], {
        action: ApprovalAction.APPROVE,
        remark: null,
        performedById: 'u',
        isOverride: false,
      }),
    ).rejects.toMatchObject({ code: 'STEP_ALREADY_DECIDED' });
  });

  describe('advance', () => {
    it('waits while the level still has a PENDING row', async () => {
      const db = client();
      db.approvalStep.findMany.mockResolvedValue([
        { approvalLevel: 1 },
        { approvalLevel: 3 },
      ]);
      await expect(recorder.advance(asTx(db), request)).resolves.toEqual({
        kind: 'WAITING',
      });
      expect(db.changeRequest.update).not.toHaveBeenCalled();
    });

    it('moves to the lowest higher level with a PENDING row', async () => {
      const db = client();
      db.approvalStep.findMany.mockResolvedValue([{ approvalLevel: 4 }]);
      await expect(recorder.advance(asTx(db), request)).resolves.toEqual({
        kind: 'NEXT_LEVEL',
        level: 4,
      });
      expect(db.changeRequest.update).toHaveBeenCalledWith({
        where: { id: 'r1' },
        data: {
          status: ChangeRequestStatus.PENDING_ACADEMIC_OFFICE,
          levelEnteredAt: expect.any(Date),
        },
      });
    });

    it('is complete when nothing is left', async () => {
      const db = client();
      await expect(recorder.advance(asTx(db), request)).resolves.toEqual({
        kind: 'COMPLETE',
      });
    });
  });

  describe('actionableRows', () => {
    const roles = [
      ['R4', 1],
      ['R3', 2],
      ['R2', 3],
      ['R1', 4],
      ['R5', null],
      ['R6', null],
      ['CUSTOM', null],
    ] as const;

    it.each(roles)(
      'restricts active %s to approval level %s',
      async (role, allowedLevel) => {
        for (const level of [1, 2, 3, 4] as const) {
          const db = client();
          db.roleAssignment.findFirst.mockResolvedValue({ id: 'office-role' });
          db.roleAssignment.findMany.mockResolvedValue([
            { scopeType: ScopeType.SYSTEM },
          ]);
          db.approvalStep.findMany.mockResolvedValue([
            { id: 's1', approverId: 'approver', forFacultyId: 'f1' },
          ]);
          const rows = await recorder.actionableRows(
            asTx(db),
            { ...request, status: PENDING_STATUS_BY_LEVEL[level] },
            'approver',
            TODAY,
            role,
          );
          expect(rows).toHaveLength(level === allowedLevel ? 1 : 0);
          if (level !== allowedLevel) {
            expect(db.approvalStep.findMany).not.toHaveBeenCalled();
            expect(db.approvalDelegation.findMany).not.toHaveBeenCalled();
          }
        }
      },
    );

    it.each([null, 'R4', 'R3', 'R5'])(
      'checks the active role (%s) before applying delegated authority',
      async (role) => {
        const db = client();
        db.approvalDelegation.findMany.mockResolvedValue([
          { id: 'grant', delegatorId: 'boss', scopeLevel: 1 },
        ]);
        db.approvalStep.findMany.mockResolvedValue([
          { id: 'delegated', approverId: 'boss' },
        ]);
        const rows = await recorder.actionableRows(
          asTx(db),
          request,
          'deputy',
          TODAY,
          role,
        );
        expect(rows).toEqual(
          role === null || role === 'R4'
            ? [
                {
                  id: 'delegated',
                  approverId: 'boss',
                  viaDelegationId: 'grant',
                },
              ]
            : [],
        );
      },
    );

    it('returns nothing to the creator', async () => {
      const db = client();
      await expect(
        recorder.actionableRows(asTx(db), request, 'creator', TODAY),
      ).resolves.toEqual([]);
      expect(db.approvalStep.findMany).not.toHaveBeenCalled();
    });

    it('returns the own rows of a demo creator (canSelfApprove)', async () => {
      const db = client();
      db.user.findUnique.mockResolvedValue({ canSelfApprove: true });
      db.approvalStep.findMany.mockResolvedValue([
        { id: 's1', approverId: 'creator' },
      ]);
      await expect(
        recorder.actionableRows(asTx(db), request, 'creator', TODAY),
      ).resolves.toEqual([
        { id: 's1', approverId: 'creator', viaDelegationId: null },
      ]);
    });

    it('returns nothing outside a pending status', async () => {
      const db = client();
      await expect(
        recorder.actionableRows(
          asTx(db),
          { ...request, status: ChangeRequestStatus.DRAFT },
          'u',
          TODAY,
        ),
      ).resolves.toEqual([]);
    });

    it('matches the approver on levels 1 and 2', async () => {
      const db = client();
      await recorder.actionableRows(asTx(db), request, 'coordinator', TODAY);
      expect(db.approvalStep.findMany.mock.calls[0][0].where).toMatchObject({
        approverId: { in: ['coordinator'] },
        approvalLevel: 1,
        submissionRound: 1,
      });
    });

    it('adds the rows of a usable grant, marked with that grant (F-25)', async () => {
      const db = client();
      db.approvalDelegation.findMany.mockResolvedValue([
        { id: 'g-level2', delegatorId: 'boss', scopeLevel: 2 },
        { id: 'g-any', delegatorId: 'boss', scopeLevel: null },
      ]);
      db.approvalStep.findMany.mockResolvedValue([
        { id: 'own', approverId: 'deputy' },
        { id: 'theirs', approverId: 'boss' },
        { id: 'stranger', approverId: 'other' },
      ]);
      const rows = await recorder.actionableRows(
        asTx(db),
        request,
        'deputy',
        TODAY,
      );
      expect(rows.map((row) => [row.id, row.viaDelegationId])).toEqual([
        ['own', null],
        ['theirs', 'g-any'],
      ]);
    });

    it('records delegated rows with their grant and own rows without', async () => {
      const db = client();
      await recorder.recordRows(
        asTx(db),
        [
          { id: 'own', viaDelegationId: null },
          { id: 'theirs', viaDelegationId: 'g1' },
        ] as never,
        {
          action: ApprovalAction.APPROVE,
          remark: null,
          performedById: 'deputy',
          isOverride: false,
        },
      );
      const calls = db.approvalStep.updateMany.mock.calls.map((call) => [
        call[0].where.id.in,
        call[0].data.delegationId,
      ]);
      expect(calls).toEqual([
        [['own'], null],
        [['theirs'], 'g1'],
      ]);
    });

    it('lets only an academic-office holder act at level 3, on any row', async () => {
      const db = client();
      const final = {
        ...request,
        status: ChangeRequestStatus.PENDING_ACADEMIC_OFFICE,
      };
      await expect(
        recorder.actionableRows(asTx(db), final, 'outsider', TODAY),
      ).resolves.toEqual([]);
      db.roleAssignment.findFirst.mockResolvedValue({ id: 'ra' });
      await recorder.actionableRows(asTx(db), final, 'office', TODAY);
      expect(
        db.approvalStep.findMany.mock.calls[0][0].where,
      ).not.toHaveProperty('approverId');
    });
  });
});

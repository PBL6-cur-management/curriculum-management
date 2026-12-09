import {
  ApprovalAction,
  ChangeRequestStatus,
  ChangeRequestType,
  ScopeType,
} from '../../generated/prisma/client.js';
import { AccessContext } from '../../shared/authz/access-context.js';
import { APPROVAL_LEVEL } from '../../shared/change-requests/approval.constants.js';
import type { PrismaService } from '../../shared/prisma/prisma.service.js';
import { ApprovalQueueReader } from './approval-queue.reader.js';

const request = (patch: object = {}) => ({
  id: 'r1',
  requestCode: 'DX-2026-0001',
  title: 'Sửa',
  requestType: ChangeRequestType.SYLLABUS_CONTENT,
  status: ChangeRequestStatus.PENDING_COORDINATOR,
  submissionRound: 1,
  levelEnteredAt: new Date(Date.now() - 3 * 86_400_000),
  createdBy: { id: 'creator', fullName: 'C' },
  ...patch,
});
const step = (patch: object = {}, req: object = {}) => ({
  approverId: 'me',
  submissionRound: 1,
  approvalLevel: 1,
  action: ApprovalAction.PENDING,
  createdAt: new Date('2026-10-01T00:00:00Z'),
  forSubjectGroup: { groupCode: 'GA' },
  forProgram: null,
  changeRequest: request(req),
  ...patch,
});

describe('ApprovalQueueReader', () => {
  const stepsFindMany = vi.fn();
  const requestsFindMany = vi.fn();
  const roleFindFirst = vi.fn();
  const roleFindMany = vi.fn();
  const userFindUnique = vi.fn();
  const prisma = {
    approvalDelegation: { findMany: vi.fn().mockResolvedValue([]) },
    approvalStep: { findMany: stepsFindMany },
    changeRequest: { findMany: requestsFindMany },
    roleAssignment: { findFirst: roleFindFirst, findMany: roleFindMany },
    user: { findUnique: userFindUnique },
  };
  const reader = new ApprovalQueueReader(prisma as unknown as PrismaService);
  const access = new AccessContext('me', []);

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.approvalDelegation.findMany.mockResolvedValue([]);
    stepsFindMany.mockResolvedValue([]);
    requestsFindMany.mockResolvedValue([]);
    roleFindFirst.mockResolvedValue(null);
    roleFindMany.mockResolvedValue([]);
    userFindUnique.mockResolvedValue({ canSelfApprove: false });
  });

  it("leaves out the caller's own requests", async () => {
    await reader.read({}, access);
    expect(stepsFindMany.mock.calls[0][0].where.changeRequest).toMatchObject({
      createdById: { not: 'me' },
    });
  });

  it.each([
    [null, [1, 2, 3, 4]],
    ['R4', [1]],
    ['R3', [2]],
    ['R2', [3]],
    ['R1', [4]],
    ['R5', []],
    ['R6', []],
    ['CUSTOM', []],
  ] as const)('limits the queue to active role %s', async (role, levels) => {
    roleFindFirst.mockResolvedValue({ id: 'office-role' });
    roleFindMany.mockResolvedValue([{ scopeType: ScopeType.SYSTEM }]);
    stepsFindMany.mockImplementation(
      ({ where }: { where: { approvalLevel?: number } }) =>
        Promise.resolve(
          where.approvalLevel === 3
            ? [
                step(
                  {
                    approvalLevel: 3,
                    forFaculty: { id: 'f1', unitCode: 'CNTT' },
                  },
                  {
                    id: 'faculty',
                    status: ChangeRequestStatus.PENDING_FACULTY_LEADERSHIP,
                  },
                ),
              ]
            : [
                step(),
                step(
                  { approvalLevel: 2 },
                  {
                    id: 'director',
                    status: ChangeRequestStatus.PENDING_DIRECTOR,
                  },
                ),
              ],
        ),
    );
    requestsFindMany.mockResolvedValue([
      {
        ...request({
          id: 'final',
          status: ChangeRequestStatus.PENDING_ACADEMIC_OFFICE,
        }),
        steps: [],
        targetCode: '',
        program: null,
        subjectGroup: null,
        course: null,
      },
    ]);

    const items = await reader.read({}, new AccessContext('me', [], role));
    expect(
      items.map((item) => item.approvalLevel).sort((a, b) => a - b),
    ).toEqual(levels);
    if (role === 'R4' || role === 'R3') {
      expect(stepsFindMany).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          where: expect.objectContaining({ approvalLevel: levels[0] }),
        }),
      );
    }
    if (role !== null && role !== 'R1')
      expect(requestsFindMany).not.toHaveBeenCalled();
    if (levels.length === 0) {
      expect(stepsFindMany).not.toHaveBeenCalled();
      expect(prisma.approvalDelegation.findMany).toHaveBeenCalledOnce();
    }
  });

  it.each([null, 'R4', 'R3', 'R5'])(
    'includes delegated director steps with active role %s',
    async (role) => {
      const delegator = { id: 'boss', fullName: 'Boss' };
      prisma.approvalDelegation.findMany.mockResolvedValue([
        { id: 'grant', delegatorId: 'boss', scopeLevel: 2, delegator },
      ]);
      stepsFindMany.mockResolvedValue([
        step(
          { approverId: 'boss', approvalLevel: 2 },
          { status: ChangeRequestStatus.PENDING_DIRECTOR },
        ),
      ]);
      const items = await reader.read({}, new AccessContext('me', [], role));
      expect(items).toEqual([
        expect.objectContaining({
          approvalLevel: 2,
          delegatedFor: [{ delegationId: 'grant', delegator }],
        }),
      ]);
    },
  );

  it("keeps the demo account's own requests, since it may approve them", async () => {
    userFindUnique.mockResolvedValue({ canSelfApprove: true });
    roleFindFirst.mockResolvedValue({ id: 'ra' });
    await reader.read({}, access);
    expect(
      stepsFindMany.mock.calls[0][0].where.changeRequest,
    ).not.toHaveProperty('createdById');
    expect(requestsFindMany.mock.calls[0][0].where).not.toHaveProperty(
      'createdById',
    );
  });

  it('drops a dead row of an earlier round and a row of another level', async () => {
    stepsFindMany.mockResolvedValue([
      step({ submissionRound: 1 }, { submissionRound: 2 }),
      step({ approvalLevel: 2 }),
    ]);
    await expect(reader.read({}, access)).resolves.toEqual([]);
  });

  it('folds two rows of one request into one item with both group codes', async () => {
    stepsFindMany.mockResolvedValue([
      step(),
      step({ forSubjectGroup: { groupCode: 'GB' } }),
    ]);
    const items = await reader.read({}, access);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      standsFor: 'GA, GB',
      approvalLevel: 1,
      daysWaiting: 3,
    });
  });

  it('lists a current faculty pool request with delegation evidence for an outside delegate', async () => {
    const delegator = { id: 'dean', fullName: 'Trần Văn A' };
    const level = APPROVAL_LEVEL.FACULTY_LEADERSHIP;
    const status = ChangeRequestStatus.PENDING_FACULTY_LEADERSHIP;
    prisma.approvalDelegation.findMany.mockResolvedValue([
      { id: 'grant', delegatorId: delegator.id, scopeLevel: level, delegator },
    ]);
    roleFindMany.mockImplementation(
      ({ where }: { where: { userId: string } }) =>
        Promise.resolve([
          {
            scopeType: ScopeType.UNIT,
            scopeUnitId: where.userId === delegator.id ? 'f1' : 'f2',
          },
        ]),
    );
    const poolStep = {
      approverId: null,
      approvalLevel: level,
      forSubjectGroup: null,
      forFaculty: { id: 'f1', unitCode: 'CNTT' },
    };
    stepsFindMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        step(poolStep, { status }),
        step(
          { ...poolStep, submissionRound: 0 },
          { status, id: 'prior-round' },
        ),
      ]);

    await expect(reader.read({}, access)).resolves.toEqual([
      expect.objectContaining({
        requestId: 'r1',
        status,
        standsFor: 'CNTT',
        approvalLevel: level,
        delegatedFor: [{ delegationId: 'grant', delegator }],
      }),
    ]);
    expect(stepsFindMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: expect.objectContaining({
          forFacultyId: { in: ['f2', 'f1'] },
          approvalLevel: level,
          changeRequest: expect.objectContaining({ status }),
        }),
      }),
    );
  });

  it('adds level-4 requests for an academic-office holder with affected program codes, longest waiting first', async () => {
    roleFindFirst.mockResolvedValue({ id: 'ra' });
    stepsFindMany.mockResolvedValue([
      step({}, { id: 'r1', requestCode: 'DX-1' }),
    ]);
    requestsFindMany.mockResolvedValue([
      {
        ...request({
          id: 'r2',
          requestCode: 'DX-2',
          status: ChangeRequestStatus.PENDING_ACADEMIC_OFFICE,
          levelEnteredAt: new Date(Date.now() - 9 * 86_400_000),
        }),
        targetCode: '1022863',
        program: null,
        subjectGroup: null,
        course: {
          courseCode: '1022863',
          ownerGroup: { groupCode: 'CNTT-CNPM' },
          curriculumItems: [],
        },
        steps: [
          {
            submissionRound: 1,
            approvalLevel: APPROVAL_LEVEL.DIRECTOR,
            createdAt: new Date('2026-08-30T00:00:00Z'),
            forProgram: { programCode: 'CNTT-KS-HTTT' },
            forSubjectGroup: null,
            forFaculty: null,
          },
          {
            submissionRound: 1,
            approvalLevel: APPROVAL_LEVEL.DIRECTOR,
            createdAt: new Date('2026-08-30T00:00:00Z'),
            forProgram: { programCode: 'CNTT-KS-CNPM' },
            forSubjectGroup: null,
            forFaculty: null,
          },
          {
            submissionRound: 1,
            approvalLevel: APPROVAL_LEVEL.ACADEMIC_OFFICE,
            createdAt: new Date('2026-09-01T00:00:00Z'),
            forProgram: null,
            forSubjectGroup: null,
            forFaculty: null,
          },
        ],
      },
    ]);
    const items = await reader.read({}, access);
    expect(items.map((item) => item.requestCode)).toEqual(['DX-2', 'DX-1']);
    expect(items[0]).toMatchObject({
      approvalLevel: 4,
      standsFor: 'CNTT-KS-CNPM, CNTT-KS-HTTT',
      submittedAt: '2026-09-01T00:00:00.000Z',
    });
  });

  it('resolves level-4 scope from target program, course curriculum items, subject group, or course code', async () => {
    roleFindFirst.mockResolvedValue({ id: 'ra' });
    const entered = new Date('2026-10-05T00:00:00Z');
    requestsFindMany.mockResolvedValue([
      {
        ...request({
          id: 'r-prog',
          requestCode: 'DX-A',
          requestType: ChangeRequestType.CURRICULUM,
          status: ChangeRequestStatus.PENDING_ACADEMIC_OFFICE,
          levelEnteredAt: entered,
        }),
        targetCode: 'CNTT-KS-DT',
        program: { programCode: 'CNTT-KS-DT' },
        subjectGroup: null,
        course: null,
        steps: [],
      },
      {
        ...request({
          id: 'r-course-linked',
          requestCode: 'DX-B',
          status: ChangeRequestStatus.PENDING_ACADEMIC_OFFICE,
          levelEnteredAt: entered,
        }),
        targetCode: '1020001',
        program: null,
        subjectGroup: null,
        course: {
          courseCode: '1020001',
          ownerGroup: null,
          curriculumItems: [
            { version: { program: { programCode: 'CNTT-CN-CNPM' } } },
          ],
        },
        steps: [],
      },
      {
        ...request({
          id: 'r-course-unlinked',
          requestCode: 'DX-C',
          status: ChangeRequestStatus.PENDING_ACADEMIC_OFFICE,
          levelEnteredAt: entered,
        }),
        targetCode: '1029999',
        program: null,
        subjectGroup: null,
        course: {
          courseCode: '1029999',
          ownerGroup: { groupCode: 'CNTT-KHMT' },
          curriculumItems: [],
        },
        steps: [],
      },
      {
        ...request({
          id: 'r-org',
          requestCode: 'DX-D',
          requestType: ChangeRequestType.ORGANIZATION,
          status: ChangeRequestStatus.PENDING_ACADEMIC_OFFICE,
          levelEnteredAt: entered,
        }),
        targetCode: 'CNTT-CNPM',
        program: null,
        subjectGroup: { groupCode: 'CNTT-CNPM' },
        course: null,
        steps: [],
      },
    ]);
    const items = await reader.read({}, access);
    expect(items.map((item) => [item.requestCode, item.standsFor])).toEqual([
      ['DX-A', 'CNTT-KS-DT'],
      ['DX-B', 'CNTT-CN-CNPM'],
      ['DX-C', '1029999'],
      ['DX-D', 'CNTT-CNPM'],
    ]);
  });

  it('gives a non-holder no level-3 query and passes the type filter to both queries', async () => {
    await reader.read({ requestType: ChangeRequestType.CURRICULUM }, access);
    expect(requestsFindMany).not.toHaveBeenCalled();
    expect(stepsFindMany.mock.calls[0][0].where.changeRequest).toMatchObject({
      requestType: ChangeRequestType.CURRICULUM,
    });
    roleFindFirst.mockResolvedValue({ id: 'ra' });
    await reader.read({ requestType: ChangeRequestType.CURRICULUM }, access);
    expect(requestsFindMany.mock.calls[0][0].where).toMatchObject({
      requestType: ChangeRequestType.CURRICULUM,
    });
  });

  it('falls back to levelEnteredAt and null scope when a final-level request has no steps or target metadata', async () => {
    const entered = new Date('2026-10-05T00:00:00Z');
    roleFindFirst.mockResolvedValue({ id: 'ra' });
    requestsFindMany.mockResolvedValue([
      {
        ...request({
          id: 'r-legacy',
          requestCode: 'DX-LEGACY',
          status: ChangeRequestStatus.PENDING_ACADEMIC_OFFICE,
          levelEnteredAt: entered,
        }),
        targetCode: '',
        program: null,
        subjectGroup: null,
        course: null,
        steps: [],
      },
    ]);
    const items = await reader.read({}, access);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      requestCode: 'DX-LEGACY',
      approvalLevel: 4,
      standsFor: null,
      submittedAt: entered.toISOString(),
    });
  });
});

import { describe, expect, it, vi } from 'vitest';
import {
  ChangeRequestStatus,
  ChangeRequestType,
  ChangeTargetType,
  ProgramVersionStatus,
} from '../../generated/prisma/client.js';
import { AccessContext } from '../../shared/authz/access-context.js';
import { ApprovalRecorder } from '../../shared/change-requests/approval-recorder.js';
import type { StaleChecker } from '../../shared/change-requests/stale-checker.js';
import type { PrismaService } from '../../shared/prisma/prisma.service.js';
import { ChangeRequestDetailReader } from './change-request-detail.reader.js';
import type { ConflictFinder } from './conflict-finder.js';

function setup(patch: object = {}) {
  const row = {
    id: 'r1',
    requestCode: 'DX-1',
    title: 'Change',
    reason: 'Update',
    requestType: ChangeRequestType.SYLLABUS_CONTENT,
    targetType: ChangeTargetType.COURSE,
    status: ChangeRequestStatus.EFFECTIVE,
    createdById: 'creator',
    createdBy: { id: 'creator', fullName: 'Creator' },
    courseId: 'c1',
    programId: null,
    subjectGroupId: null,
    course: { id: 'c1', courseCode: 'C01', courseName: 'Course' },
    submissionRound: 1,
    levelEnteredAt: null,
    createdAt: new Date('2026-10-01Z'),
    updatedAt: new Date('2026-10-02Z'),
    documents: [],
    steps: [],
    items: [],
    programCopy: null,
    syllabusCopy: null,
    decisionNumber: null,
    signedDate: new Date('2026-10-02Z'),
    pastSemesterAllowed: false,
    effectiveSemester: {
      id: 'sem1',
      semesterCode: '2026-1',
      academicYear: '2026-2027',
      termInYear: 1,
      startDate: new Date('2026-10-03Z'),
      startDateEstimated: false,
    },
    originatedVersions: [
      {
        id: 'v1',
        programId: 'p1',
        versionNumber: '1.0',
        status: ProgramVersionStatus.ACTIVE,
        program: { programCode: 'P01' },
      },
    ],
    ...patch,
  };
  const prisma = {
    changeItem: { count: vi.fn().mockResolvedValue(0) },
    changeRequest: { findFirst: vi.fn().mockResolvedValue(row) },
    approvalDelegation: { findMany: vi.fn().mockResolvedValue([]) },
    approvalStep: {
      findMany: vi.fn().mockResolvedValue([{ id: 's1', approverId: 'me' }]),
    },
  };
  const recorder = new ApprovalRecorder();
  const actionable = vi.spyOn(recorder, 'actionableRows');
  const reader = new ChangeRequestDetailReader(
    prisma as unknown as PrismaService,
    {} as StaleChecker,
    { find: vi.fn().mockResolvedValue([]) } as unknown as ConflictFinder,
    recorder,
  );
  return { reader, actionable };
}

describe('ChangeRequestDetailReader', () => {
  it.each([null, 'QD-01'])(
    'returns release metadata with decision number %s',
    async (decisionNumber) => {
      const { reader } = setup({ decisionNumber });
      const result = await reader.read('r1', new AccessContext('me', []));
      expect(result.release).toEqual({
        decisionNumber,
        signedDate: '2026-10-02',
        pastSemesterAllowed: false,
        effectiveSemester: {
          id: 'sem1',
          semesterCode: '2026-1',
          academicYear: '2026-2027',
          termInYear: 1,
          startDate: '2026-10-03',
          startDateEstimated: false,
        },
        versions: [
          {
            id: 'v1',
            programId: 'p1',
            programCode: 'P01',
            versionNumber: '1.0',
            status: 'ACTIVE',
          },
        ],
      });
    },
  );

  it('omits release metadata without a signed date', async () => {
    const { reader } = setup({ signedDate: null, decisionNumber: 'QD-01' });
    const result = await reader.read('r1', new AccessContext('me', []));
    expect(result.release).toBeNull();
  });

  it.each([null, 'R4', 'R3', 'R5'])(
    'derives decision permissions from active role %s',
    async (role) => {
      const { reader, actionable } = setup({
        status: ChangeRequestStatus.PENDING_COORDINATOR,
      });
      const result = await reader.read('r1', new AccessContext('me', [], role));
      const allowed = role === null || role === 'R4';
      expect(result.permissions).toMatchObject({
        canApprove: allowed,
        canReturn: allowed,
        canReject: allowed,
        canFinalApprove: false,
      });
      expect(actionable).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ id: 'r1' }),
        'me',
        expect.any(Date),
        role,
      );
    },
  );
});

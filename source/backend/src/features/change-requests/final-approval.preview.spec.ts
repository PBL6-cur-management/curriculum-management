import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ChangeRequestType,
  type ChangeRequest,
} from '../../generated/prisma/client.js';
import type { StaleChecker } from '../../shared/change-requests/stale-checker.js';
import type { ConsistencyChecker } from '../../shared/curriculum/consistency-checker.js';
import {
  CURRICULUM_WARNING,
  WARNING_SEVERITY,
} from '../../shared/curriculum/curriculum-warnings.js';
import type { PrismaService } from '../../shared/prisma/prisma.service.js';
import { FinalApprovalPreviewReader } from './final-approval.preview.js';

vi.mock(
  '../../shared/releases/version.publisher.js',
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    countDroppedLinks: vi.fn().mockResolvedValue(0),
  }),
);

describe('FinalApprovalPreviewReader', () => {
  let prisma: {
    semester: { findUnique: ReturnType<typeof vi.fn> };
    changeRequestCohort: { findMany: ReturnType<typeof vi.fn> };
    syllabus: { findUniqueOrThrow: ReturnType<typeof vi.fn> };
    programVersion: { findMany: ReturnType<typeof vi.fn> };
    cohortVersion: { findMany: ReturnType<typeof vi.fn> };
    approvalStep: { findMany: ReturnType<typeof vi.fn> };
    program: { findMany: ReturnType<typeof vi.fn> };
    changeItem: {
      count: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
    };
  };
  let stale: { isStale: ReturnType<typeof vi.fn> };
  let consistency: { check: ReturnType<typeof vi.fn> };
  let reader: FinalApprovalPreviewReader;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = {
      semester: { findUnique: vi.fn().mockResolvedValue(null) },
      changeRequestCohort: { findMany: vi.fn().mockResolvedValue([]) },
      syllabus: {
        findUniqueOrThrow: vi.fn().mockResolvedValue({
          id: 'scopy',
          courseId: 'c1',
          status: 'DRAFT',
          courseDescription: '<p>Desc</p>',
          objectives: '<p>Obj</p>',
          failingScore: null,
          clos: [{ id: 'clo1', cloCode: 'CLO1' }],
          assessmentComponents: [
            {
              id: 'comp1',
              componentCode: 'CK',
              componentName: 'Cuối kỳ',
              weight: '100',
              isConditional: false,
              conditionThreshold: null,
              failingScore: null,
              mappings: [{ cloId: 'clo1', cloWeight: '100' }],
            },
          ],
        }),
      },
      programVersion: { findMany: vi.fn().mockResolvedValue([]) },
      cohortVersion: { findMany: vi.fn().mockResolvedValue([]) },
      approvalStep: {
        findMany: vi.fn().mockResolvedValue([
          ...['pa', 'pb', 'pc', 'p-cntt', 'p-dtvt', 'p1', 'p2'].map(
            (forProgramId) => ({
              approvalLevel: 2,
              forProgramId,
              action: 'APPROVE',
              isSkipped: false,
            }),
          ),
          {
            approvalLevel: 3,
            forFacultyId: 'f',
            action: 'APPROVE',
            isSkipped: false,
          },
        ]),
      },
      program: {
        findMany: vi.fn(({ where }: { where: { id: { in: string[] } } }) =>
          Promise.resolve(where.id.in.map((id) => ({ id, facultyId: 'f' }))),
        ),
      },
      changeItem: {
        count: vi.fn().mockResolvedValue(0),
        findMany: vi.fn().mockResolvedValue([]),
      },
    };
    stale = { isStale: vi.fn().mockResolvedValue(false) };
    consistency = {
      check: vi.fn().mockResolvedValue({ issues: [] }),
    };
    reader = new FinalApprovalPreviewReader(
      prisma as unknown as PrismaService,
      stale as unknown as StaleChecker,
      consistency as unknown as ConsistencyChecker,
    );
  });

  it('sets canAllowPastSemester to false for GRADING_FORMULA and true for SYLLABUS_CONTENT (P0-02)', async () => {
    const gradingPreview = await reader.read({
      id: 'r1',
      requestCode: 'DX-2026-0002',
      requestType: ChangeRequestType.GRADING_FORMULA,
      targetType: 'COURSE',
      courseId: 'c1',
      effectiveSemesterId: null,
    } as ChangeRequest);
    expect(gradingPreview.canAllowPastSemester).toBe(false);

    const syllabusPreview = await reader.read({
      id: 'r2',
      requestCode: 'DX-2026-0003',
      requestType: ChangeRequestType.SYLLABUS_CONTENT,
      targetType: 'COURSE',
      courseId: 'c1',
      effectiveSemesterId: null,
    } as ChangeRequest);
    expect(syllabusPreview.canAllowPastSemester).toBe(true);
    prisma.changeItem.count.mockResolvedValue(1);
    await expect(
      reader.read({
        id: 'r3',
        requestType: 'SYLLABUS_CONTENT',
        targetType: 'COURSE',
        courseId: 'c1',
      } as ChangeRequest),
    ).resolves.toMatchObject({
      hasGradingChanges: true,
      canAllowPastSemester: false,
    });
  });

  it('includes affected programs and cohort assignment options on a course relation preview when programs use the course', async () => {
    const dtvt = {
      id: 'v-dtvt',
      programId: 'p-dtvt',
      versionNumber: '15.0',
      createdAt: new Date(),
      program: { programCode: 'DTVT-CTTT-KS' },
      _count: { curriculumItems: 1 },
      effectiveSemester: { startDate: new Date('2026-01-01T00:00:00.000Z') },
    };
    prisma.changeRequestCohort.findMany.mockResolvedValue([
      { cohort: { id: 'k26', cohortCode: 'K26', intakeYear: 2026 } },
    ]);
    prisma.programVersion.findMany.mockImplementation(
      (args: { where: { sourceRequestId?: null; programId?: string } }) =>
        args.where.sourceRequestId === null
          ? Promise.resolve([dtvt])
          : Promise.resolve([{ versionNumber: '15.0' }]),
    );
    const result = await reader.read({
      id: 'r1',
      requestCode: 'DX-2026-0001',
      requestType: ChangeRequestType.COURSE_RELATION,
      targetType: 'COURSE',
      courseId: 'c1',
      effectiveSemesterId: null,
    } as ChangeRequest);
    expect(result).toMatchObject({
      kind: 'AUTHORED',
      canAssignCohorts: true,
      affectedPrograms: [
        expect.objectContaining({
          programId: 'p-dtvt',
          baseVersionNumber: '15.0',
          nextVersionNumber: '15.1',
        }),
      ],
    });
    expect(result.targetCohorts).toHaveLength(1);
  });

  it('runs consistency checks for every target program on a syllabus change request preview', async () => {
    const cntt = {
      id: 'v-cntt',
      programId: 'p-cntt',
      versionNumber: '1.0',
      createdAt: new Date(),
      program: { programCode: 'CNTT' },
      _count: { curriculumItems: 1 },
      effectiveSemester: { startDate: new Date('2026-01-01T00:00:00.000Z') },
    };
    const dtvt = {
      id: 'v-dtvt',
      programId: 'p-dtvt',
      versionNumber: '2.0',
      createdAt: new Date(),
      program: { programCode: 'DTVT' },
      _count: { curriculumItems: 1 },
      effectiveSemester: { startDate: new Date('2026-01-01T00:00:00.000Z') },
    };
    prisma.programVersion.findMany.mockImplementation(
      (args: { where: { sourceRequestId?: null; programId?: string } }) => {
        if (args.where.sourceRequestId === null) {
          return Promise.resolve([cntt, dtvt]);
        }
        return Promise.resolve([
          { versionNumber: args.where.programId === 'p-cntt' ? '1.0' : '2.0' },
        ]);
      },
    );
    const dtvtIssue = {
      code: CURRICULUM_WARNING.MISSING_SYLLABUS,
      severity: WARNING_SEVERITY.ERROR,
      message: 'Học phần EE101 chưa có đề cương.',
      semester: 3,
      itemId: 'item-1',
      groupId: null,
    };
    consistency.check.mockImplementation((versionId: string) =>
      Promise.resolve({
        issues: versionId === 'v-dtvt' ? [dtvtIssue] : [],
      }),
    );

    const request = {
      id: 'r1',
      requestCode: 'DX-2026-0009',
      requestType: ChangeRequestType.SYLLABUS_CONTENT,
      targetType: 'COURSE',
      courseId: 'c1',
      programId: null,
      effectiveSemesterId: null,
    } as ChangeRequest;

    const preview = await reader.read(request);

    expect(consistency.check).toHaveBeenCalledWith('v-cntt');
    expect(consistency.check).toHaveBeenCalledWith('v-dtvt');
    expect(preview.kind).toBe('SYLLABUS');
    expect(preview.impactRevision).toMatch(/^[a-f0-9]{64}$/);
    expect(preview.affectedPrograms).toEqual([
      expect.objectContaining({
        programId: 'p-cntt',
        programCode: 'CNTT',
        nextVersionNumber: '1.1',
        consistencyIssues: [],
      }),
      expect.objectContaining({
        programId: 'p-dtvt',
        programCode: 'DTVT',
        nextVersionNumber: '2.1',
        consistencyIssues: [dtvtIssue],
      }),
    ]);
  });

  it('returns impactRevision and assignmentStarts.statusRevision for PROGRAM_VERSION preview (P0-4, P1-5)', async () => {
    const pv = {
      id: 'copy-1',
      programId: 'p1',
      baseVersionId: 'base-1',
      program: { programCode: 'CNTT' },
    };
    const prismaWithCopy = prisma as unknown as Record<
      string,
      Record<string, ReturnType<typeof vi.fn>>
    >;
    prismaWithCopy.programVersion.findUniqueOrThrow = vi
      .fn()
      .mockResolvedValue(pv);
    prismaWithCopy.programVersion.findFirst = vi
      .fn()
      .mockResolvedValue({ id: 'base-1', versionNumber: '1.0' });
    prismaWithCopy.programVersion.findMany.mockResolvedValue([
      { versionNumber: '1.0', effectiveSemester: { startDate: new Date('2026-08-10') } },
    ]);
    prismaWithCopy.curriculumItem = {
      findMany: vi.fn().mockResolvedValue([]),
    };
    prisma.cohortVersion.findMany.mockResolvedValue([
      {
        id: 'cv-1',
        fromSemesterId: 's1',
        cohortId: 'k26',
        programVersionId: 'base-1',
        statusRevision: 3,
        programVersion: { programId: 'p1' },
        fromSemester: { startDate: new Date('2026-08-10T00:00:00.000Z') },
      },
    ]);

    const preview = await reader.read({
      id: 'r-prog',
      requestCode: 'DX-2026-0010',
      requestType: ChangeRequestType.CURRICULUM,
      targetType: 'PROGRAM',
      programId: 'p1',
      courseId: null,
      effectiveSemesterId: null,
      submissionRound: 1,
    } as ChangeRequest);

    expect(preview.kind).toBe('PROGRAM_VERSION');
    expect(preview.impactRevision).toMatch(/^[a-f0-9]{64}$/);
    expect(preview.assignmentStarts).toEqual([
      expect.objectContaining({
        assignmentId: 'cv-1',
        statusRevision: 3,
      }),
    ]);
  });
});

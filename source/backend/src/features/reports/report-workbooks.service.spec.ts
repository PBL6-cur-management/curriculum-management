import { describe, expect, it, vi } from 'vitest';
import {
  Prisma,
  ScopeSource,
  ScopeType,
} from '../../generated/prisma/client.js';
import {
  AccessContext,
  type ActiveAssignment,
} from '../../shared/authz/access-context.js';
import type { PrismaService } from '../../shared/prisma/prisma.service.js';
import type {
  ReportSourceReader,
  ReportVersion,
} from './report-source.reader.js';
import { ReportWorkbooksService } from './report-workbooks.service.js';

const D = (value: number) => new Prisma.Decimal(value);

function version(
  id: string,
  programId: string,
  versionNumber: string,
): ReportVersion {
  return {
    id,
    programId,
    programCode: 'CNTT',
    programName: 'Công nghệ thông tin',
    versionNumber,
    status: 'ACTIVE',
    decisionNumber: null,
    publishedAt: null,
    majorCode: '7480201',
    majorName: 'Công nghệ thông tin',
    semesterCount: 8,
    totalCredits: D(120),
    compulsoryCredits: D(90),
    electiveCredits: D(30),
    items: [],
    electiveGroups: [],
    plos: [],
    cells: [],
    cloLinks: [],
  };
}

describe('ReportWorkbooksService', () => {
  const access = { userId: 'u1' } as AccessContext;
  const prisma = {} as PrismaService;

  it('accepts a pending pin for the pending version only', async () => {
    const pending = version('v', 'p', '1.0');
    pending.status = 'PENDING';
    pending.items = [
      {
        id: 'item',
        courseId: 'c',
        courseCode: 'HP',
        courseName: 'Học phần',
        credits: D(3),
        plannedSemester: 1,
        courseType: 'THEORY',
        syllabusId: 's',
        revision: null,
        isElective: false,
        blockSymbol: null,
        electiveGroupCode: null,
        trackId: null,
        trackCode: null,
        equivalenceGroupId: null,
        sortOrder: 1,
      },
    ];
    const findMany = vi.fn().mockResolvedValue([
      {
        id: 's',
        status: 'PENDING',
        revisionNumber: 2,
        courseDescription: null,
        objectives: null,
        teachingMethods: null,
        assessmentComponents: [
          {
            componentCode: 'CK',
            componentName: 'Cuối kỳ',
            weight: D(100),
            conditionThreshold: null,
            failingScore: null,
          },
        ],
      },
    ]);
    const service = new ReportWorkbooksService(
      {
        syllabus: { findMany },
        knowledgeBlock: { findMany: vi.fn().mockResolvedValue([]) },
      } as never,
      { read: vi.fn().mockResolvedValue(pending) } as never,
    );
    expect(
      (await service.accreditationFile(access, 'v')).body.length,
    ).toBeGreaterThan(0);
    expect(findMany.mock.calls[0][0].where.status.in).toContain('PENDING');
    pending.status = 'ACTIVE';
    await expect(service.accreditationFile(access, 'v')).rejects.toMatchObject({
      code: 'REPORT_GRADING_UNAVAILABLE',
    });
  });

  it('compares two different versions of the same program', async () => {
    const v1 = version('v1', 'prog-1', '1.0');
    const v2 = version('v2', 'prog-1', '2.0');
    const source = {
      read: vi.fn().mockResolvedValueOnce(v1).mockResolvedValueOnce(v2),
    } as unknown as ReportSourceReader;
    const service = new ReportWorkbooksService(prisma, source);

    const out = await service.comparison(access, 'v1', 'v2');
    expect(out.left.id).toBe('v1');
    expect(out.right.id).toBe('v2');
    expect(out.result.left.versionNumber).toBe('1.0');
    expect(out.result.right.versionNumber).toBe('2.0');
  });

  it('rejects comparing versions from different programs', async () => {
    const v1 = version('v1', 'prog-1', '1.0');
    const v2 = version('v2', 'prog-2', '1.0');
    const source = {
      read: vi.fn().mockResolvedValueOnce(v1).mockResolvedValueOnce(v2),
    } as unknown as ReportSourceReader;
    const service = new ReportWorkbooksService(prisma, source);

    await expect(service.comparison(access, 'v1', 'v2')).rejects.toMatchObject({
      code: 'REPORT_DIFFERENT_PROGRAM',
    });
  });

  it('rejects comparing the same version with itself', async () => {
    const v1 = version('v1', 'prog-1', '1.0');
    const source = {
      read: vi.fn().mockResolvedValueOnce(v1).mockResolvedValueOnce(v1),
    } as unknown as ReportSourceReader;
    const service = new ReportWorkbooksService(prisma, source);

    await expect(service.comparison(access, 'v1', 'v1')).rejects.toMatchObject({
      code: 'REPORT_SAME_VERSION',
    });
  });
});

describe('ReportWorkbooksService.coursesSummaryFile', () => {
  function access(role: string | null, scoped = true): AccessContext {
    const assignment: ActiveAssignment = {
      assignmentId: null,
      roleId: 'role',
      roleCode: role ?? 'R1',
      roleName: 'Role',
      scopeSource: ScopeSource.NONE,
      scopeType: ScopeType.ASSIGNMENT,
      scopeUnit: null,
      permissions: new Map(),
      scope: {
        all: false,
        orgUnitIds: new Set(scoped ? ['f1'] : []),
        programIds: new Set(scoped ? ['p1'] : []),
        subjectGroupIds: new Set(scoped ? ['g1'] : []),
        studentIds: new Set(),
      },
    };
    return new AccessContext('me', [assignment], role);
  }

  it.each([
    [null, {}],
    ['R1', {}],
    ['R2', { ownerFacultyId: { in: ['f1'] } }],
    [
      'R3',
      {
        curriculumItems: {
          some: {
            version: { sourceRequestId: null, programId: { in: ['p1'] } },
          },
        },
      },
    ],
    ['R4', { ownerGroupId: { in: ['g1'] } }],
    ['R5', { lecturers: { some: { lecturerId: 'me' } } }],
  ] as const)(
    'applies the course scope for active role %s',
    async (role, scopeWhere) => {
      const prisma = { course: { findMany: vi.fn().mockResolvedValue([]) } };
      const service = new ReportWorkbooksService(
        prisma as unknown as PrismaService,
        {} as ReportSourceReader,
      );
      const file = await service.coursesSummaryFile(access(role));
      expect(prisma.course.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { AND: [scopeWhere, { status: { not: 'CANCELLED' } }] },
        }),
      );
      expect(
        prisma.course.findMany.mock.calls[0][0].select.curriculumItems.where
          .version.OR,
      ).toContainEqual({
        status: 'HISTORICAL',
        cohortVersions: { some: { disabledAt: null } },
      });
      expect(file.body.length).toBeGreaterThan(0);
      expect(file.fileName).toBe('thong-ke-hoc-phan-ctdt-giang-vien.xlsx');
    },
  );

  it('intersects a requested faculty with the active faculty scope', async () => {
    const prisma = { course: { findMany: vi.fn().mockResolvedValue([]) } };
    const service = new ReportWorkbooksService(
      prisma as unknown as PrismaService,
      {} as ReportSourceReader,
    );
    await service.coursesSummaryFile(access('R2'), 'outside-faculty');
    expect(prisma.course.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            { ownerFacultyId: { in: ['f1'] } },
            { status: { not: 'CANCELLED' } },
            { ownerFacultyId: 'outside-faculty' },
          ],
        },
      }),
    );
  });

  it.each(['R3', 'R4'])(
    'exports no courses for an unassigned %s',
    async (role) => {
      const prisma = { course: { findMany: vi.fn().mockResolvedValue([]) } };
      const service = new ReportWorkbooksService(
        prisma as unknown as PrismaService,
        {} as ReportSourceReader,
      );
      await service.coursesSummaryFile(access(role, false), 'f1');
      expect(prisma.course.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            AND: [
              { id: { in: [] } },
              { status: { not: 'CANCELLED' } },
              { ownerFacultyId: 'f1' },
            ],
          },
        }),
      );
    },
  );
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CourseRelationType,
  CourseStatus,
  Prisma,
  ScopeSource,
  ScopeType,
  SyllabusStatus,
  type PermissionMode,
} from '../../generated/prisma/client.js';
import {
  AccessContext,
  type ActiveAssignment,
} from '../../shared/authz/access-context.js';
import {
  PERMISSIONS,
  type PermissionCode,
} from '../../shared/authz/permission-codes.js';
import type { CourseUsageReader } from '../../shared/courses/course-usage.reader.js';
import type { PrismaService } from '../../shared/prisma/prisma.service.js';
import { SyllabiService } from './syllabi.service.js';

interface Cell {
  code: PermissionCode;
  mode: PermissionMode;
  all?: boolean;
}

function access(
  cells: Cell[],
  scope: { orgUnitIds?: string[]; subjectGroupIds?: string[] } = {},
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
      orgUnitIds: new Set(scope.orgUnitIds),
      subjectGroupIds: new Set(scope.subjectGroupIds),
      programIds: new Set(),
      studentIds: new Set(),
    },
    permissions: new Map(
      cells.map((cell) => [
        cell.code,
        { mode: cell.mode, scope: cell.all ? 'ALL' : 'SCOPED' },
      ]),
    ),
  };
  return new AccessContext('user', [assignment]);
}

const VIEW_SYLLABUS: Cell = {
  code: PERMISSIONS.SYLLABUS_VIEW,
  mode: 'DIRECT',
  all: true,
};
const VIEW_PROGRAMS: Cell = {
  code: PERMISSIONS.PROGRAM_VIEW,
  mode: 'DIRECT',
  all: true,
};
const R1 = access([
  VIEW_SYLLABUS,
  VIEW_PROGRAMS,
  { code: PERMISSIONS.COURSE_EDIT, mode: 'DIRECT', all: true },
  { code: PERMISSIONS.SYLLABUS_EDIT, mode: 'DIRECT', all: true },
]);
const R3 = access(
  [
    VIEW_SYLLABUS,
    VIEW_PROGRAMS,
    { code: PERMISSIONS.SYLLABUS_EDIT, mode: 'VIA_REQUEST' },
  ],
  { orgUnitIds: ['home'] },
);
const R5 = access(
  [
    VIEW_SYLLABUS,
    VIEW_PROGRAMS,
    { code: PERMISSIONS.SYLLABUS_EDIT, mode: 'VIA_REQUEST' },
  ],
  { subjectGroupIds: ['G1'] },
);
const GRADER = access(
  [
    VIEW_SYLLABUS,
    VIEW_PROGRAMS,
    { code: PERMISSIONS.GRADING_FORMULA_EDIT, mode: 'DIRECT' },
  ],
  { orgUnitIds: ['home'] },
);
const R6 = access([
  VIEW_SYLLABUS,
  { code: PERMISSIONS.PROGRAM_VIEW, mode: 'DIRECT' },
]);

function courseRow(patch: Record<string, unknown> = {}) {
  return {
    id: 'c1',
    courseCode: 'IT001',
    courseName: 'Nhập môn',
    englishName: null,
    credits: new Prisma.Decimal('3'),
    status: CourseStatus.ACTIVE,
    ownerFacultyId: 'home',
    ownerGroupId: 'G1',
    ownerFaculty: { unitCode: 'KHOA_CNTT' },
    ...patch,
  };
}

function revisionRow(status: SyllabusStatus, patch = {}) {
  return {
    id: `s-${status}`,
    courseId: 'c1',
    revisionNumber: 1,
    status,
    courseDescription: null,
    englishDescription: null,
    objectives: null,
    teachingMethods: null,
    assessmentMethods: null,
    references: null,
    publishedAt: status === SyllabusStatus.DRAFT ? null : new Date(),
    updatedAt: new Date(),
    weeklyContents: [],
    attachments: [],
    clos: [],
    failingScore: null,
    assessmentComponents: [],
    ...patch,
  };
}

function accessRow(status: SyllabusStatus, course = courseRow()) {
  return { id: 's1', status, courseId: 'c1', course };
}

describe('SyllabiService', () => {
  let prisma: {
    programVersion: { findFirst: ReturnType<typeof vi.fn> };
    course: { findUnique: ReturnType<typeof vi.fn> };
    syllabus: {
      findUniqueOrThrow: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    $queryRaw: ReturnType<typeof vi.fn>;
    $transaction: ReturnType<typeof vi.fn>;
  };
  let service: SyllabiService;

  beforeEach(() => {
    prisma = {
      programVersion: { findFirst: vi.fn() },
      course: { findUnique: vi.fn().mockResolvedValue(courseRow()) },
      syllabus: {
        findUniqueOrThrow: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn().mockResolvedValue(null),
        findUnique: vi.fn(),
        count: vi.fn().mockResolvedValue(0),
        create: vi.fn().mockResolvedValue({}),
        update: vi.fn(),
      },
      $queryRaw: vi.fn().mockResolvedValue([]),
      $transaction: vi.fn((work: (tx: unknown) => Promise<unknown>) =>
        work(prisma),
      ),
    };
    const usage = { programsUsing: vi.fn().mockResolvedValue([]) };
    const config = { get: vi.fn().mockReturnValue(20) };
    service = new SyllabiService(
      prisma as unknown as PrismaService,
      usage as unknown as CourseUsageReader,
      config as never,
    );
  });

  describe('forCourse', () => {
    it('separates upcoming revisions from the current revision and orders by effective date', async () => {
      prisma.syllabus.findMany.mockResolvedValue([
        revisionRow('PENDING'),
        revisionRow('PUBLISHED'),
      ]);
      const result = await service.forCourse('c1', R1);
      expect(result.published?.status).toBe('PUBLISHED');
      expect(result.pendingRevisions.map((row) => row.status)).toEqual([
        'PENDING',
      ]);
      expect(prisma.syllabus.findMany.mock.calls[0][0]).toMatchObject({
        where: {
          sourceRequestId: null,
          status: { in: expect.arrayContaining(['PENDING']) },
        },
        orderBy: [
          { effectiveSemester: { startDate: 'asc' } },
          { revisionNumber: 'desc' },
        ],
      });
    });

    it('hides a private working copy even from an unscoped program viewer', async () => {
      prisma.syllabus.findFirst.mockResolvedValue(
        revisionRow('DRAFT', {
          sourceRequestId: 'cr',
          sourceRequest: { id: 'cr', createdById: 'other' },
        }),
      );
      await expect(service.forCourse('c1', R3, 'cr')).rejects.toMatchObject({
        code: 'SYLLABUS_NOT_FOUND',
      });
    });

    it('requires a teaching assignment for the exact course even in the same group', async () => {
      const lecturer = new AccessContext('user', R5.assignments, 'R5');
      prisma.course.findUnique.mockResolvedValue(courseRow({ lecturers: [] }));
      expect((await service.forCourse('c1', lecturer)).canCreate).toBe(false);
      await expect(service.create('c1', lecturer)).rejects.toMatchObject({
        code: 'OUT_OF_SCOPE',
      });
      prisma.syllabus.findUnique.mockResolvedValue({
        ...accessRow('DRAFT'),
        sourceRequest: { id: 'cr', createdById: 'user', status: 'DRAFT' },
      });
      await expect(service.update('s1', {}, lecturer)).rejects.toMatchObject({
        code: 'OUT_OF_SCOPE',
      });
      prisma.course.findUnique.mockResolvedValue(
        courseRow({
          lecturers: [
            {
              lecturerId: 'user',
              lecturer: { fullName: 'User' },
              isPrimary: false,
            },
          ],
        }),
      );
      expect((await service.forCourse('c1', lecturer)).canCreate).toBe(true);
    });

    it('lets a director edit only a course in their program', async () => {
      const director = new AccessContext(
        'user',
        [
          {
            ...R3.assignments[0],
            roleCode: 'R3',
            scope: {
              all: false,
              orgUnitIds: new Set(),
              subjectGroupIds: new Set(),
              studentIds: new Set(),
              programIds: new Set(['p1']),
            },
          },
        ],
        'R3',
      );
      prisma.course.findUnique.mockResolvedValue(
        courseRow({ curriculumItems: [{ version: { programId: 'p1' } }] }),
      );
      expect((await service.forCourse('c1', director)).canCreate).toBe(true);
      prisma.course.findUnique.mockResolvedValue(
        courseRow({ curriculumItems: [{ version: { programId: 'p2' } }] }),
      );
      expect((await service.forCourse('c1', director)).canCreate).toBe(false);
    });

    const versionItem = {
      id: 'old-item',
      courseId: 'c1',
      courseNameSnapshot: 'Tên đã ban hành',
      creditsSnapshot: new Prisma.Decimal('2.5'),
      course: { courseCode: 'IT001', courseName: 'Nhập môn' },
      syllabusId: 's-HISTORICAL',
      plannedSemester: 3,
      isElective: true,
      requisites: [],
    };
    const versionRow = {
      id: 'old',
      status: 'HISTORICAL',
      programName: 'Công nghệ thông tin',
      versionNumber: '1.0',
      program: { id: 'p1', facultyId: 'home', programCode: 'CNTT' },
    };

    it('uses the historical curriculum rows for sections 7 and 12 of a pinned syllabus', async () => {
      const pinned = revisionRow(SyllabusStatus.HISTORICAL);
      prisma.syllabus.findMany.mockResolvedValue([pinned]);
      prisma.syllabus.findUniqueOrThrow.mockResolvedValue(pinned);
      const neighbour = { courseCode: 'IT002', courseName: 'Tên mới' };
      const edge = {
        relationType: CourseRelationType.PREREQUISITE,
        sourceCourseId: 'c2',
        sourceCourse: neighbour,
      };
      prisma.course.findUnique.mockResolvedValue(
        courseRow({
          relationsAsTarget: [
            {
              relationType: CourseRelationType.PRIOR,
              sourceCourse: {
                courseCode: 'IT999',
                courseName: 'Thêm sau khi ban hành',
              },
            },
          ],
        }),
      );
      prisma.programVersion.findFirst.mockResolvedValue({
        ...versionRow,
        curriculumItems: [
          { ...versionItem, requisites: [edge] },
          {
            ...versionItem,
            id: 'other-item',
            courseId: 'c2',
            course: neighbour,
            courseNameSnapshot: 'Tên cũ',
            syllabusId: null,
            requisites: [
              {
                sourceCourseId: 'c1',
                sourceCourse: versionItem.course,
                relationType: CourseRelationType.COREQUISITE,
              },
            ],
          },
        ],
      });

      const result = await service.forCourse('c1', R1, undefined, 'old');
      expect(result.published?.id).toBe(pinned.id);
      expect(result.course).toMatchObject({
        courseName: 'Tên đã ban hành',
        credits: '2.5',
        prerequisites: ['IT002 — Tên cũ'],
        corequisites: ['IT002 — Tên cũ'],
        priorCourses: [],
      });
      expect(result.programsUsing).toEqual([
        {
          curriculumItemId: 'old-item',
          versionId: 'old',
          programId: 'p1',
          programCode: 'CNTT',
          programName: 'Công nghệ thông tin',
          versionLabel: '1.0',
          plannedSemester: 3,
          isElective: true,
        },
      ]);
    });

    it.each(['HISTORICAL', 'ACTIVE', 'PENDING'])(
      'never substitutes a live revision when a %s program has no pin',
      async (status) => {
        prisma.programVersion.findFirst.mockResolvedValue({
          ...versionRow,
          status,
          curriculumItems: [{ ...versionItem, syllabusId: null }],
        });
        const result = await service.forCourse('c1', R1, undefined, 'old');
        expect(result).toMatchObject({
          published: null,
          draft: null,
          canAttachToPublished: false,
        });
        expect(prisma.syllabus.findMany).not.toHaveBeenCalled();
        expect(prisma.syllabus.findUniqueOrThrow).not.toHaveBeenCalled();
      },
    );

    it.each([null, 's-PUBLISHED'])(
      'does not choose a track by database order when the other pin is %s',
      async (syllabusId) => {
        prisma.syllabus.findMany.mockResolvedValue([
          revisionRow(SyllabusStatus.HISTORICAL),
          revisionRow(SyllabusStatus.PUBLISHED),
        ]);
        const other = { ...versionItem, id: 'item-track-2', syllabusId };
        for (const curriculumItems of [
          [versionItem, other],
          [other, versionItem],
        ]) {
          prisma.programVersion.findFirst.mockResolvedValue({
            ...versionRow,
            curriculumItems,
          });
          const result = await service.forCourse('c1', R1, undefined, 'old');
          expect(result).toMatchObject({
            published: null,
            draft: null,
            canAttachToPublished: false,
          });
          expect(result.programsUsing).toHaveLength(2);
        }
        expect(prisma.syllabus.findUniqueOrThrow).not.toHaveBeenCalled();
      },
    );

    it('shows the same pinned syllabus across tracks only once', async () => {
      const pinned = revisionRow(SyllabusStatus.HISTORICAL);
      prisma.syllabus.findMany.mockResolvedValue([pinned]);
      prisma.syllabus.findUniqueOrThrow.mockResolvedValue(pinned);
      prisma.programVersion.findFirst.mockResolvedValue({
        ...versionRow,
        curriculumItems: [versionItem, { ...versionItem, id: 'item-track-2' }],
      });
      const result = await service.forCourse('c1', R1, undefined, 'old');
      expect(result.published?.id).toBe(pinned.id);
      expect(result.programsUsing).toHaveLength(2);
      expect(prisma.syllabus.findUniqueOrThrow).toHaveBeenCalledOnce();
    });

    it('keeps unpinned program draft previews read-only and hidden from students', async () => {
      const draft = revisionRow(SyllabusStatus.DRAFT);
      prisma.syllabus.findMany.mockResolvedValue([draft]);
      prisma.syllabus.findUniqueOrThrow.mockResolvedValue(draft);
      prisma.programVersion.findFirst.mockResolvedValue({
        ...versionRow,
        status: 'DRAFT',
        curriculumItems: [
          {
            ...versionItem,
            syllabusId: null,
            courseNameSnapshot: null,
            creditsSnapshot: null,
          },
        ],
      });
      await expect(
        service.forCourse('c1', R6, undefined, 'old'),
      ).rejects.toMatchObject({ code: 'SYLLABUS_NOT_FOUND' });
      expect(prisma.syllabus.findMany).not.toHaveBeenCalled();
      const result = await service.forCourse('c1', R1, undefined, 'old');
      expect(result).toMatchObject({
        published: { id: draft.id, status: 'DRAFT' },
        course: { courseName: 'Nhập môn', credits: '3' },
        canAttachToPublished: false,
        editPath: null,
      });
    });

    it('offers creation to a request holder in scope when there is no revision (KB-036)', async () => {
      const result = await service.forCourse('c1', R3);

      expect(result).toMatchObject({
        published: null,
        draft: null,
        canCreate: true,
        editPath: 'DIRECT',
      });
      expect(result.attachmentRules.maxBytes).toBe(20 * 1024 * 1024);
      expect(result.course).toMatchObject({
        prerequisites: [],
        priorCourses: [],
        corequisites: [],
      });
    });

    it('returns formatted course relations grouped by type and queries them in course code order', async () => {
      prisma.course.findUnique.mockResolvedValue(
        courseRow({
          relationsAsTarget: [
            {
              relationType: CourseRelationType.PREREQUISITE,
              sourceCourse: { courseCode: 'IT001', courseName: 'Nhập môn' },
            },
            {
              relationType: CourseRelationType.PRIOR,
              sourceCourse: { courseCode: 'IT002', courseName: 'Lập trình' },
            },
            {
              relationType: CourseRelationType.PREREQUISITE,
              sourceCourse: {
                courseCode: 'IT003',
                courseName: 'Cấu trúc dữ liệu',
              },
            },
            {
              relationType: CourseRelationType.COREQUISITE,
              sourceCourse: { courseCode: 'IT004', courseName: 'Thực hành' },
            },
          ],
        }),
      );

      const result = await service.forCourse('c1', R3);

      expect(result.course).toMatchObject({
        prerequisites: ['IT001 — Nhập môn', 'IT003 — Cấu trúc dữ liệu'],
        priorCourses: ['IT002 — Lập trình'],
        corequisites: ['IT004 — Thực hành'],
      });
      expect(
        prisma.course.findUnique.mock.calls[0][0].select.relationsAsTarget,
      ).toMatchObject({
        where: {
          relationType: {
            in: [
              CourseRelationType.PREREQUISITE,
              CourseRelationType.PRIOR,
              CourseRelationType.COREQUISITE,
            ],
          },
          sourceCourse: { status: { not: CourseStatus.CANCELLED } },
        },
        select: {
          sourceCourse: { select: { courseCode: true, courseName: true } },
        },
        orderBy: { sourceCourse: { courseCode: 'asc' } },
      });
    });

    it('lists A as a prerequisite of B without listing B as a prerequisite of A', async () => {
      const a = { courseCode: 'A', courseName: 'Course A' };
      const b = { courseCode: 'B', courseName: 'Course B' };
      prisma.course.findUnique
        .mockResolvedValueOnce(
          courseRow({
            id: 'b',
            ...b,
            relationsAsTarget: [
              {
                relationType: CourseRelationType.PREREQUISITE,
                sourceCourse: a,
              },
            ],
            relationsAsSource: [],
          }),
        )
        .mockResolvedValueOnce(
          courseRow({
            id: 'a',
            ...a,
            relationsAsTarget: [],
            relationsAsSource: [
              {
                relationType: CourseRelationType.PREREQUISITE,
                targetCourse: b,
              },
            ],
          }),
        );

      expect((await service.forCourse('b', R3)).course.prerequisites).toEqual([
        'A — Course A',
      ]);
      expect((await service.forCourse('a', R3)).course.prerequisites).toEqual(
        [],
      );
    });

    it('includes corequisites from either direction once, sorted by course code', async () => {
      const a = { courseCode: 'A', courseName: 'Lab A' };
      const b = { courseCode: 'B', courseName: 'Lab B' };
      prisma.course.findUnique.mockResolvedValue(
        courseRow({
          relationsAsTarget: [
            { relationType: CourseRelationType.COREQUISITE, sourceCourse: b },
          ],
          relationsAsSource: [a, b].map((targetCourse) => ({
            relationType: CourseRelationType.COREQUISITE,
            targetCourse,
          })),
        }),
      );

      expect((await service.forCourse('c1', R3)).course.corequisites).toEqual([
        'A — Lab A',
        'B — Lab B',
      ]);
      expect(
        prisma.course.findUnique.mock.calls[0][0].select.relationsAsSource,
      ).toMatchObject({
        where: {
          relationType: CourseRelationType.COREQUISITE,
          targetCourse: { status: { not: CourseStatus.CANCELLED } },
        },
        select: {
          targetCourse: { select: { courseCode: true, courseName: true } },
        },
      });
    });

    it('offers nothing to a student', async () => {
      const result = await service.forCourse('c1', R6);

      expect(result).toMatchObject({
        canCreate: false,
        editPath: null,
        draft: null,
      });
    });

    it('hides the Draft from a student and shows it to staff', async () => {
      prisma.syllabus.findMany.mockResolvedValue([
        revisionRow(SyllabusStatus.DRAFT),
      ]);

      expect((await service.forCourse('c1', R6)).draft).toBeNull();
      expect((await service.forCourse('c1', R3)).draft?.revisionNumber).toBe(1);
    });

    it('routes a foreign-faculty course through a request for a scoped holder of the same group', async () => {
      prisma.course.findUnique.mockResolvedValue(
        courseRow({ ownerFaculty: { unitCode: 'KHOA_TOAN' } }),
      );

      const result = await service.forCourse('c1', R5);

      expect(result).toMatchObject({
        editPath: 'VIA_REQUEST',
        canCreate: false,
      });
    });

    it('hides a cancelled course from callers without course.edit', async () => {
      prisma.course.findUnique.mockResolvedValue(
        courseRow({ status: CourseStatus.CANCELLED }),
      );

      await expect(service.forCourse('c1', R5)).rejects.toMatchObject({
        code: 'COURSE_NOT_FOUND',
      });
    });

    it('does not offer creation once a revision has been published', async () => {
      prisma.syllabus.findMany.mockResolvedValue([
        revisionRow(SyllabusStatus.PUBLISHED),
      ]);
      prisma.syllabus.findFirst.mockResolvedValue({ id: 's' });

      const result = await service.forCourse('c1', R1);

      expect(result).toMatchObject({
        canCreate: false,
        editPath: 'VIA_REQUEST',
      });
      expect(result.published?.status).toBe(SyllabusStatus.PUBLISHED);
    });
  });

  describe('revision', () => {
    it('keeps working copies out of the history route while allowing staff to read ordinary drafts', async () => {
      const draft = revisionRow(SyllabusStatus.DRAFT);
      prisma.syllabus.findFirst.mockResolvedValue(draft);
      expect((await service.revision('c1', draft.id, R1)).id).toBe(draft.id);
      expect(prisma.syllabus.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: draft.id, courseId: 'c1', sourceRequestId: null },
        }),
      );
      await expect(service.revision('c1', draft.id, R6)).rejects.toMatchObject({
        code: 'SYLLABUS_NOT_FOUND',
      });
    });
  });

  describe('grading capabilities', () => {
    it('opens the formula to a grading-only holder without opening the text', async () => {
      prisma.syllabus.findMany.mockResolvedValue([
        revisionRow(SyllabusStatus.DRAFT),
      ]);

      const grader = await service.forCourse('c1', GRADER);
      const author = await service.forCourse('c1', R3);

      expect(grader).toMatchObject({
        gradingEditPath: 'DIRECT',
        canEditGradingFormula: true,
        editPath: null,
      });
      expect(author).toMatchObject({
        gradingEditPath: null,
        canEditGradingFormula: false,
      });
    });

    it('routes a released syllabus through a request and shows an empty aggregate when no formula exists', async () => {
      prisma.syllabus.findMany.mockResolvedValue([
        revisionRow(SyllabusStatus.PUBLISHED),
      ]);
      prisma.syllabus.findFirst.mockResolvedValue({ id: 's' });

      const result = await service.forCourse('c1', GRADER);

      expect(result).toMatchObject({
        gradingEditPath: 'VIA_REQUEST',
        canEditGradingFormula: false,
      });
      expect(result.published?.gradingFormula).toEqual({
        failingScore: null,
        totalWeight: '0',
        components: [],
        warnings: [],
      });
    });

    it('names an uncovered CLO of the revision itself', async () => {
      prisma.syllabus.findMany.mockResolvedValue([
        revisionRow(SyllabusStatus.DRAFT, {
          clos: [
            {
              id: 'k1',
              cloCode: 'CLO1',
              description: 'd',
              englishDescription: null,
              cognitiveLevel: null,
              sortOrder: 1,
              ploLinks: [],
              _count: { assessmentLinks: 0 },
            },
          ],
        }),
      ]);

      const result = await service.forCourse('c1', GRADER);

      expect(result.draft?.gradingFormula.warnings).toMatchObject([
        { code: 'ASSESSMENT_CLO_UNCOVERED', cloId: 'k1', cloCode: 'CLO1' },
      ]);
    });
  });

  describe('create', () => {
    it('refuses a second creation', async () => {
      prisma.syllabus.count.mockResolvedValue(1);

      await expect(service.create('c1', R3)).rejects.toMatchObject({
        code: 'SYLLABUS_ALREADY_EXISTS',
      });
      expect(prisma.syllabus.create).not.toHaveBeenCalled();
    });

    it('maps a lost race on the unique index to the same conflict', async () => {
      prisma.syllabus.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('dup', {
          code: 'P2002',
          clientVersion: 'test',
        }),
      );

      await expect(service.create('c1', R3)).rejects.toMatchObject({
        code: 'SYLLABUS_ALREADY_EXISTS',
      });
    });

    it('refuses a cancelled course even for R1', async () => {
      prisma.course.findUnique.mockResolvedValue(
        courseRow({ status: CourseStatus.CANCELLED }),
      );

      await expect(service.create('c1', R1)).rejects.toMatchObject({
        code: 'COURSE_CANCELLED',
      });
    });

    it('refuses a caller outside the course group and faculty', async () => {
      prisma.course.findUnique.mockResolvedValue(
        courseRow({ ownerFacultyId: 'other', ownerGroupId: 'G2' }),
      );

      await expect(service.create('c1', R5)).rejects.toMatchObject({
        code: 'OUT_OF_SCOPE',
      });
    });

    it('starts revision 1 as a Draft with the standard academic ethics', async () => {
      await service.create('c1', R3);

      expect(prisma.syllabus.create).toHaveBeenCalledWith({
        data: {
          courseId: 'c1',
          revisionNumber: 1,
          status: SyllabusStatus.DRAFT,
          academicEthics:
            '<p>1. Các bài tập, dự án, báo cáo phải do chính sinh viên thực hiện; nghiêm cấm mọi hình thức sao chép, đạo văn hoặc nhờ người khác làm hộ.</p>' +
            '<p>2. Khi sử dụng tài liệu tham khảo hoặc công cụ hỗ trợ (bao gồm công cụ AI tạo sinh), sinh viên phải trích dẫn rõ nguồn và tuân thủ quy định của giảng viên.</p>' +
            '<p>3. Mọi hành vi gian lận trong kiểm tra, thi cử và đánh giá học phần sẽ bị xử lý theo Quy chế đào tạo hiện hành của Trường Đại học Bách khoa – Đại học Đà Nẵng.</p>',
        },
      });
    });
  });

  describe('update', () => {
    beforeEach(() => {
      prisma.syllabus.findUnique.mockResolvedValue(
        accessRow(SyllabusStatus.DRAFT),
      );
      prisma.syllabus.update.mockResolvedValue(
        revisionRow(SyllabusStatus.DRAFT),
      );
    });

    it('writes only the sections that were sent, sanitized', async () => {
      await service.update(
        's1',
        { objectives: '<p>Mục tiêu<script>x()</script></p>' },
        R3,
      );

      expect(prisma.syllabus.update.mock.calls[0][0].data).toEqual({
        objectives: '<p>Mục tiêu</p>',
      });
    });

    it('stores an emptied section as null', async () => {
      await service.update(
        's1',
        { englishDescription: '<p></p>', references: null },
        R3,
      );

      expect(prisma.syllabus.update.mock.calls[0][0].data).toEqual({
        englishDescription: null,
        references: null,
      });
    });

    it('is out of scope for a group member of another group', async () => {
      prisma.syllabus.findUnique.mockResolvedValue(
        accessRow(
          SyllabusStatus.DRAFT,
          courseRow({ ownerFacultyId: 'other', ownerGroupId: 'G2' }),
        ),
      );

      await expect(
        service.update('s1', { objectives: 'x' }, R5),
      ).rejects.toMatchObject({ code: 'OUT_OF_SCOPE' });
    });

    it('asks for a change request on a published revision before it mentions the Draft rule', async () => {
      prisma.syllabus.findUnique.mockResolvedValue(
        accessRow(SyllabusStatus.PUBLISHED),
      );
      prisma.syllabus.findFirst.mockResolvedValue({ id: 's1' });

      await expect(
        service.update('s1', { objectives: 'x' }, R1),
      ).rejects.toMatchObject({ code: 'CHANGE_REQUEST_REQUIRED' });
    });

    it('does not reveal a Draft to a student', async () => {
      await expect(
        service.update('s1', { objectives: 'x' }, R6),
      ).rejects.toMatchObject({ code: 'SYLLABUS_NOT_FOUND' });
    });

    it('refuses a revision that is not a Draft when nothing earlier blocks the write', async () => {
      prisma.syllabus.findUnique.mockResolvedValue(
        accessRow(SyllabusStatus.HISTORICAL),
      );
      // No released row is found, so only the Draft rule remains to refuse the write.
      prisma.syllabus.findFirst.mockResolvedValue(null);

      await expect(
        service.update('s1', { objectives: 'x' }, R1),
      ).rejects.toMatchObject({ code: 'SYLLABUS_NOT_DRAFT' });
    });

    it('locks the Syllabus row FOR UPDATE inside a transaction before checking DRAFT and writing (P0-12)', async () => {
      const order: string[] = [];
      prisma.$queryRaw.mockImplementation(() => {
        order.push('lock');
        return Promise.resolve([{ id: 's1' }]);
      });
      prisma.syllabus.findUnique.mockImplementation(() => {
        order.push('read');
        return Promise.resolve(accessRow(SyllabusStatus.DRAFT));
      });
      prisma.syllabus.update.mockImplementation(() => {
        order.push('write');
        return Promise.resolve(revisionRow(SyllabusStatus.DRAFT));
      });

      await service.update('s1', { objectives: '<p>OK</p>' }, R3);
      expect(order).toEqual(['read', 'lock', 'read', 'write']);
    });
  });
});

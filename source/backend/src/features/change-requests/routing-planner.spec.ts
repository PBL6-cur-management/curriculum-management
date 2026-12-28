import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ChangeRequestType,
  type Prisma,
} from '../../generated/prisma/client.js';
import {
  SNAPSHOT_ENTITY,
  type ChangeItemDraft,
} from '../../shared/change-requests/diff/snapshot-entry.js';
import { AUTHORED_ENTITY } from '../../shared/change-requests/authored-item.types.js';
import { SKIP_REASONS } from '../../shared/change-requests/approval.constants.js';
import { HOME_FACULTY_CODE } from '../../shared/org-units/home-faculty.js';
import { RoutingPlanner, type RoutingSubject } from './routing-planner.js';

const TODAY = new Date('2026-10-19T00:00:00.000Z');
const COURSE_A = { id: 'cA', ownerGroupId: 'gA' };
const COURSE_B = { id: 'cB', ownerGroupId: 'gB' };

const program = (id: string, facultyId = 'f1') => ({
  id,
  programCode: id.toUpperCase(),
  facultyId,
  versions: [{ programName: `Chương trình ${id}` }],
});
const coordinator = (groupId: string, id: string) => ({
  subjectGroupId: groupId,
  lecturerId: id,
  lecturer: { fullName: `Điều phối ${id}` },
});
const director = (programId: string, id: string) => ({
  programId,
  directorId: id,
  director: { fullName: `GĐ ${id}` },
});

interface World {
  holders?: string[];
  facultyLeaders?: string[];
  faculties?: { id: string; unitCode: string }[];
  courses?: {
    id: string;
    ownerGroupId: string | null;
    ownerFacultyId?: string;
    ownerFaculty?: { unitCode: string };
  }[];
  groups?: string[];
  members?: ReturnType<typeof coordinator>[];
  programs?: ReturnType<typeof program>[];
  directors?: ReturnType<typeof director>[];
  selfApprovers?: string[];
}

function world(state: World) {
  const holders = state.holders ?? ['office1', 'office2'];
  const facultyLeaders = state.facultyLeaders ?? ['dean1', 'dean2'];
  const faculties = state.faculties ?? [{ id: 'f1', unitCode: 'KHOA_CNTT' }];
  return {
    orgUnit: {
      findMany: vi.fn().mockResolvedValue(faculties),
    },
    roleAssignment: {
      findFirst: vi.fn(
        ({
          where,
        }: {
          where: {
            userId?: string | { not: string };
            role?: { roleCode?: string };
          };
        }) => {
          const pool = where.role?.roleCode === 'R2' ? facultyLeaders : holders;
          const wanted = where.userId;
          const found =
            wanted === undefined
              ? pool.length > 0
              : typeof wanted === 'string'
                ? pool.includes(wanted)
                : pool.some((holder) => holder !== wanted.not);
          return Promise.resolve(found ? { id: 'ra' } : null);
        },
      ),
    },
    course: {
      findMany: vi.fn().mockResolvedValue(state.courses ?? []),
      findUnique: vi.fn().mockResolvedValue(null),
    },
    subjectGroup: {
      findMany: vi.fn().mockResolvedValue(
        (state.groups ?? []).map((id) => ({
          id,
          groupCode: id.toUpperCase(),
        })),
      ),
    },
    subjectGroupMember: {
      findMany: vi.fn().mockResolvedValue(state.members ?? []),
    },
    courseRelation: { findMany: vi.fn().mockResolvedValue([]) },
    programVersion: {
      findMany: vi.fn().mockResolvedValue(
        (state.programs ?? []).map((p) => ({
          id: 'v-' + p.id,
          programId: p.id,
          programName: p.versions[0].programName,
          versionNumber: '1.0',
          _count: { curriculumItems: 1 },
        })),
      ),
    },
    program: {
      findMany: vi.fn().mockResolvedValue(state.programs ?? []),
      findUnique: vi.fn().mockResolvedValue((state.programs ?? [])[0] ?? null),
    },
    programDirectorAssignment: {
      findMany: vi.fn().mockResolvedValue(state.directors ?? []),
    },
    user: {
      findUnique: vi.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(
          (state.selfApprovers ?? []).includes(where.id)
            ? { canSelfApprove: true }
            : null,
        ),
      ),
    },
  } as unknown as Prisma.TransactionClient;
}

const courseRequest = (
  patch: Partial<RoutingSubject> = {},
): RoutingSubject => ({
  requestType: ChangeRequestType.SYLLABUS_CONTENT,
  createdById: 'author',
  courseId: 'cA',
  programId: null,
  course: { id: 'cA', ownerGroupId: 'gA', ownerFacultyCode: HOME_FACULTY_CODE },
  ...patch,
});

const programRequest = (
  patch: Partial<RoutingSubject> = {},
): RoutingSubject => ({
  requestType: ChangeRequestType.CURRICULUM,
  createdById: 'author',
  courseId: null,
  programId: 'p1',
  course: null,
  ...patch,
});

const curriculumItem = (code: string): ChangeItemDraft => ({
  sortOrder: 0,
  entityType: SNAPSHOT_ENTITY.CURRICULUM_ITEM,
  itemKey: code,
  label: code,
  recordId: null,
  oldValue: null,
  newValue: { plannedSemester: '1' },
  baseVersion: 'v1',
});

describe('RoutingPlanner', () => {
  let planner: RoutingPlanner;
  beforeEach(() => {
    planner = new RoutingPlanner();
  });

  const level = (
    plan: Awaited<ReturnType<RoutingPlanner['plan']>>,
    n: number,
  ) => plan.steps.filter((step) => step.approvalLevel === n);

  it('routes a course through 4 levels: coordinator, director, faculty leadership, academic office (KB-040)', async () => {
    const db = world({
      courses: [COURSE_A],
      groups: ['gA'],
      members: [coordinator('gA', 'coordA')],
      programs: [program('p1')],
      directors: [director('p1', 'dir1')],
    });
    const plan = await planner.plan(db, courseRequest(), [], TODAY);
    expect(level(plan, 1)).toEqual([
      expect.objectContaining({
        approverId: 'coordA',
        forSubjectGroupId: 'gA',
        isSkipped: false,
      }),
    ]);
    expect(level(plan, 2)).toEqual([
      expect.objectContaining({ approverId: 'dir1', forProgramId: 'p1' }),
    ]);
    expect(level(plan, 3)).toEqual([
      expect.objectContaining({
        approverId: null,
        forFacultyId: 'f1',
        isSkipped: false,
      }),
    ]);
    expect(level(plan, 4)).toEqual([
      expect.objectContaining({ approverId: null, isSkipped: false }),
    ]);
    expect(plan.affectedPrograms).toEqual([
      {
        id: 'p1',
        programCode: 'P1',
        programName: 'Chương trình p1',
        facultyId: 'f1',
      },
    ]);
  });

  it('routes a program/curriculum request directly through Workflow B: R2 (L3) -> R1 (L4) with no L1/L2', async () => {
    const db = world({
      programs: [program('p1')],
    });
    const plan = await planner.plan(
      db,
      programRequest({ createdById: 'dir1' }),
      [curriculumItem('IT1'), curriculumItem('IT2')],
      TODAY,
    );
    expect(level(plan, 1)).toEqual([]);
    expect(level(plan, 2)).toEqual([]);
    expect(level(plan, 3)).toEqual([
      expect.objectContaining({
        approverId: null,
        forFacultyId: 'f1',
        isSkipped: false,
      }),
    ]);
    expect(level(plan, 4)).toEqual([
      expect.objectContaining({ approverId: null, isSkipped: false }),
    ]);
  });

  it('needs the director of every program that lists the course (KB-042)', async () => {
    const db = world({
      courses: [COURSE_A],
      groups: ['gA'],
      members: [coordinator('gA', 'coordA')],
      programs: [program('p1'), program('p2'), program('p3')],
      directors: [
        director('p1', 'd1'),
        director('p2', 'd2'),
        director('p3', 'd3'),
      ],
    });
    const plan = await planner.plan(db, courseRequest(), [], TODAY);
    expect(level(plan, 2).map((step) => step.forProgramId)).toEqual([
      'p1',
      'p2',
      'p3',
    ]);
    expect(plan.affectedPrograms).toHaveLength(3);
  });

  it.each([
    { block: false, override: null, required: false },
    { block: true, override: false, required: false },
    { block: false, override: true, required: true },
    { block: true, override: null, required: true },
    { block: null, override: null, required: true },
  ])(
    'routes level 2 with block=$block and override=$override (UAT2-05)',
    async ({ block, override, required }) => {
      const db = world({
        groups: ['gA'],
        members: [coordinator('gA', 'coordA')],
        programs: [program('p1'), program('p2')],
        directors: required
          ? [director('p1', 'dir1'), director('p2', 'dir2')]
          : [],
      });
      vi.mocked(db.course.findUnique).mockResolvedValue({
        requiresDirectorApprovalOverride: override,
        knowledgeBlock:
          block === null ? null : { requiresDirectorApproval: block },
      } as never);
      const plan = await planner.plan(db, courseRequest(), [], TODAY);
      expect(db.course.findUnique).toHaveBeenCalledWith({
        where: { id: 'cA' },
        select: {
          requiresDirectorApprovalOverride: true,
          knowledgeBlock: { select: { requiresDirectorApproval: true } },
        },
      });
      expect(plan.affectedPrograms.map((p) => p.id)).toEqual(['p1', 'p2']);
      const pending = plan.steps.filter((step) => !step.isSkipped);
      expect(pending.map((step) => step.approvalLevel)).toEqual(
        required ? [1, 2, 2, 3, 4] : [1, 3, 4],
      );
      if (required) {
        expect(level(plan, 2).map((step) => step.approverId)).toEqual([
          'dir1',
          'dir2',
        ]);
      } else {
        expect(db.programDirectorAssignment.findMany).not.toHaveBeenCalled();
        expect(level(plan, 2)).toMatchObject([
          { isSkipped: true, skipReason: SKIP_REASONS.DIRECTOR_EXEMPT },
        ]);
      }
    },
  );

  it('skips levels 1, 2 and 3 for a course of an unmanaged external faculty without R2 (KB-043)', async () => {
    const db = world({});
    const plan = await planner.plan(
      db,
      courseRequest({
        course: { id: 'cF', ownerGroupId: null, ownerFacultyCode: 'KHOA_KHAC' },
      }),
      [],
      TODAY,
    );
    expect(plan.steps).toHaveLength(4);
    expect(
      plan.steps
        .slice(0, 3)
        .every(
          (step) =>
            step.isSkipped && step.skipReason?.startsWith('Không áp dụng'),
        ),
    ).toBe(true);
    expect(plan.steps[3].approvalLevel).toBe(4);
    expect(plan.steps[3].isSkipped).toBe(false);
    expect(plan.affectedPrograms).toEqual([]);
  });

  it('routes all 4 levels for a course of another managed faculty that has active R2 leadership', async () => {
    const db = world({
      courses: [{ id: 'cE', ownerGroupId: 'gE', ownerFacultyId: 'f-dut123' }],
      groups: ['gE'],
      members: [coordinator('gE', 'coordE')],
      programs: [program('pE')],
      directors: [director('pE', 'dirE')],
    });
    const plan = await planner.plan(
      db,
      courseRequest({
        requestType: ChangeRequestType.COURSE_RELATION,
        courseId: 'cE',
        course: {
          id: 'cE',
          ownerGroupId: 'gE',
          ownerFacultyId: 'f-dut123',
          ownerFacultyCode: 'DUT-123',
        },
      }),
      [],
      TODAY,
    );
    expect(level(plan, 1)[0]).toMatchObject({
      approverId: 'coordE',
      isSkipped: false,
    });
    expect(level(plan, 2)[0]).toMatchObject({
      approverId: 'dirE',
      isSkipped: false,
    });
    expect(level(plan, 3)[0]).toMatchObject({ isSkipped: false });
    expect(level(plan, 4)[0]).toMatchObject({ isSkipped: false });
    expect(plan.affectedPrograms.map((p) => p.id)).toEqual(['pE']);
  });

  it('records why a level has nobody instead of dropping it', async () => {
    const noGroup = await planner.plan(
      world({ programs: [] }),
      courseRequest({
        course: {
          id: 'cA',
          ownerGroupId: null,
          ownerFacultyCode: HOME_FACULTY_CODE,
        },
      }),
      [],
      TODAY,
    );
    expect(level(noGroup, 1)[0].skipReason).toBe(
      'Học phần chưa thuộc nhóm chuyên môn nào',
    );
    expect(level(noGroup, 2)[0].skipReason).toBe(
      'Học phần chưa thuộc chương trình đào tạo nào',
    );
  });

  it('refuses to route past a group without a coordinator, naming the group', async () => {
    await expect(
      planner.plan(
        world({
          courses: [COURSE_A],
          groups: ['gA'],
          programs: [program('p1')],
        }),
        courseRequest(),
        [],
        TODAY,
      ),
    ).rejects.toMatchObject({
      code: 'NO_COORDINATOR',
      message: expect.stringContaining('GA'),
    });
  });

  it('refuses to route past a programme without a director, naming the programme', async () => {
    await expect(
      planner.plan(
        world({
          courses: [COURSE_A],
          groups: ['gA'],
          members: [coordinator('gA', 'coordA')],
          programs: [program('p1')],
        }),
        courseRequest(),
        [],
        TODAY,
      ),
    ).rejects.toMatchObject({
      code: 'NO_DIRECTOR',
      message: expect.stringContaining('P1'),
    });
  });

  describe('course relations', () => {
    const addRelation = (): ChangeItemDraft => ({
      sortOrder: 0,
      entityType: AUTHORED_ENTITY.COURSE_RELATION,
      itemKey: 'A|B|PREREQUISITE',
      label: 'A|B',
      recordId: null,
      oldValue: null,
      newValue: {
        operation: 'ADD_RELATION',
        sourceCourseId: 'cA',
        targetCourseId: 'cB',
        relationType: 'PREREQUISITE',
        minScore: null,
      },
      baseVersion: null,
    });
    const relationRequest = (patch: Partial<RoutingSubject> = {}) =>
      courseRequest({
        requestType: ChangeRequestType.COURSE_RELATION,
        ...patch,
      });

    it('asks both coordinators and the directors of programmes using either end', async () => {
      const db = world({
        courses: [COURSE_A, COURSE_B],
        groups: ['gA', 'gB'],
        members: [coordinator('gA', 'coordA'), coordinator('gB', 'coordB')],
        directors: [director('p1', 'dir1'), director('p2', 'dir2')],
      });
      vi.mocked(db.program.findMany).mockImplementation((async (args: {
        where: {
          versions: {
            some: { curriculumItems: { some: { courseId: string } } };
          };
        };
      }) =>
        args.where.versions.some.curriculumItems.some.courseId === 'cA'
          ? [program('p1')]
          : [program('p2')]) as never);
      const plan = await planner.plan(
        db,
        relationRequest(),
        [addRelation()],
        TODAY,
      );
      expect(level(plan, 1).map((step) => step.approverId)).toEqual([
        'coordA',
        'coordB',
      ]);
      expect(level(plan, 2).map((step) => step.forProgramId)).toEqual([
        'p1',
        'p2',
      ]);
    });

    it('does not skip a foreign request course whose relation reaches a home course', async () => {
      const db = world({
        courses: [COURSE_B],
        groups: ['gB'],
        members: [coordinator('gB', 'coordB')],
        programs: [program('p2')],
        directors: [director('p2', 'dir2')],
      });
      const plan = await planner.plan(
        db,
        relationRequest({
          course: {
            id: 'cA',
            ownerGroupId: null,
            ownerFacultyCode: 'KHOA_KHAC',
          },
        }),
        [addRelation()],
        TODAY,
      );
      expect(level(plan, 1).map((step) => step.approverId)).toEqual(['coordB']);
      expect(level(plan, 2).map((step) => step.approverId)).toEqual(['dir2']);
    });

    it('finds the ends of a removed relation through its row', async () => {
      const db = world({
        courses: [COURSE_A, COURSE_B],
        groups: ['gA', 'gB'],
        members: [coordinator('gA', 'coordA'), coordinator('gB', 'coordB')],
        programs: [program('p1')],
        directors: [director('p1', 'dir1')],
      });
      vi.mocked(db.courseRelation.findMany).mockResolvedValue([
        { sourceCourseId: 'cA', targetCourseId: 'cB' },
      ] as never);
      const removal: ChangeItemDraft = {
        ...addRelation(),
        recordId: 'rel1',
        newValue: { operation: 'REMOVE_RELATION', relationId: 'rel1' },
      };
      await planner.plan(db, relationRequest(), [removal], TODAY);
      expect(db.courseRelation.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: { in: ['rel1'] } } }),
      );
      expect(db.course.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: {
              in: ['cA', 'cA', 'cB'].filter((_, i, a) => a.indexOf(_) === i),
            },
          }),
        }),
      );
    });
  });

  it('skips the row of the creator, wherever it is', async () => {
    const db = world({
      courses: [COURSE_A],
      groups: ['gA'],
      members: [coordinator('gA', 'author')],
      programs: [program('p1')],
      directors: [director('p1', 'dir1')],
    });
    const plan = await planner.plan(db, courseRequest(), [], TODAY);
    expect(level(plan, 1)[0]).toMatchObject({
      approverId: 'author',
      isSkipped: true,
      skipReason: 'Người duyệt là người tạo đề xuất',
    });
    expect(level(plan, 2)[0].isSkipped).toBe(false);
  });

  it('keeps the row of a demo creator (canSelfApprove) so the demo can walk every level', async () => {
    const db = world({
      courses: [COURSE_A],
      groups: ['gA'],
      members: [coordinator('gA', 'author')],
      programs: [program('p1')],
      directors: [director('p1', 'dir1')],
      selfApprovers: ['author'],
    });
    const plan = await planner.plan(db, courseRequest(), [], TODAY);
    expect(level(plan, 1)[0]).toMatchObject({
      approverId: 'author',
      isSkipped: false,
    });
  });

  it('lets a demo academic-office creator submit when nobody else holds the role', async () => {
    const plan = await planner.plan(
      world({ holders: ['author'], selfApprovers: ['author'] }),
      programRequest({ requestType: ChangeRequestType.ORGANIZATION }),
      [],
      TODAY,
    );
    expect(level(plan, 4)).toHaveLength(1);
  });

  it('sends an organisational request to the academic office alone', async () => {
    const db = world({});
    const plan = await planner.plan(
      db,
      programRequest({ requestType: ChangeRequestType.ORGANIZATION }),
      [],
      TODAY,
    );
    expect(plan.steps).toHaveLength(1);
    expect(plan.steps[0].approvalLevel).toBe(4);
  });

  it('refuses an academic-office creator when nobody else holds the role (F13-01)', async () => {
    await expect(
      planner.plan(world({ holders: ['author'] }), courseRequest(), [], TODAY),
    ).rejects.toMatchObject({ code: 'NO_OTHER_ACADEMIC_OFFICE' });
    await expect(
      planner.plan(
        world({ holders: ['author', 'other'] }),
        programRequest({ requestType: ChangeRequestType.ORGANIZATION }),
        [],
        TODAY,
      ),
    ).resolves.toBeDefined();
    await expect(
      planner.plan(
        world({ holders: [] }),
        programRequest({ requestType: ChangeRequestType.ORGANIZATION }),
        [],
        TODAY,
      ),
    ).resolves.toBeDefined();
  });
});

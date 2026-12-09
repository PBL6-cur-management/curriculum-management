import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ChangeRequestStatus,
  ChangeRequestType,
  Prisma,
  ProgramStatus,
  ProgramVersionStatus,
  ScopeSource,
  ScopeType,
} from '../../generated/prisma/client.js';
import {
  AccessContext,
  type ActiveAssignment,
} from '../../shared/authz/access-context.js';
import { PERMISSIONS } from '../../shared/authz/permission-codes.js';
import type { PrismaService } from '../../shared/prisma/prisma.service.js';
import type { VersionActivator } from '../../shared/releases/version.activator.js';
import { SemestersService } from './semesters.service.js';

function holder(
  cell: { mode: 'DIRECT' | 'VIA_REQUEST'; scope: 'ALL' | 'SCOPED' } | null,
) {
  const assignment: ActiveAssignment = {
    assignmentId: null,
    roleId: 'r',
    roleCode: 'R',
    roleName: 'R',
    scopeSource: ScopeSource.NONE,
    scopeType: ScopeType.SYSTEM,
    scopeUnit: null,
    scope: { all: true },
    permissions: new Map(cell ? [[PERMISSIONS.SEMESTER_MANAGE, cell]] : []),
  };
  return new AccessContext('u', [assignment]);
}

const R1 = holder({ mode: 'DIRECT', scope: 'ALL' });
const R3 = holder({ mode: 'VIA_REQUEST', scope: 'SCOPED' });
const COHORT_ASSIGNER = new AccessContext('u', [
  {
    assignmentId: null,
    roleId: 'r',
    roleCode: 'R1',
    roleName: 'R1',
    scopeSource: ScopeSource.NONE,
    scopeType: ScopeType.SYSTEM,
    scopeUnit: null,
    scope: { all: true },
    permissions: new Map([
      [PERMISSIONS.VERSION_ASSIGN_COHORT, { mode: 'DIRECT', scope: 'ALL' }],
    ]),
  },
]);
const unique = () =>
  new Prisma.PrismaClientKnownRequestError('dup', {
    code: 'P2002',
    clientVersion: 'test',
  });

describe('SemestersService', () => {
  let semester: {
    findMany: ReturnType<typeof vi.fn>;
    findUnique: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  let programVersion: {
    count: ReturnType<typeof vi.fn>;
    findMany: ReturnType<typeof vi.fn>;
  };
  let cohort: {
    findUnique: ReturnType<typeof vi.fn>;
    findMany: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  let cohortVersion: {
    createMany: ReturnType<typeof vi.fn>;
    count: ReturnType<typeof vi.fn>;
    findMany: ReturnType<typeof vi.fn>;
  };
  let changeRequest: {
    count: ReturnType<typeof vi.fn>;
    findMany: ReturnType<typeof vi.fn>;
  };
  let activate: ReturnType<typeof vi.fn>;
  let programEnrollment: { count: ReturnType<typeof vi.fn> };
  let queryRaw: ReturnType<typeof vi.fn>;
  let service: SemestersService;
  const current = {
    id: 's1',
    semesterCode: '2026-2027-2',
    academicYear: '2026-2027',
    termInYear: 2,
    startDate: new Date('2027-01-18T00:00:00.000Z'),
  };

  beforeEach(() => {
    semester = {
      findMany: vi.fn().mockResolvedValue([current]),
      findUnique: vi.fn().mockResolvedValue(current),
      create: vi.fn((args: { data: Record<string, unknown> }) =>
        Promise.resolve({ id: 'new', ...args.data }),
      ),
      update: vi.fn((args: { data: Record<string, unknown> }) =>
        Promise.resolve({ ...current, ...args.data }),
      ),
    };
    programVersion = {
      count: vi.fn().mockResolvedValue(0),
      findMany: vi.fn().mockResolvedValue([]),
    };
    cohort = {
      findUnique: vi.fn().mockResolvedValue({ id: 'k27', cohortCode: 'K2027' }),
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn((args: { data: Record<string, unknown> }) =>
        Promise.resolve({ id: 'k1', ...args.data }),
      ),
      update: vi.fn(),
    };
    cohortVersion = {
      createMany: vi.fn().mockResolvedValue({ count: 1 }),
      count: vi.fn().mockResolvedValue(0),
      findMany: vi.fn().mockResolvedValue([]),
    };
    changeRequest = {
      count: vi.fn().mockResolvedValue(0),
      findMany: vi.fn().mockResolvedValue([]),
    };
    activate = vi.fn().mockResolvedValue(true);
    programEnrollment = { count: vi.fn().mockResolvedValue(0) };
    queryRaw = vi.fn().mockResolvedValue([]);
    const db = {
      semester,
      programVersion,
      programEnrollment,
      cohort,
      cohortVersion,
      changeRequest,
      $queryRaw: queryRaw,
    };
    const prisma = {
      ...db,
      $transaction: vi.fn((run: (tx: unknown) => unknown) => run(db)),
    };
    service = new SemestersService(
      prisma as unknown as PrismaService,
      { activate } as unknown as VersionActivator,
    );
  });

  it('lists semesters newest year first, as calendar days', async () => {
    expect(await service.listSemesters()).toEqual([
      {
        id: 's1',
        semesterCode: '2026-2027-2',
        academicYear: '2026-2027',
        termInYear: 2,
        startDate: '2027-01-18',
      },
    ]);
    expect(semester.findMany.mock.calls[0][0].orderBy).toEqual([
      { academicYear: 'desc' },
      { termInYear: 'desc' },
    ]);
  });

  it('lets only an unscoped direct holder manage semesters and cohorts', async () => {
    for (const run of [
      () =>
        service.createSemester(
          { semesterCode: 'x', academicYear: 'y', termInYear: 1 },
          R3,
        ),
      () => service.updateSemester('s1', { termInYear: 2 }, R3),
      () => service.createCohort({ cohortCode: 'K1', intakeYear: 2026 }, R3),
      () => service.updateCohort('k1', { intakeYear: 2027 }, R3),
    ]) {
      await expect(run()).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
    }
    expect(semester.create).not.toHaveBeenCalled();
  });

  it('stores a start date as a calendar day and allows none yet (blank date)', async () => {
    await service.createSemester(
      {
        semesterCode: 'A',
        academicYear: '2027-2028',
        termInYear: 1,
        startDate: '2027-09-06',
      },
      R1,
    );
    expect(semester.create.mock.calls[0][0].data.startDate).toEqual(
      new Date('2027-09-06T00:00:00.000Z'),
    );
    await service.createSemester(
      { semesterCode: 'B', academicYear: '2027-2028', termInYear: 2 },
      R1,
    );
    expect(semester.create.mock.calls[1][0].data.startDate).toBeNull();
    expect(
      semester.create.mock.calls.map((call) => call[0].data.startDateEstimated),
    ).toEqual([false, false]);
  });

  it('auto-generates DUT semesterCode (2710, 2721 for summer) and cohortCode (K2027) when omitted', async () => {
    semester.findMany.mockResolvedValue([]);
    const sem1 = await service.createSemester(
      { academicYear: '2027-2028', termInYear: 1 },
      R1,
    );
    expect(sem1.semesterCode).toBe('2710');

    const semSummer = await service.createSemester(
      { academicYear: '2027-2028', termInYear: 3 },
      R1,
    );
    expect(semSummer.semesterCode).toBe('2721');

    cohort.findMany.mockResolvedValue([]);
    const coh = await service.createCohort({ intakeYear: 2027 }, R1);
    expect(coh.cohortCode).toBe('K2027');
  });

  it('maps a duplicate code or year-term to SEMESTER_EXISTS and a duplicate cohort to COHORT_EXISTS', async () => {
    semester.create.mockRejectedValue(unique());
    await expect(
      service.createSemester(
        { semesterCode: 'A', academicYear: 'y', termInYear: 1 },
        R1,
      ),
    ).rejects.toMatchObject({ code: 'SEMESTER_EXISTS' });
    cohort.create.mockRejectedValue(unique());
    await expect(
      service.createCohort({ cohortCode: 'K1', intakeYear: 2026 }, R1),
    ).rejects.toMatchObject({ code: 'COHORT_EXISTS' });
  });

  describe('updateSemester', () => {
    it('locks the semester row before it reads or writes', async () => {
      await service.updateSemester('s1', { semesterCode: 'Mới' }, R1);

      expect(queryRaw).toHaveBeenCalledTimes(1);
    });

    it('refuses a new start date once an Active or Historical version stands on the semester', async () => {
      programVersion.count.mockResolvedValue(1);

      await expect(
        service.updateSemester('s1', { startDate: '2027-01-25' }, R1),
      ).rejects.toMatchObject({ code: 'SEMESTER_IN_USE' });
      expect(programVersion.count.mock.calls[0][0].where.status).toEqual({
        in: ['ACTIVE', 'HISTORICAL'],
      });
      expect(semester.update).not.toHaveBeenCalled();
    });

    it('lets the same date through and other fields change even when a version stands on it', async () => {
      programVersion.count.mockResolvedValue(1);

      await service.updateSemester('s1', { startDate: '2027-01-18' }, R1);
      await service.updateSemester('s1', { academicYear: '2026-2027' }, R1);

      expect(semester.update).toHaveBeenCalledTimes(2);
    });

    it.each(['fromSemesterId', 'untilSemesterId'] as const)(
      'refuses changing or clearing an enrollment %s boundary',
      async (boundary) => {
        programEnrollment.count.mockImplementation(
          async (input: { where: { OR: Record<string, string>[] } }) =>
            input.where.OR.some((clause) => clause[boundary] === 's1') ? 1 : 0,
        );

        for (const startDate of ['2027-01-25', null]) {
          await expect(
            service.updateSemester('s1', { startDate }, R1),
          ).rejects.toMatchObject({ code: 'SEMESTER_IN_USE' });
        }
        expect(programEnrollment.count).toHaveBeenCalledWith({
          where: {
            OR: [{ fromSemesterId: 's1' }, { untilSemesterId: 's1' }],
          },
        });
        expect(semester.update).not.toHaveBeenCalled();
        expect(activate).not.toHaveBeenCalled();
      },
    );

    it('permits unchanged dates and metadata edits for an enrollment boundary', async () => {
      programEnrollment.count.mockResolvedValue(1);
      await service.updateSemester('s1', { startDate: '2027-01-18' }, R1);
      await service.updateSemester('s1', { academicYear: '2026-2027' }, R1);
      expect(programEnrollment.count).not.toHaveBeenCalled();
      expect(semester.update).toHaveBeenCalledTimes(2);
    });

    it('clears the estimated flag when a start date is saved, and keeps it on metadata-only edits', async () => {
      await service.updateSemester('s1', { startDate: '2027-01-18' }, R1);
      await service.updateSemester('s1', { academicYear: '2026-2027' }, R1);

      expect(semester.update.mock.calls[0][0].data.startDateEstimated).toBe(
        false,
      );
      expect(
        semester.update.mock.calls[1][0].data.startDateEstimated,
      ).toBeUndefined();
    });

    it('moves the date of a semester only Pending versions wait on, and activates those it has now reached', async () => {
      programVersion.findMany.mockResolvedValue([{ id: 'v1' }, { id: 'v2' }]);

      await service.updateSemester('s1', { startDate: '2020-01-01' }, R1);

      expect(activate.mock.calls.map((call) => call[1])).toEqual(['v1', 'v2']);
    });

    it('answers SEMESTER_NOT_FOUND for an unknown id', async () => {
      semester.findUnique.mockResolvedValue(null);

      await expect(service.updateSemester('x', {}, R1)).rejects.toMatchObject({
        code: 'SEMESTER_NOT_FOUND',
      });
    });
  });

  describe('getSemesterDetail', () => {
    it('returns semester summary, counts, and linked lists when found', async () => {
      programVersion.count.mockResolvedValue(3);
      cohortVersion.count.mockResolvedValue(2);
      changeRequest.count.mockResolvedValue(1);
      programEnrollment.count.mockResolvedValue(42);
      programVersion.findMany.mockResolvedValue([
        {
          id: 'v1',
          programId: 'p1',
          programName: 'Công nghệ Thông tin',
          versionNumber: '2026.1',
          decisionNumber: '123/QĐ-ĐHBK',
          status: ProgramVersionStatus.ACTIVE,
          effectiveSemesterId: 's1',
          program: { programCode: 'CNTT' },
        },
      ]);
      cohortVersion.findMany.mockResolvedValue([
        {
          id: 'cv1',
          cohortId: 'c1',
          cohort: { cohortCode: 'K2026', intakeYear: 2026 },
          programVersion: {
            id: 'v1',
            programId: 'p1',
            programName: 'Công nghệ Thông tin',
            versionNumber: '2026.1',
            decisionNumber: '123/QĐ-ĐHBK',
            program: { programCode: 'CNTT' },
          },
        },
      ]);
      changeRequest.findMany.mockResolvedValue([
        {
          id: 'cr1',
          requestCode: 'DX-2026-001',
          title: 'Cập nhật khung chương trình',
          requestType: ChangeRequestType.CURRICULUM,
          status: ChangeRequestStatus.APPROVED,
          createdAt: new Date('2026-11-20T08:30:00.000Z'),
        },
      ]);

      const detail = await service.getSemesterDetail('s1');

      expect(detail).toEqual({
        semester: {
          id: 's1',
          semesterCode: '2026-2027-2',
          academicYear: '2026-2027',
          term: 2,
          startDate: '2027-01-18',
        },
        counts: {
          releasedVersions: 1,
          cohortAssignments: 1,
          changeRequests: 1,
          enrollmentsStarted: 42,
          classSections: 0,
          activeStudents: 0,
        },
        releasedVersions: [
          {
            versionId: 'v1',
            programId: 'p1',
            programCode: 'CNTT',
            programName: 'Công nghệ Thông tin',
            versionNumber: '2026.1',
            decisionNumber: '123/QĐ-ĐHBK',
            status: ProgramVersionStatus.ACTIVE,
            issuedInThisSemester: true,
          },
        ],
        cohortAssignments: [
          {
            id: 'cv1',
            cohortCode: 'K2026',
            intakeYear: 2026,
            programId: 'p1',
            programCode: 'CNTT',
            programName: 'Công nghệ Thông tin',
            versionId: 'v1',
            versionNumber: '2026.1',
            decisionNumber: '123/QĐ-ĐHBK',
          },
        ],
        changeRequests: [
          {
            id: 'cr1',
            requestCode: 'DX-2026-001',
            title: 'Cập nhật khung chương trình',
            requestType: ChangeRequestType.CURRICULUM,
            status: ChangeRequestStatus.APPROVED,
            createdAt: '2026-11-20T08:30:00.000Z',
          },
        ],
      });

      expect(programVersion.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            sourceRequestId: null,
            status: {
              in: [
                ProgramVersionStatus.ACTIVE,
                ProgramVersionStatus.PENDING,
                ProgramVersionStatus.HISTORICAL,
              ],
            },
            effectiveSemester: { startDate: { lte: current.startDate } },
          },
        }),
      );
      expect(cohortVersion.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            fromSemester: { startDate: { lte: current.startDate } },
            cohort: { intakeYear: { gte: 2022, lte: 2026 } },
          },
        }),
      );
      expect(changeRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { effectiveSemesterId: 's1' },
          orderBy: { createdAt: 'desc' },
          take: 100,
        }),
      );
      expect(programEnrollment.count).toHaveBeenCalledWith({
        where: { fromSemesterId: 's1' },
      });
    });

    it('excludes legacy programs with no active cohorts in the 5-year window unless issued in this semester', async () => {
      programVersion.findMany.mockResolvedValue([
        {
          id: 'v-active',
          programId: 'p-active',
          programName: 'CNTT K2025',
          versionNumber: '4.0',
          decisionNumber: '1268/QĐ-ĐHBK',
          status: ProgramVersionStatus.ACTIVE,
          effectiveSemesterId: 's0',
          program: { programCode: 'CNTT-KS-DT' },
        },
        {
          id: 'v-legacy',
          programId: 'p-legacy',
          programName: 'CNTT K2019',
          versionNumber: '1.0',
          decisionNumber: '1526/QĐ-ĐHBK',
          status: ProgramVersionStatus.ACTIVE,
          effectiveSemesterId: 's-2019',
          program: { programCode: 'CNTT-K2019' },
        },
      ]);
      cohortVersion.findMany.mockResolvedValue([
        {
          id: 'cv-active',
          cohortId: 'c-2025',
          cohort: { cohortCode: 'K2025', intakeYear: 2025 },
          programVersion: {
            id: 'v-active',
            programId: 'p-active',
            programName: 'CNTT K2025',
            versionNumber: '4.0',
            decisionNumber: '1268/QĐ-ĐHBK',
            program: { programCode: 'CNTT-KS-DT' },
          },
        },
      ]);

      const detail = await service.getSemesterDetail('s1');
      expect(detail.releasedVersions.map((v) => v.programId)).toEqual([
        'p-active',
      ]);
      expect(detail.counts.releasedVersions).toBe(1);
    });

    it('includes up to 500 released versions and 1000 active cohort assignments', async () => {
      const versions = Array.from({ length: 501 }, (_, index) => ({
        id: `version-${index}`,
        programId: `program-${index}`,
        effectiveSemesterId: 's1',
        program: { programCode: `P${index}` },
      }));
      programVersion.findMany.mockResolvedValue(versions);
      cohortVersion.findMany.mockResolvedValue(
        Array.from({ length: 1001 }, (_, index) => ({
          id: `assignment-${index}`,
          cohortId: `cohort-${index}`,
          cohort: { cohortCode: `K${index}`, intakeYear: 2026 },
          programVersion: versions[0],
        })),
      );

      const detail = await service.getSemesterDetail('s1');
      expect(detail.releasedVersions).toHaveLength(500);
      expect(detail.cohortAssignments).toHaveLength(1000);
      expect(detail.counts).toMatchObject({
        releasedVersions: 501,
        cohortAssignments: 1001,
      });
    });

    it('formats a null startDate as null', async () => {
      semester.findUnique.mockResolvedValue({ ...current, startDate: null });

      const detail = await service.getSemesterDetail('s1');

      expect(detail.semester.startDate).toBeNull();
      expect(detail.counts).toEqual({
        releasedVersions: 0,
        cohortAssignments: 0,
        changeRequests: 0,
        enrollmentsStarted: 0,
        classSections: 0,
        activeStudents: 0,
      });
      expect(detail.releasedVersions).toEqual([]);
      expect(detail.cohortAssignments).toEqual([]);
      expect(detail.changeRequests).toEqual([]);
    });

    it('throws SEMESTER_NOT_FOUND and skips linked queries when semester does not exist', async () => {
      semester.findUnique.mockResolvedValue(null);

      await expect(service.getSemesterDetail('missing')).rejects.toMatchObject({
        code: 'SEMESTER_NOT_FOUND',
      });
      expect(programVersion.count).not.toHaveBeenCalled();
      expect(cohortVersion.count).not.toHaveBeenCalled();
      expect(changeRequest.count).not.toHaveBeenCalled();
      expect(programEnrollment.count).not.toHaveBeenCalled();
    });
  });

  it('answers COHORT_NOT_FOUND when updating a cohort that is gone', async () => {
    cohort.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('gone', {
        code: 'P2025',
        clientVersion: 'test',
      }),
    );

    await expect(
      service.updateCohort('x', { intakeYear: 2027 }, R1),
    ).rejects.toMatchObject({ code: 'COHORT_NOT_FOUND' });
  });

  it('lists active programs with assignment status and bulk-assigns unassigned ones to a cohort', async () => {
    const assignHolder = new AccessContext('u', [
      {
        assignmentId: null,
        roleId: 'r',
        roleCode: 'R1',
        roleName: 'R1',
        scopeSource: ScopeSource.NONE,
        scopeType: ScopeType.SYSTEM,
        scopeUnit: null,
        scope: { all: true },
        permissions: new Map([
          [PERMISSIONS.VERSION_ASSIGN_COHORT, { mode: 'DIRECT', scope: 'ALL' }],
        ]),
      },
    ]);
    (cohort as Record<string, ReturnType<typeof vi.fn>>).findUnique = vi
      .fn()
      .mockResolvedValue({ id: 'k27', cohortCode: 'K2027' });
    (cohortVersion as Record<string, ReturnType<typeof vi.fn>>).createMany = vi
      .fn()
      .mockResolvedValue({ count: 1 });
    programVersion.findMany.mockResolvedValue([
      {
        id: 'v1',
        programId: 'p1',
        programName: 'CNTT',
        versionNumber: '4.0',
        decisionNumber: 'QD-1',
        effectiveSemester: { startDate: new Date('2026-08-10T00:00:00.000Z') },
        program: { programCode: 'CNTT', faculty: { unitName: 'Khoa CNTT' } },
      },
      {
        id: 'v2',
        programId: 'p2',
        programName: 'KTPM',
        versionNumber: '2.0',
        decisionNumber: null,
        effectiveSemester: { startDate: new Date('2026-08-10T00:00:00.000Z') },
        program: { programCode: 'KTPM', faculty: { unitName: 'Khoa CNTT' } },
      },
    ]);
    cohortVersion.findMany.mockResolvedValue([
      {
        programVersionId: 'v1',
        fromSemester: { startDate: new Date('2027-01-18T00:00:00.000Z') },
        programVersion: { programId: 'p1', versionNumber: '4.0' },
      },
    ]);

    const preview = await service.listCohortActivePrograms('k27', assignHolder);
    expect(preview).toHaveLength(2);
    expect(preview[0]).toMatchObject({
      programCode: 'CNTT',
      alreadyAssigned: true,
      assignedVersionNumber: '4.0',
    });
    expect(preview[1]).toMatchObject({
      programCode: 'KTPM',
      alreadyAssigned: false,
    });

    const result = await service.bulkAssignCohortPrograms(
      'k27',
      { fromSemesterId: 's1', versionIds: ['v1', 'v2'] },
      assignHolder,
    );
    expect(result).toEqual({ assigned: 1, skipped: 1 });
    expect(
      (cohortVersion as Record<string, ReturnType<typeof vi.fn>>).createMany,
    ).toHaveBeenCalledWith({
      data: [{ cohortId: 'k27', programVersionId: 'v2', fromSemesterId: 's1' }],
      skipDuplicates: true,
    });
  });

  describe('bulkAssignCohortPrograms safety', () => {
    const dto = { fromSemesterId: 's1', versionIds: ['v1'] };
    const version = {
      id: 'v1',
      programId: 'p1',
      effectiveSemester: { startDate: new Date('2026-08-10T00:00:00.000Z') },
    };

    it('selects only ACTIVE versions of ACTIVE programs, excluding request working copies', async () => {
      programVersion.findMany.mockResolvedValue([version]);
      await expect(
        service.bulkAssignCohortPrograms('k27', dto, COHORT_ASSIGNER),
      ).resolves.toEqual({ assigned: 1, skipped: 0 });
      expect(programVersion.findMany.mock.calls[0][0].where).toEqual({
        id: { in: ['v1'] },
        sourceRequestId: null,
        status: ProgramVersionStatus.ACTIVE,
        program: { status: ProgramStatus.ACTIVE },
      });
    });

    it.each([
      null,
      { startDate: null },
      { startDate: new Date('2028-01-01T00:00:00.000Z') },
    ])(
      'skips a version with a missing or later effective start: %j',
      async (effectiveSemester) => {
        programVersion.findMany.mockResolvedValue([
          { ...version, effectiveSemester },
        ]);
        await expect(
          service.bulkAssignCohortPrograms('k27', dto, COHORT_ASSIGNER),
        ).resolves.toEqual({ assigned: 0, skipped: 1 });
        expect(cohortVersion.createMany).not.toHaveBeenCalled();
      },
    );

    it('reports duplicates skipped by a concurrent insert using the database insert count', async () => {
      programVersion.findMany.mockResolvedValue([version]);
      cohortVersion.createMany.mockResolvedValue({ count: 0 });
      await expect(
        service.bulkAssignCohortPrograms('k27', dto, COHORT_ASSIGNER),
      ).resolves.toEqual({ assigned: 0, skipped: 1 });
      expect(cohortVersion.createMany).toHaveBeenCalledWith({
        data: [
          { cohortId: 'k27', programVersionId: 'v1', fromSemesterId: 's1' },
        ],
        skipDuplicates: true,
      });
    });

    it('skips ineligible version ids without creating assignments', async () => {
      programVersion.findMany.mockResolvedValue([]);
      await expect(
        service.bulkAssignCohortPrograms('k27', dto, COHORT_ASSIGNER),
      ).resolves.toEqual({ assigned: 0, skipped: 1 });
      expect(cohortVersion.createMany).not.toHaveBeenCalled();
    });
  });
});

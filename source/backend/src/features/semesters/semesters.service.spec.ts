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

const R1 = new AccessContext('u', [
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
      [PERMISSIONS.SEMESTER_MANAGE, { mode: 'DIRECT', scope: 'ALL' }],
      [PERMISSIONS.PROGRAM_VIEW, { mode: 'DIRECT', scope: 'ALL' }],
      [PERMISSIONS.VERSION_VIEW_HISTORY, { mode: 'DIRECT', scope: 'ALL' }],
      [PERMISSIONS.VERSION_ASSIGN_COHORT, { mode: 'DIRECT', scope: 'ALL' }],
    ]),
  },
]);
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
      [PERMISSIONS.PROGRAM_VIEW, { mode: 'DIRECT', scope: 'ALL' }],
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
    updateManyAndReturn: ReturnType<typeof vi.fn>;
    count: ReturnType<typeof vi.fn>;
    findMany: ReturnType<typeof vi.fn>;
  };
  let cohortVersionEvent: { createMany: ReturnType<typeof vi.fn> };
  let changeRequest: {
    count: ReturnType<typeof vi.fn>;
    findMany: ReturnType<typeof vi.fn>;
  };
  let syllabus: { findMany: ReturnType<typeof vi.fn> };
  let changeItem: { count: ReturnType<typeof vi.fn> };
  let activate: ReturnType<typeof vi.fn>;
  let queryRaw: ReturnType<typeof vi.fn>;
  let service: SemestersService;
  const current = {
    id: 's1',
    semesterCode: '2026-2027-2',
    academicYear: '2026-2027',
    termInYear: 2,
    startDate: new Date('2027-01-18T00:00:00.000Z'),
    startDateEstimated: false,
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
      updateManyAndReturn: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
      findMany: vi.fn().mockResolvedValue([]),
    };
    cohortVersionEvent = {
      createMany: vi.fn().mockResolvedValue({ count: 1 }),
    };
    changeRequest = {
      count: vi.fn().mockResolvedValue(0),
      findMany: vi.fn().mockResolvedValue([]),
    };
    activate = vi.fn().mockResolvedValue(true);
    queryRaw = vi.fn().mockResolvedValue([]);
    syllabus = { findMany: vi.fn().mockResolvedValue([]) };
    changeItem = { count: vi.fn().mockResolvedValue(0) };
    const db = {
      semester,
      syllabus,
      changeItem,
      programVersion,
      cohort,
      cohortVersion,
      cohortVersionEvent,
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
        startDateEstimated: false,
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
    const pending = {
      programId: 'p1',
      effectiveSemesterId: 's1',
      originRequestId: null,
      status: ProgramVersionStatus.PENDING,
    };
    const earlier = { id: 's0', startDate: new Date('2027-01-10') };
    const later = { id: 's2', startDate: new Date('2027-01-30') };
    const edition = {
      previousVersion: { effectiveSemester: earlier },
      nextVersions: [{ effectiveSemester: later }],
    };
    function pendingEdition(row = edition) {
      programVersion.findMany
        .mockResolvedValueOnce([pending])
        .mockResolvedValueOnce([row]);
    }
    const linked = {
      cohortId: 'k27',
      disabledAt: null,
      fromSemester: current,
      programVersion: {
        programId: 'p1',
        effectiveSemester: { id: 's0', startDate: new Date('2026-09-01') },
      },
    };

    it.each(['syllabus', 'version'])(
      'blocks pulling a pending %s with a grading diff into the past',
      async (kind) => {
        if (kind === 'syllabus')
          syllabus.findMany.mockResolvedValueOnce([
            { courseId: 'c', originRequestId: 'r' },
          ]);
        else
          programVersion.findMany.mockResolvedValueOnce([
            { ...pending, originRequestId: 'r' },
          ]);
        changeRequest.findMany.mockResolvedValue([
          { id: 'r', requestType: 'SYLLABUS_CONTENT' },
        ]);
        changeItem.count.mockResolvedValue(1);
        await expect(
          service.updateSemester('s1', { startDate: '2000-01-01' }, R1),
        ).rejects.toMatchObject({ code: 'SEMESTER_ALREADY_STARTED' });
        expect(semester.update).not.toHaveBeenCalled();
      },
    );
    it('checks disabled assignments against intake on both calendar edits', async () => {
      cohortVersion.findMany.mockResolvedValue([
        { ...linked, disabledAt: new Date() },
      ]);
      cohort.findMany.mockResolvedValue([{ id: 'k27', intakeYear: 2027 }]);
      await expect(
        service.updateSemester('s1', { startDate: '2026-12-01' }, R1),
      ).rejects.toMatchObject({ code: 'BEFORE_COHORT_INTAKE' });
      await expect(
        service.updateCohort('k27', { intakeYear: 2028 }, R1),
      ).rejects.toMatchObject({ code: 'BEFORE_COHORT_INTAKE' });
    });
    it('never clears a pending start, even without any cohort or enrollment', async () => {
      programVersion.findMany.mockResolvedValueOnce([pending]);
      await expect(
        service.updateSemester('s1', { startDate: null }, R1),
      ).rejects.toMatchObject({ code: 'SEMESTER_IN_USE' });
      expect(semester.update).not.toHaveBeenCalled();
      expect(activate).not.toHaveBeenCalled();
    });

    it('allows clearing an unused date', async () => {
      await expect(
        service.updateSemester('s1', { startDate: null }, R1),
      ).resolves.toMatchObject({ startDate: null });
    });

    it.each(['2027-01-09', '2027-01-31'])(
      'rejects crossing a predecessor or successor on %s before writing or activating',
      async (startDate) => {
        pendingEdition();
        await expect(
          service.updateSemester('s1', { startDate }, R1),
        ).rejects.toMatchObject({ code: 'EFFECTIVE_BEFORE_BASE' });
        expect(semester.update).not.toHaveBeenCalled();
        expect(activate).not.toHaveBeenCalled();
      },
    );

    it.each(['2027-01-10', '2027-01-20', '2027-01-30'])(
      'allows a pending date within the inclusive bounds on %s',
      async (startDate) => {
        pendingEdition();
        await expect(
          service.updateSemester('s1', { startDate }, R1),
        ).resolves.toMatchObject({ startDate });
        expect(queryRaw).toHaveBeenCalledTimes(2);
        expect(queryRaw.mock.invocationCallOrder[1]).toBeLessThan(
          programVersion.findMany.mock.invocationCallOrder[1],
        );
      },
    );

    it('moves both ends of a dependency in the same semester together', async () => {
      pendingEdition({
        previousVersion: { effectiveSemester: current },
        nextVersions: [{ effectiveSemester: current }],
      });
      await service.updateSemester('s1', { startDate: '2027-02-15' }, R1);
      expect(semester.update).toHaveBeenCalledTimes(1);
    });

    it('checks disabled links for date validity without reserving their start', async () => {
      cohortVersion.findMany.mockResolvedValue([
        { ...linked, disabledAt: new Date('2026-12-01') },
      ]);
      await expect(
        service.updateSemester('s1', { startDate: null }, R1),
      ).rejects.toMatchObject({ code: 'SEMESTER_IN_USE' });
      await expect(
        service.updateSemester('s1', { startDate: '2026-08-01' }, R1),
      ).rejects.toMatchObject({ code: 'ASSIGNMENT_BEFORE_VERSION' });
      await service.updateSemester('s1', { startDate: '2027-01-20' }, R1);
      expect(cohortVersion.findMany).toHaveBeenCalledTimes(3);
      expect(semester.update).toHaveBeenCalledTimes(1);
    });

    it('rejects clearing or moving an assignment before the version takes effect', async () => {
      cohortVersion.findMany.mockResolvedValue([linked]);
      await expect(
        service.updateSemester('s1', { startDate: null }, R1),
      ).rejects.toMatchObject({ code: 'SEMESTER_IN_USE' });
      await expect(
        service.updateSemester('s1', { startDate: '2026-08-31' }, R1),
      ).rejects.toMatchObject({ code: 'ASSIGNMENT_BEFORE_VERSION' });
      expect(semester.update).not.toHaveBeenCalled();
    });

    it('rejects moving a pending effective date beyond its assignment', async () => {
      cohortVersion.findMany.mockResolvedValue([
        {
          ...linked,
          fromSemester: { id: 's2', startDate: new Date('2027-02-01') },
          programVersion: { programId: 'p1', effectiveSemester: current },
        },
      ]);
      await expect(
        service.updateSemester('s1', { startDate: '2027-02-02' }, R1),
      ).rejects.toMatchObject({ code: 'ASSIGNMENT_BEFORE_VERSION' });
      expect(semester.update).not.toHaveBeenCalled();
    });

    it('checks only enabled assignments for a conflicting start on another semester', async () => {
      cohortVersion.findMany
        .mockResolvedValueOnce([linked])
        .mockResolvedValueOnce([linked]);
      await expect(
        service.updateSemester('s1', { startDate: '2027-02-02' }, R1),
      ).rejects.toMatchObject({ code: 'ASSIGNMENT_START_CONFLICT' });
      expect(cohortVersion.findMany.mock.calls[1][0].where).toEqual({
        disabledAt: null,
        cohortId: { in: ['k27'] },
        fromSemesterId: { not: 's1' },
        fromSemester: { startDate: new Date('2027-02-02') },
      });
      expect(semester.update).not.toHaveBeenCalled();
    });

    it('permits moving a pending effective date and its own start together', async () => {
      cohortVersion.findMany.mockResolvedValueOnce([
        {
          ...linked,
          programVersion: { programId: 'p1', effectiveSemester: current },
        },
      ]);
      await service.updateSemester('s1', { startDate: '2026-01-01' }, R1);
      expect(semester.update).toHaveBeenCalledTimes(1);
    });

    it('locks the semester row before it reads or writes', async () => {
      await service.updateSemester('s1', { semesterCode: 'Mới' }, R1);

      expect(queryRaw).toHaveBeenCalledTimes(1);
    });

    it('locks requests before programs when an edit brings a release into effect', async () => {
      programVersion.findMany
        .mockResolvedValueOnce([
          { ...pending, originRequestId: 'r1' },
          { ...pending, originRequestId: 'r1', programId: 'p2' },
        ])
        .mockResolvedValueOnce([
          { previousVersion: null, nextVersions: [] },
          { previousVersion: null, nextVersions: [] },
        ])
        .mockResolvedValueOnce([{ id: 'v1' }, { id: 'v2' }]);
      await service.updateSemester('s1', { startDate: '2020-01-01' }, R1);
      const sql = queryRaw.mock.calls.map(([strings]) => strings.join('?'));
      expect(sql).toEqual([
        expect.stringContaining('FROM "Semester"'),
        expect.stringContaining('FROM "ChangeRequest"'),
        expect.stringContaining('FROM "Program"'),
      ]);
      expect(activate.mock.calls[0][2]).toEqual(
        programVersion.findMany.mock.calls[2][0].where.effectiveSemester
          .startDate.lte,
      );
    });

    it.each([
      ['P2034', undefined],
      ['P2010', '40001'],
      ['P2010', '40P01'],
    ] as const)(
      'reports a concurrent write conflict (%s, %s) without updating',
      async (code, state) => {
        queryRaw.mockRejectedValueOnce(
          new Prisma.PrismaClientKnownRequestError('conflict', {
            code,
            clientVersion: 'test',
            meta: { code: state },
          }),
        );
        await expect(
          service.updateSemester('s1', { startDate: '2027-01-20' }, R1),
        ).rejects.toMatchObject({ code: 'ASSIGNMENT_STATE_CHANGED' });
        expect(semester.update).not.toHaveBeenCalled();
        expect(activate).not.toHaveBeenCalled();
      },
    );

    it('propagates unrelated database failures', async () => {
      const failure = new Prisma.PrismaClientKnownRequestError('other', {
        code: 'P2010',
        clientVersion: 'test',
        meta: { code: '42P01' },
      });
      queryRaw.mockRejectedValueOnce(failure);
      await expect(
        service.updateSemester('s1', { startDate: '2027-01-20' }, R1),
      ).rejects.toBe(failure);
    });

    it('refuses a new start date once an Active or Historical version stands on the semester', async () => {
      programVersion.count.mockResolvedValue(1);

      await expect(
        service.updateSemester('s1', { startDate: '2027-01-25' }, R1),
      ).rejects.toMatchObject({ code: 'SEMESTER_IN_USE' });
      expect(programVersion.count.mock.calls[0][0].where.OR[1]).toMatchObject({
        status: 'HISTORICAL',
        NOT: expect.objectContaining({
          correctedBy: { status: { not: 'DRAFT' } },
        }),
      });
      expect(semester.update).not.toHaveBeenCalled();
    });

    it('lets the same date through and other fields change even when a version stands on it', async () => {
      programVersion.count.mockResolvedValue(1);

      await service.updateSemester('s1', { startDate: '2027-01-18' }, R1);
      await service.updateSemester('s1', { academicYear: '2026-2027' }, R1);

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
      programVersion.findMany
        .mockResolvedValueOnce([pending, { ...pending, programId: 'p2' }])
        .mockResolvedValueOnce([
          { previousVersion: null, nextVersions: [] },
          { previousVersion: null, nextVersions: [] },
        ])
        .mockResolvedValueOnce([{ id: 'v1' }, { id: 'v2' }]);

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
    it('picks 1.10 over 1.9 numerically and returns startDateEstimated in semester detail (P1-19)', async () => {
      semester.findUnique.mockResolvedValueOnce({
        ...current,
        startDateEstimated: true,
      });
      programVersion.findMany.mockResolvedValueOnce([
        {
          id: 'v19',
          programId: 'p1',
          programName: 'CNTT',
          versionNumber: '1.9',
          decisionNumber: 'QD-9',
          status: ProgramVersionStatus.HISTORICAL,
          effectiveSemesterId: 's1',
          effectiveSemester: { startDate: current.startDate },
          program: { programCode: 'CNTT' },
        },
        {
          id: 'v110',
          programId: 'p1',
          programName: 'CNTT',
          versionNumber: '1.10',
          decisionNumber: 'QD-10',
          status: ProgramVersionStatus.ACTIVE,
          effectiveSemesterId: 's1',
          effectiveSemester: { startDate: current.startDate },
          program: { programCode: 'CNTT' },
        },
      ]);

      const detail = await service.getSemesterDetail('s1', R1);
      expect(detail.semester.startDateEstimated).toBe(true);
      expect(detail.releasedVersions).toHaveLength(1);
      expect(detail.releasedVersions[0]?.versionNumber).toBe('1.10');
    });

    it('returns semester summary, counts, and linked lists when found', async () => {
      programVersion.count.mockResolvedValue(3);
      cohortVersion.count.mockResolvedValue(2);
      changeRequest.count.mockResolvedValue(1);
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

      const detail = await service.getSemesterDetail('s1', R1);

      expect(detail).toEqual({
        semester: {
          id: 's1',
          semesterCode: '2026-2027-2',
          academicYear: '2026-2027',
          term: 2,
          startDate: '2027-01-18',
          startDateEstimated: false,
        },
        counts: {
          releasedVersions: 1,
          cohortAssignments: 1,
          changeRequests: 1,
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
            disabledAt: null,
            fromSemester: { startDate: { lte: current.startDate } },
            cohort: { intakeYear: { gte: 2023, lte: 2027 } },
          },
        }),
      );
      expect(changeRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { effectiveSemesterId: 's1', OR: expect.any(Array) },
          orderBy: { createdAt: 'desc' },
          take: 100,
        }),
      );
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

      const detail = await service.getSemesterDetail('s1', R1);
      expect(detail.releasedVersions.map((v) => v.programId)).toEqual([
        'p-active',
      ]);
      expect(detail.counts.releasedVersions).toBe(1);
    });

    it('does not show all past programs after the last assignment is disabled', async () => {
      programVersion.findMany.mockResolvedValue([
        { id: 'v1', programId: 'p1', effectiveSemesterId: 'earlier' },
      ]);
      const detail = await service.getSemesterDetail('s1', R1);
      expect(detail.releasedVersions).toEqual([]);
      expect(detail.counts.cohortAssignments).toBe(0);
    });

    it('counts a cohort once across two programs and omits unsupported metrics', async () => {
      cohortVersion.findMany.mockResolvedValue(
        ['p1', 'p2'].map((programId) => ({
          id: programId,
          cohortId: 'k',
          cohort: { cohortCode: 'K2027', intakeYear: 2027 },
          programVersion: {
            id: 'v',
            programId,
            program: { programCode: programId },
          },
        })),
      );
      const detail = await service.getSemesterDetail('s1', R1);
      expect(detail.cohortAssignments).toHaveLength(2);
      expect(detail.counts).toEqual({
        releasedVersions: 0,
        cohortAssignments: 1,
        changeRequests: 0,
      });
      expect(changeRequest.count.mock.calls[0][0].where).toEqual(
        changeRequest.findMany.mock.calls[0][0].where,
      );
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

      const detail = await service.getSemesterDetail('s1', R1);
      expect(detail.releasedVersions).toHaveLength(500);
      expect(detail.cohortAssignments).toHaveLength(1000);
      expect(detail.counts).toMatchObject({
        releasedVersions: 501,
        cohortAssignments: 1001,
      });
    });

    it('formats a null startDate as null', async () => {
      semester.findUnique.mockResolvedValue({ ...current, startDate: null });

      const detail = await service.getSemesterDetail('s1', R1);

      expect(detail.semester.startDate).toBeNull();
      expect(detail.counts).toEqual({
        releasedVersions: 0,
        cohortAssignments: 0,
        changeRequests: 0,
      });
      expect(detail.releasedVersions).toEqual([]);
      expect(detail.cohortAssignments).toEqual([]);
      expect(detail.changeRequests).toEqual([]);
    });

    it('throws SEMESTER_NOT_FOUND and skips linked queries when semester does not exist', async () => {
      semester.findUnique.mockResolvedValue(null);

      await expect(
        service.getSemesterDetail('missing', R1),
      ).rejects.toMatchObject({
        code: 'SEMESTER_NOT_FOUND',
      });
      expect(programVersion.count).not.toHaveBeenCalled();
      expect(cohortVersion.count).not.toHaveBeenCalled();
      expect(changeRequest.count).not.toHaveBeenCalled();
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
          [PERMISSIONS.PROGRAM_VIEW, { mode: 'DIRECT', scope: 'ALL' }],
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
        program: {
          id: 'p1',
          facultyId: 'f1',
          programCode: 'CNTT',
          faculty: { unitName: 'Khoa CNTT' },
        },
      },
      {
        id: 'v2',
        programId: 'p2',
        programName: 'KTPM',
        versionNumber: '2.0',
        decisionNumber: null,
        effectiveSemester: { startDate: new Date('2026-08-10T00:00:00.000Z') },
        program: {
          id: 'p2',
          facultyId: 'f1',
          programCode: 'KTPM',
          faculty: { unitName: 'Khoa CNTT' },
        },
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
    expect(
      cohortVersion.findMany.mock.calls.map(([args]) => args.where),
    ).toEqual([{ cohortId: 'k27' }, { disabledAt: null }]);
    expect(cohortVersion.findMany.mock.calls[0][0].select).toMatchObject({
      programVersionId: true,
      disabledAt: true,
    });
    expect(preview).toHaveLength(2);
    expect(preview[0]).toMatchObject({
      programCode: 'CNTT',
      alreadyAssigned: true,
      assignmentDisabled: false,
      assignedVersionNumber: '4.0',
    });
    expect(preview[1]).toMatchObject({
      programCode: 'KTPM',
      alreadyAssigned: false,
      assignmentDisabled: false,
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

  it('includes disabled assignments in cohort detail for restoration while excluding them from active program count', async () => {
    cohort.findUnique.mockResolvedValue({
      id: 'k27',
      cohortCode: 'K2027',
      intakeYear: 2027,
    });
    const disabledAt = new Date('2026-12-01T10:00:00.000Z');
    const createdAt = new Date('2026-11-01T10:00:00.000Z');
    cohortVersion.findMany
      .mockResolvedValueOnce([
        {
          id: 'cv-active',
          disabledAt: null,
          fromSemester: {
            id: 's1',
            semesterCode: '2710',
            academicYear: '2027-2028',
            startDate: new Date('2027-08-02T00:00:00.000Z'),
            startDateEstimated: false,
          },
          programVersion: {
            id: 'v1',
            programId: 'p1',
            programName: 'CNTT',
            versionNumber: '2.0',
            status: ProgramVersionStatus.ACTIVE,
            decisionNumber: 'QD-1',
            program: { id: 'p1', facultyId: 'f1', programCode: 'CNTT' },
          },
        },
        {
          id: 'cv-disabled',
          disabledAt,
          fromSemester: {
            id: 's1',
            semesterCode: '2710',
            academicYear: '2027-2028',
            startDate: new Date('2027-08-02T00:00:00.000Z'),
            startDateEstimated: false,
          },
          programVersion: {
            id: 'v2',
            programId: 'p2',
            programName: 'KTPM',
            versionNumber: '1.0',
            status: ProgramVersionStatus.ACTIVE,
            decisionNumber: null,
            program: { id: 'p2', facultyId: 'f1', programCode: 'KTPM' },
          },
        },
      ])
      .mockResolvedValueOnce([
        {
          id: 'cv-active',
          cohortId: 'k27',
          programVersionId: 'v1',
          fromSemesterId: 's1',
          createdAt,
          disabledAt: null,
          statusRevision: 0,
          programVersion: { programId: 'p1' },
        },
        {
          id: 'cv-disabled',
          cohortId: 'k27',
          programVersionId: 'v2',
          fromSemesterId: 's1',
          createdAt,
          disabledAt,
          statusRevision: 1,
          programVersion: { programId: 'p2' },
        },
      ]);
    const detail = await service.getCohortDetail('k27', R1);
    expect(cohortVersion.findMany.mock.calls[0][0].where).toEqual({
      cohortId: 'k27',
    });
    expect(detail.counts.programs).toBe(1);
    expect(detail.programVersions).toHaveLength(2);
    expect(detail.programVersions[0]).toMatchObject({
      id: 'cv-active',
      programCode: 'CNTT',
      disabledAt: null,
      fromSemesterStartDate: '2027-08-02',
      fromSemesterStartDateEstimated: false,
    });
    expect(detail.semesters[0]).toMatchObject({
      id: 's1',
      startDateEstimated: false,
    });
    expect(detail.programVersions[1]).toMatchObject({
      id: 'cv-disabled',
      programCode: 'KTPM',
      disabledAt: disabledAt.toISOString(),
    });
    expect(detail.programVersions[0].scheduleRevision).toMatch(
      /^[a-f0-9]{64}$/,
    );
    expect(detail.programVersions[1].scheduleRevision).toMatch(
      /^[a-f0-9]{64}$/,
    );
  });

  it('hides disabled assignments, scheduleRevision, and out-of-scope programs in getCohortDetail when caller lacks history/program permissions (P1-08)', async () => {
    cohort.findUnique.mockResolvedValue({
      id: 'k27',
      cohortCode: 'K2027',
      intakeYear: 2027,
    });
    const scopedReader = new AccessContext('student', [
      {
        assignmentId: null,
        roleId: 'r6',
        roleCode: 'R6',
        roleName: 'Sinh viên',
        scopeSource: ScopeSource.NONE,
        scopeType: ScopeType.UNIT,
        scopeUnit: null,
        scope: {
          all: false,
          orgUnitIds: new Set(['f1']),
          subjectGroupIds: new Set(),
          programIds: new Set(),
          studentIds: new Set(),
        },
        permissions: new Map([
          [PERMISSIONS.PROGRAM_VIEW, { mode: 'DIRECT', scope: 'SCOPED' }],
        ]),
      },
    ]);
    cohortVersion.findMany.mockResolvedValueOnce([
      {
        id: 'cv-in-scope',
        disabledAt: null,
        fromSemester: {
          id: 's1',
          semesterCode: '2710',
          academicYear: '2027-2028',
          startDate: new Date('2027-08-02T00:00:00.000Z'),
          startDateEstimated: false,
        },
        programVersion: {
          id: 'v1',
          programId: 'p1',
          programName: 'CNTT',
          versionNumber: '2.0',
          status: ProgramVersionStatus.ACTIVE,
          decisionNumber: 'QD-1',
          program: { id: 'p1', facultyId: 'f1', programCode: 'CNTT' },
        },
      },
      {
        id: 'cv-disabled-in-scope',
        disabledAt: new Date('2026-12-01T10:00:00.000Z'),
        fromSemester: {
          id: 's1',
          semesterCode: '2710',
          academicYear: '2027-2028',
          startDate: new Date('2027-08-02T00:00:00.000Z'),
          startDateEstimated: false,
        },
        programVersion: {
          id: 'v1b',
          programId: 'p1b',
          programName: 'CNTT Old',
          versionNumber: '1.0',
          status: ProgramVersionStatus.ACTIVE,
          decisionNumber: null,
          program: { id: 'p1b', facultyId: 'f1', programCode: 'CNTT-OLD' },
        },
      },
      {
        id: 'cv-out-of-scope',
        disabledAt: null,
        fromSemester: {
          id: 's1',
          semesterCode: '2710',
          academicYear: '2027-2028',
          startDate: new Date('2027-08-02T00:00:00.000Z'),
          startDateEstimated: false,
        },
        programVersion: {
          id: 'v2',
          programId: 'p2',
          programName: 'Cơ khí',
          versionNumber: '1.0',
          status: ProgramVersionStatus.ACTIVE,
          decisionNumber: null,
          program: { id: 'p2', facultyId: 'f2', programCode: 'CK' },
        },
      },
    ]);

    const detail = await service.getCohortDetail('k27', scopedReader);
    expect(detail.counts.programs).toBe(1);
    expect(detail.programVersions).toHaveLength(1);
    expect(detail.programVersions[0]?.id).toBe('cv-in-scope');
    expect(detail.programVersions[0]?.scheduleRevision).toBeUndefined();
    // Should not query allProgramLinks when caller has no history/schedule permissions
    expect(cohortVersion.findMany).toHaveBeenCalledTimes(1);
  });

  describe('bulkAssignCohortPrograms safety', () => {
    const dto = { fromSemesterId: 's1', versionIds: ['v1'] };
    const version = {
      id: 'v1',
      programId: 'p1',
      effectiveSemester: { startDate: new Date('2026-08-10T00:00:00.000Z') },
      program: { id: 'p1', facultyId: 'f1' },
    };

    const disabled = {
      id: 'link',
      programVersionId: 'v1',
      programVersion: { programId: 'p1' },
      disabledAt: new Date('2026-11-01'),
      fromSemesterId: 's1',
    };

    it('allows a January intake in the second half of an academic year', async () => {
      cohort.findUnique.mockResolvedValue({ id: 'k28', intakeYear: 2028 });
      semester.findUnique.mockResolvedValue({
        ...current,
        academicYear: '2027-2028',
        startDate: new Date('2028-01-01'),
      });
      programVersion.findMany.mockResolvedValue([version]);
      await expect(
        service.bulkAssignCohortPrograms('k28', dto, COHORT_ASSIGNER),
      ).resolves.toMatchObject({ assigned: 1 });
    });
    it.each([{ academicYear: '2028-2029', startDate: new Date('2027-08-02') }])(
      'refuses a quick assignment before intake even from an old client %j',
      async (term) => {
        cohort.findUnique.mockResolvedValue({
          id: 'k28',
          cohortCode: 'K2028',
          intakeYear: 2028,
        });
        semester.findUnique.mockResolvedValue({ ...current, ...term });
        await expect(
          service.bulkAssignCohortPrograms('k28', dto, COHORT_ASSIGNER),
        ).rejects.toMatchObject({ code: 'BEFORE_COHORT_INTAKE' });
        expect(cohortVersion.createMany).not.toHaveBeenCalled();
      },
    );

    it('distinguishes a disabled exact pair from enabled schedules and disabled older versions in preview', async () => {
      programVersion.findMany.mockResolvedValue(
        ['p1', 'p2', 'p3'].map((programId, index) => ({
          ...version,
          id: `v${index + 1}`,
          programId,
          versionNumber: '2.0',
          program: {
            id: programId,
            facultyId: 'f1',
            programCode: programId,
            faculty: { unitName: 'CNTT' },
          },
        })),
      );
      cohortVersion.findMany
        .mockResolvedValueOnce([
          disabled,
          {
            ...disabled,
            programVersionId: 'old2',
            programVersion: { programId: 'p2' },
          },
          {
            ...disabled,
            programVersionId: 'v3',
            programVersion: { programId: 'p3' },
          },
          {
            disabledAt: null,
            programVersionId: 'old3',
            programVersion: { programId: 'p3', versionNumber: '1.0' },
          },
        ])
        .mockResolvedValueOnce([
          { cohort: { intakeYear: 2025 }, programVersion: { programId: 'p1' } },
        ]);

      const preview = await service.listCohortActivePrograms(
        'k27',
        COHORT_ASSIGNER,
      );
      expect(preview).toMatchObject([
        {
          activeVersionId: 'v1',
          assignmentDisabled: true,
          alreadyAssigned: false,
          assignedVersionNumber: null,
          appliedIntakeYears: [2025],
        },
        {
          activeVersionId: 'v2',
          assignmentDisabled: false,
          alreadyAssigned: false,
          assignedVersionNumber: null,
        },
        {
          activeVersionId: 'v3',
          assignmentDisabled: true,
          alreadyAssigned: true,
          assignedVersionNumber: '1.0',
        },
      ]);
    });

    it('skips the exact disabled pair even in its original semester without changing status or events', async () => {
      programVersion.findMany.mockResolvedValue([version]);
      cohortVersion.findMany.mockResolvedValue([disabled]);
      await expect(
        service.bulkAssignCohortPrograms('k27', dto, COHORT_ASSIGNER),
      ).resolves.toEqual({ assigned: 0, skipped: 1 });
      expect(cohortVersion.createMany).not.toHaveBeenCalled();
      expect(cohortVersion.updateManyAndReturn).not.toHaveBeenCalled();
      expect(cohortVersionEvent.createMany).not.toHaveBeenCalled();
    });

    it('only inserts an eligible alternative when a disabled version is included in the same request', async () => {
      programVersion.findMany.mockResolvedValue([
        version,
        {
          ...version,
          id: 'v2',
          effectiveSemester: { startDate: current.startDate },
        },
      ]);
      cohortVersion.findMany.mockResolvedValue([disabled]);
      await expect(
        service.bulkAssignCohortPrograms(
          'k27',
          { ...dto, versionIds: ['v1', 'v2'] },
          COHORT_ASSIGNER,
        ),
      ).resolves.toEqual({ assigned: 1, skipped: 1 });
      expect(cohortVersion.createMany).toHaveBeenCalledWith({
        data: [
          { cohortId: 'k27', programVersionId: 'v2', fromSemesterId: 's1' },
        ],
        skipDuplicates: true,
      });
      expect(cohortVersion.updateManyAndReturn).not.toHaveBeenCalled();
      expect(cohortVersionEvent.createMany).not.toHaveBeenCalled();
    });

    it('skips disabled and alternative versions when the selected term is too early', async () => {
      cohortVersion.findMany.mockResolvedValue([disabled]);
      programVersion.findMany.mockResolvedValue([
        {
          ...version,
          effectiveSemester: { startDate: new Date('2027-01-19') },
        },
        {
          ...version,
          id: 'v2',
          effectiveSemester: { startDate: new Date('2027-01-19') },
        },
      ]);
      await expect(
        service.bulkAssignCohortPrograms(
          'k27',
          { ...dto, versionIds: ['v1', 'v2'] },
          COHORT_ASSIGNER,
        ),
      ).resolves.toEqual({ assigned: 0, skipped: 2 });
      expect(cohortVersion.createMany).not.toHaveBeenCalled();
      expect(cohortVersion.updateManyAndReturn).not.toHaveBeenCalled();
      expect(cohortVersionEvent.createMany).not.toHaveBeenCalled();
    });

    it('claims a program once even when a batch contains two candidates', async () => {
      programVersion.findMany.mockResolvedValue([
        version,
        { ...version, id: 'v2' },
      ]);
      await expect(
        service.bulkAssignCohortPrograms(
          'k27',
          { ...dto, versionIds: ['v1', 'v2'] },
          COHORT_ASSIGNER,
        ),
      ).resolves.toEqual({ assigned: 1, skipped: 1 });
      expect(cohortVersion.createMany.mock.calls[0][0].data).toHaveLength(1);
    });

    it('does not restore into another semester or over an enabled timeline', async () => {
      programVersion.findMany.mockResolvedValue([version]);
      for (const existing of [
        [{ ...disabled, fromSemesterId: 'other' }],
        [
          disabled,
          { ...disabled, programVersionId: 'older', disabledAt: null },
        ],
      ]) {
        cohortVersion.findMany.mockResolvedValue(existing);
        await expect(
          service.bulkAssignCohortPrograms('k27', dto, COHORT_ASSIGNER),
        ).resolves.toEqual({ assigned: 0, skipped: 1 });
      }
      expect(cohortVersion.createMany).not.toHaveBeenCalled();
      expect(cohortVersion.updateManyAndReturn).not.toHaveBeenCalled();
      expect(cohortVersionEvent.createMany).not.toHaveBeenCalled();
    });

    it('ignores a disabled link to a different version', async () => {
      programVersion.findMany.mockResolvedValue([version]);
      cohortVersion.findMany.mockResolvedValue([
        { ...disabled, programVersionId: 'older' },
      ]);
      await expect(
        service.bulkAssignCohortPrograms('k27', dto, COHORT_ASSIGNER),
      ).resolves.toEqual({ assigned: 1, skipped: 0 });
      expect(cohortVersion.createMany).toHaveBeenCalledTimes(1);
      expect(cohortVersion.updateManyAndReturn).not.toHaveBeenCalled();
      expect(cohortVersionEvent.createMany).not.toHaveBeenCalled();
    });

    it('selects ACTIVE and PENDING uncorrected versions of ACTIVE programs, excluding request working copies', async () => {
      programVersion.findMany.mockResolvedValue([version]);
      await expect(
        service.bulkAssignCohortPrograms('k27', dto, COHORT_ASSIGNER),
      ).resolves.toEqual({ assigned: 1, skipped: 0 });
      expect(programVersion.findMany.mock.calls.at(-1)?.[0].where).toEqual({
        id: { in: ['v1'] },
        sourceRequestId: null,
        status: {
          in: [ProgramVersionStatus.ACTIVE, ProgramVersionStatus.PENDING],
        },
        correctedBy: null,
        program: { status: ProgramStatus.ACTIVE },
      });
    });

    it('includes PENDING versions in preview candidateVersions sorted newest-effective first', async () => {
      cohort.findUnique.mockResolvedValue({ id: 'k27', cohortCode: 'K2027' });
      programVersion.findMany.mockResolvedValue([
        {
          id: 'v5',
          programId: 'p1',
          programName: 'CNTT-KS-DT',
          versionNumber: '5.0',
          status: ProgramVersionStatus.ACTIVE,
          decisionNumber: 'QD-5',
          publishedAt: new Date('2026-08-01T00:00:00.000Z'),
          createdAt: new Date('2026-08-01T00:00:00.000Z'),
          effectiveSemester: {
            semesterCode: '2710',
            startDate: new Date('2027-08-02T00:00:00.000Z'),
          },
          program: {
            id: 'p1',
            facultyId: 'f1',
            programCode: 'CNTT-KS-DT',
            faculty: { unitName: 'Khoa CNTT' },
          },
        },
        {
          id: 'v6',
          programId: 'p1',
          programName: 'CNTT-KS-DT',
          versionNumber: '6.0',
          status: ProgramVersionStatus.PENDING,
          decisionNumber: 'QD-6',
          publishedAt: new Date('2026-12-28T00:00:00.000Z'),
          createdAt: new Date('2026-12-28T00:00:00.000Z'),
          effectiveSemester: {
            semesterCode: '2720',
            startDate: new Date('2028-01-10T00:00:00.000Z'),
          },
          program: {
            id: 'p1',
            facultyId: 'f1',
            programCode: 'CNTT-KS-DT',
            faculty: { unitName: 'Khoa CNTT' },
          },
        },
      ]);
      cohortVersion.findMany.mockResolvedValue([]);

      const preview = await service.listCohortActivePrograms(
        'k27',
        COHORT_ASSIGNER,
      );
      expect(preview).toHaveLength(1);
      expect(preview[0]).toMatchObject({
        programCode: 'CNTT-KS-DT',
        activeVersionId: 'v6',
        versionNumber: '6.0',
        versionStatus: ProgramVersionStatus.PENDING,
      });
      expect(preview[0]!.candidateVersions?.map((c) => c.versionId)).toEqual([
        'v6',
        'v5',
      ]);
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

    it('preserves a prior assignment of a different version even when the requested start is later', async () => {
      programVersion.findMany.mockResolvedValue([version]);
      cohortVersion.findMany.mockResolvedValue([
        {
          programVersionId: 'older',
          programVersion: { programId: 'p1' },
          fromSemester: { startDate: new Date('2025-09-01T00:00:00.000Z') },
        },
      ]);
      await expect(
        service.bulkAssignCohortPrograms('k27', dto, COHORT_ASSIGNER),
      ).resolves.toEqual({ assigned: 0, skipped: 1 });
      expect(cohortVersion.createMany).not.toHaveBeenCalled();
    });

    it('skips ineligible version ids without creating assignments', async () => {
      programVersion.findMany.mockResolvedValue([]);
      await expect(
        service.bulkAssignCohortPrograms('k27', dto, COHORT_ASSIGNER),
      ).resolves.toEqual({ assigned: 0, skipped: 1 });
      expect(cohortVersion.createMany).not.toHaveBeenCalled();
    });

    it('enforces PROGRAM_VIEW scope consistently across bulk preview and bulk apply (P1-6)', async () => {
      const assignWithoutView = new AccessContext('u', [
        {
          assignmentId: null,
          roleId: 'r',
          roleCode: 'R_CUSTOM',
          roleName: 'Custom',
          scopeSource: ScopeSource.NONE,
          scopeType: ScopeType.SYSTEM,
          scopeUnit: null,
          scope: { all: true },
          permissions: new Map([
            [
              PERMISSIONS.VERSION_ASSIGN_COHORT,
              { mode: 'DIRECT', scope: 'ALL' },
            ],
          ]),
        },
      ]);
      await expect(
        service.listCohortActivePrograms('k27', assignWithoutView),
      ).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
      await expect(
        service.bulkAssignCohortPrograms('k27', dto, assignWithoutView),
      ).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });

      const scopedAssigner = new AccessContext('u', [
        {
          assignmentId: null,
          roleId: 'r',
          roleCode: 'R_SCOPED',
          roleName: 'Scoped',
          scopeSource: ScopeSource.NONE,
          scopeType: ScopeType.UNIT,
          scopeUnit: null,
          scope: {
            all: false,
            orgUnitIds: new Set(['f1']),
            subjectGroupIds: new Set(),
            programIds: new Set(),
            studentIds: new Set(),
          },
          permissions: new Map([
            [
              PERMISSIONS.VERSION_ASSIGN_COHORT,
              { mode: 'DIRECT', scope: 'ALL' },
            ],
            [PERMISSIONS.PROGRAM_VIEW, { mode: 'DIRECT', scope: 'SCOPED' }],
          ]),
        },
      ]);
      programVersion.findMany.mockResolvedValueOnce([
        {
          ...version,
          id: 'v1',
          programId: 'p1',
          versionNumber: '1.0',
          program: {
            id: 'p1',
            facultyId: 'f1',
            programCode: 'CNTT',
            faculty: { unitName: 'CNTT' },
          },
        },
        {
          ...version,
          id: 'v2',
          programId: 'p2',
          versionNumber: '1.0',
          program: {
            id: 'p2',
            facultyId: 'f2',
            programCode: 'CK',
            faculty: { unitName: 'Cơ khí' },
          },
        },
      ]);
      const preview = await service.listCohortActivePrograms(
        'k27',
        scopedAssigner,
      );
      expect(preview.map((item) => item.programId)).toEqual(['p1']);

      programVersion.findMany.mockResolvedValue([
        {
          ...version,
          id: 'v2',
          programId: 'p2',
          program: { id: 'p2', facultyId: 'f2' },
        },
      ]);
      await expect(
        service.bulkAssignCohortPrograms(
          'k27',
          { fromSemesterId: 's1', versionIds: ['v2'] },
          scopedAssigner,
        ),
      ).rejects.toMatchObject({ code: 'OUT_OF_SCOPE' });
      expect(cohortVersion.createMany).not.toHaveBeenCalled();
    });
  });
});

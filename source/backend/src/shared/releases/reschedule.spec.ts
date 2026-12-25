import { describe, expect, it, vi } from 'vitest';
import type { Prisma } from '../../generated/prisma/client.js';
import type { VersionActivator } from './version.activator.js';
import { reschedule } from './reschedule.js';

const earlier = new Date('2000-01-01');
const future = new Date('2099-01-01');
const dto = { effectiveSemesterId: 'a', reason: 'Đổi lịch' };
const single = { versionId: 'v', programId: 'p' };
const group = { requestId: 'r' };
function setup() {
  const locks: string[] = [];
  const version = {
    id: 'v',
    programId: 'p',
    originRequestId: 'r',
    effectiveSemesterId: 'z',
    correctionOfId: null,
  };
  const syllabus = { id: 's', courseId: 'c', effectiveSemesterId: 'z' };
  const tx = {
    $queryRaw: vi.fn((sql: TemplateStringsArray, id: string) =>
      locks.push(
        sql[0].includes('"Semester"')
          ? id
          : sql[0].split('FROM "')[1].split('"')[0],
      ),
    ),
    $executeRaw: vi.fn(() => locks.push('graph')),
    programVersion: {
      findMany: vi.fn().mockResolvedValue([version]),
      findUniqueOrThrow: vi
        .fn()
        .mockResolvedValue({ previousVersion: null, nextVersions: [] }),
      findFirst: vi.fn().mockResolvedValue(null),
      update: vi.fn(),
    },
    syllabus: { findMany: vi.fn().mockResolvedValue([]), update: vi.fn() },
    changeRequest: {
      findUnique: vi.fn().mockResolvedValue({ status: 'APPROVED' }),
      findUniqueOrThrow: vi
        .fn()
        .mockResolvedValue({ id: 'r', requestType: 'SYLLABUS_CONTENT' }),
      update: vi.fn(),
    },
    changeItem: { count: vi.fn().mockResolvedValue(0) },
    semester: {
      findUnique: vi.fn().mockResolvedValue({ id: 'a', startDate: future }),
    },
    cohortVersion: {
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue(null),
      update: vi.fn().mockResolvedValue({ statusRevision: 2 }),
    },
    cohort: {
      findMany: vi.fn().mockResolvedValue([{ id: 'k', intakeYear: 2099 }]),
    },
    cohortVersionEvent: { createMany: vi.fn() },
    curriculumItem: { findMany: vi.fn().mockResolvedValue([]) },
  };
  const activator = { activate: vi.fn(), activateSyllabus: vi.fn() };
  const run = (
    target: typeof single | typeof group = single,
    extra: object = {},
  ) =>
    reschedule(
      tx as unknown as Prisma.TransactionClient,
      target,
      { ...dto, ...extra },
      'office',
      activator as unknown as VersionActivator,
    );
  return { tx, version, syllabus, activator, run, locks };
}
describe('reschedule', () => {
  it('locks semesters in order before request, graph and program and audits a moved cohort', async () => {
    const { tx, run, locks, activator } = setup();
    tx.cohortVersion.findMany.mockResolvedValue([
      {
        id: 'link',
        programVersionId: 'v',
        fromSemesterId: 'z',
        cohortId: 'k',
        statusRevision: 0,
      },
    ]);
    await run();
    expect(locks.slice(0, 5)).toEqual([
      'a',
      'z',
      'ChangeRequest',
      'graph',
      'Program',
    ]);
    expect(tx.cohortVersionEvent.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          assignmentId: 'link',
          fromSemesterId: 'z',
          actorId: 'office',
          revision: 1,
          action: 'DISABLE',
        }),
        expect.objectContaining({
          assignmentId: 'link',
          fromSemesterId: 'a',
          actorId: 'office',
          revision: 2,
          action: 'RESTORE',
        }),
      ],
    });
    expect(activator.activate).not.toHaveBeenCalled();
  });
  it('preserves a correction reason and skips optional movement', async () => {
    const { tx, run, version } = setup();
    tx.programVersion.findMany.mockResolvedValue([
      { ...version, correctionOfId: 'old' },
    ]);
    await run(single, { moveCohorts: false });
    expect(tx.programVersion.update.mock.calls[0][0].data).toEqual({
      effectiveSemesterId: 'a',
    });
    expect(tx.cohortVersion.findMany).not.toHaveBeenCalled();
  });
  it('rejects a date before the base and a concurrent change of semester', async () => {
    const { tx, run, version } = setup();
    tx.programVersion.findUniqueOrThrow.mockResolvedValueOnce({
      previousVersion: {
        effectiveSemester: { startDate: new Date('2100-01-01') },
      },
      nextVersions: [],
    });
    await expect(run()).rejects.toMatchObject({
      code: 'EFFECTIVE_BEFORE_BASE',
    });
    tx.programVersion.findMany
      .mockResolvedValueOnce([version])
      .mockResolvedValueOnce([{ ...version, effectiveSemesterId: 'b' }]);
    await expect(run()).rejects.toMatchObject({
      code: 'APPROVAL_PREVIEW_CHANGED',
    });
    expect(tx.programVersion.update).not.toHaveBeenCalled();
  });
  it('blocks a collision and an intake after the new start', async () => {
    const { tx, run } = setup();
    tx.cohortVersion.findMany.mockResolvedValue([
      { id: 'link', programVersionId: 'v', fromSemesterId: 'z', cohortId: 'k' },
    ]);
    tx.cohortVersion.findFirst.mockResolvedValue({ id: 'other' });
    await expect(run()).rejects.toMatchObject({
      code: 'ASSIGNMENT_START_CONFLICT',
    });
    tx.cohort.findMany.mockResolvedValue([{ id: 'k', intakeYear: 2100 }]);
    await expect(run()).rejects.toMatchObject({ code: 'BEFORE_COHORT_INTAKE' });
    expect(tx.cohortVersion.update).not.toHaveBeenCalled();
  });
  it.each([single, group])(
    'requires confirmation and never overrides a grading diff %j',
    async (target) => {
      const { tx, run } = setup();
      tx.semester.findUnique.mockResolvedValue({ id: 'a', startDate: earlier });
      await expect(run(target)).rejects.toMatchObject({
        code: 'SEMESTER_ALREADY_STARTED',
      });
      tx.changeItem.count.mockResolvedValue(1);
      await expect(
        run(target, { allowPastSemester: true }),
      ).rejects.toMatchObject({ code: 'SEMESTER_ALREADY_STARTED' });
      expect(tx.programVersion.update).not.toHaveBeenCalled();
    },
  );
  it.each([
    ['2098-09-01', 'z'],
    ['2100-01-01', 'a'],
  ])(
    'keeps a shared syllabus at the earliest program start with sibling %s',
    async (date, expected) => {
      const { tx, syllabus, run } = setup();
      tx.syllabus.findMany.mockResolvedValue([syllabus]);
      tx.programVersion.findFirst.mockResolvedValue({
        effectiveSemesterId: 'z',
      });
      tx.semester.findUnique
        .mockResolvedValueOnce({ id: 'a', startDate: future })
        .mockResolvedValueOnce({ id: 'z', startDate: new Date(date) });
      await run();
      expect(tx.changeRequest.update).not.toHaveBeenCalled();
      expect(tx.syllabus.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { effectiveSemesterId: expected } }),
      );
    },
  );
  it('refuses a non-pending version or a closed decision under lock', async () => {
    const { tx, run } = setup();
    tx.programVersion.findMany.mockResolvedValueOnce([]);
    await expect(run()).rejects.toMatchObject({ code: 'RELEASE_NOT_PENDING' });
    tx.changeRequest.findUnique.mockResolvedValue({ status: 'EFFECTIVE' });
    await expect(run(group)).rejects.toMatchObject({
      code: 'RELEASE_NOT_PENDING',
    });
    expect(tx.programVersion.update).not.toHaveBeenCalled();
  });
  it.each([0, 2])(
    'activates the revision and all %i pending versions in the same transaction',
    async (count) => {
      const { tx, version, syllabus, run, activator } = setup();
      tx.programVersion.findMany.mockResolvedValue(
        Array.from({ length: count }, (_, i) => ({
          ...version,
          id: 'v' + i,
          programId: 'p' + i,
        })),
      );
      tx.semester.findUnique.mockResolvedValue({ id: 'a', startDate: earlier });
      tx.syllabus.findMany.mockResolvedValue([syllabus]);
      await run(group, { allowPastSemester: true });
      expect(activator.activate).toHaveBeenCalledTimes(count);
      expect(tx.syllabus.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { effectiveSemesterId: 'a' } }),
      );
      expect(tx.changeRequest.update).toHaveBeenCalledWith({
        where: { id: 'r' },
        data: { effectiveSemesterId: 'a', pastSemesterAllowed: true },
      });
      expect(activator.activateSyllabus).toHaveBeenCalledWith(
        tx,
        's',
        expect.any(Date),
      );
    },
  );

  it('blocks rescheduling an initial version earlier than any pinned syllabus effectiveSemester (P1-3)', async () => {
    const { tx, version, run } = setup();
    tx.programVersion.findMany.mockResolvedValue([
      { ...version, originRequestId: null },
    ]);
    tx.semester.findUnique.mockResolvedValue({
      id: 'a',
      startDate: new Date('2026-01-01T00:00:00.000Z'),
    });
    tx.curriculumItem.findMany.mockResolvedValue([
      {
        syllabus: {
          id: 'syl-from-hk2',
          effectiveSemester: {
            startDate: new Date('2026-08-01T00:00:00.000Z'),
          },
        },
      },
    ]);

    await expect(
      run(single, { allowPastSemester: true }),
    ).rejects.toMatchObject({ code: 'EFFECTIVE_BEFORE_BASE' });
    expect(tx.programVersion.update).not.toHaveBeenCalled();
  });

  it('walks correctionOfId chain so a corrected V1 cannot jump past V2 (P1-4)', async () => {
    const { tx, version, run } = setup();
    tx.programVersion.findMany.mockResolvedValue([
      { ...version, id: 'v1-prime', correctionOfId: 'v1' },
    ]);
    tx.semester.findUnique.mockResolvedValue({
      id: 'hk4',
      startDate: new Date('2099-09-01T00:00:00.000Z'),
    });
    tx.programVersion.findUniqueOrThrow
      .mockResolvedValueOnce({
        correctionOfId: 'v1',
        previousVersion: {
          effectiveSemester: {
            startDate: new Date('2099-01-01T00:00:00.000Z'),
          },
        },
        nextVersions: [],
      })
      .mockResolvedValueOnce({
        correctionOfId: null,
        previousVersion: null,
        nextVersions: [
          {
            id: 'v1-prime',
            effectiveSemester: {
              startDate: new Date('2099-01-01T00:00:00.000Z'),
            },
          },
          {
            id: 'v2',
            effectiveSemester: {
              startDate: new Date('2099-05-01T00:00:00.000Z'),
            },
          },
        ],
      });

    await expect(run({ versionId: 'v1-prime', programId: 'p' })).rejects.toMatchObject({
      code: 'EFFECTIVE_BEFORE_BASE',
    });
    expect(tx.programVersion.update).not.toHaveBeenCalled();
  });
});

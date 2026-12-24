import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  ChangeRequestType,
  Prisma,
} from '../../generated/prisma/client.js';
import type { ApprovalRecorder } from '../change-requests/approval-recorder.js';
import type { RequestNotifier } from '../change-requests/request-notifier.js';
import {
  syncActiveProgramMajor,
  VersionActivator,
} from './version.activator.js';

const TODAY = new Date('2026-10-19T00:00:00.000Z');
const PAST = new Date('2026-09-07T00:00:00.000Z');
const FUTURE = new Date('2027-01-18T00:00:00.000Z');

function setup() {
  const calls: string[] = [];
  const version = {
    id: 'v2',
    programId: 'p1',
    majorCode: 'M02',
    previousVersionId: null as string | null,
    originRequest: { requestType: 'CURRICULUM' as ChangeRequestType },
    versionNumber: '2.0',
    correctionOfId: null as string | null,
    status: 'PENDING',
    effectiveSemesterId: 'sem',
    originRequestId: 'req',
    publishedById: 'office',
  };
  const db = {
    syllabus: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
      findUniqueOrThrow: vi.fn(),
      findFirst: vi.fn(),
      updateMany: vi.fn(),
      update: vi.fn(),
    },
    major: { findUnique: vi.fn().mockResolvedValue({ id: 'm2' }) },
    program: { update: vi.fn().mockResolvedValue({}) },
    programVersion: {
      findUnique: vi.fn().mockResolvedValue(null),
      findFirst: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
      findUniqueOrThrow: vi.fn((args: { select?: unknown }) =>
        Promise.resolve(
          args.select
            ? {
                effectiveSemesterId: version.effectiveSemesterId,
                status: version.status,
                originRequest: version.originRequest,
              }
            : version,
        ),
      ),
      updateMany: vi.fn((args: { data: { status: string } }) => {
        calls.push(`updateMany:${args.data.status}`);
        return Promise.resolve({ count: 1 });
      }),
      count: vi.fn().mockResolvedValue(0),
    },
    semester: {
      findUniqueOrThrow: vi.fn().mockResolvedValue({ startDate: PAST }),
    },
    changeRequest: {
      updateMany: vi.fn(() => {
        calls.push('claim-request');
        return Promise.resolve({ count: 1 });
      }),
      findUniqueOrThrow: vi.fn().mockResolvedValue({
        id: 'req',
        requestCode: 'DX-1',
        createdById: 'creator',
      }),
    },
    $queryRaw: vi.fn(() => {
      calls.push('lock');
      return Promise.resolve([]);
    }),
  };
  const recorder = {
    close: vi.fn(() => {
      calls.push('close');
      return Promise.resolve();
    }),
  };
  const notifier = {
    effective: vi.fn(() => {
      calls.push('notify');
      return Promise.resolve();
    }),
  };
  const activator = new VersionActivator(
    recorder as unknown as ApprovalRecorder,
    notifier as unknown as RequestNotifier,
  );
  return {
    db,
    version,
    calls,
    recorder,
    notifier,
    activator,
    tx: db as unknown as Prisma.TransactionClient,
  };
}

describe('VersionActivator', () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => {
    s = setup();
  });

  const active = (
    versionNumber: string,
    startDate: Date | null,
    correctionOfId: string | null = null,
  ) => ({
    id: 'current',
    versionNumber,
    status: 'ACTIVE',
    correctionOfId,
    effectiveSemester: { startDate },
  });

  it.each(['PENDING', 'HISTORICAL', 'ACTIVE'] as const)(
    'syncs a direct PROGRAM_INFO promotion only if ACTIVE (got %s)',
    async (status) => {
      await syncActiveProgramMajor(
        s.tx,
        { ...s.version, status },
        'PROGRAM_INFO',
      );
      expect(s.db.program.update).toHaveBeenCalledTimes(
        status === 'ACTIVE' ? 1 : 0,
      );
      expect(s.db.major.findUnique).toHaveBeenCalledTimes(
        status === 'ACTIVE' ? 1 : 0,
      );
    },
  );

  it('changes the major exactly once when PROGRAM_INFO becomes due', async () => {
    s.version.originRequest.requestType = 'PROGRAM_INFO';
    s.db.semester.findUniqueOrThrow.mockResolvedValue({ startDate: FUTURE });
    expect(await s.activator.activate(s.tx, 'v2', TODAY)).toBe(false);
    expect(s.db.major.findUnique).not.toHaveBeenCalled();
    expect(await s.activator.activate(s.tx, 'v2', FUTURE)).toBe(true);
    s.version.status = 'ACTIVE';
    expect(await s.activator.activate(s.tx, 'v2', FUTURE)).toBe(false);
    expect(s.db.major.findUnique).toHaveBeenCalledExactlyOnceWith({
      where: { majorCode: 'M02' },
      select: { id: true },
    });
    expect(s.db.program.update).toHaveBeenCalledExactlyOnceWith({
      where: { id: 'p1' },
      data: { majorId: 'm2' },
    });
    expect(s.db.program.update).toHaveBeenCalledAfter(
      s.db.programVersion.updateMany,
    );
    expect(s.db.program.update).toHaveBeenCalledBefore(s.recorder.close);
  });

  it.each([null, {}])(
    'preserves the major without a mapped ID (%j)',
    async (match) => {
      s.version.originRequest.requestType = 'PROGRAM_INFO';
      s.db.major.findUnique.mockResolvedValue(match);
      expect(await s.activator.activate(s.tx, 'v2', TODAY)).toBe(true);
      expect(s.db.program.update).not.toHaveBeenCalled();
      expect(s.recorder.close).toHaveBeenCalledTimes(1);
    },
  );

  it('inherits a skipped PROGRAM_INFO through pending copies only', async () => {
    s.version.originRequest.requestType = 'SYLLABUS_CONTENT';
    s.version.previousVersionId = 'v1';
    s.db.programVersion.findUnique
      .mockResolvedValueOnce({
        previousVersionId: 'v0',
        originRequest: { requestType: 'GRADING_FORMULA' },
      })
      .mockResolvedValueOnce({
        previousVersionId: null,
        originRequest: { requestType: 'PROGRAM_INFO' },
      });
    await s.activator.activate(s.tx, 'v2', TODAY);
    expect(
      s.db.programVersion.findUnique.mock.calls.map(([query]) => query.where),
    ).toEqual(
      ['v1', 'v0'].map((id) => ({
        id,
        programId: 'p1',
        majorCode: 'M02',
        OR: [
          { status: 'PENDING' },
          { status: 'HISTORICAL', correctedBy: { status: { not: 'DRAFT' } } },
        ],
      })),
    );
    expect(s.db.program.update).toHaveBeenCalledExactlyOnceWith({
      where: { id: 'p1' },
      data: { majorId: 'm2' },
    });
  });

  it('does not rebind an unrelated release from its snapshot alone', async () => {
    s.version.previousVersionId = 'v1';
    await s.activator.activate(s.tx, 'v2', TODAY);
    expect(s.db.major.findUnique).not.toHaveBeenCalled();
    expect(s.db.program.update).not.toHaveBeenCalled();
  });

  it.each(['M02', 'M01'])(
    'checks the actual major of a corrected version without a request (%s)',
    async (previousCode) => {
      s.version.originRequestId = null as never;
      s.version.correctionOfId = 'fixed';
      s.db.programVersion.findUnique.mockResolvedValueOnce({
        majorCode: previousCode,
        previousVersionId: null,
        correctionOfId: null,
        originRequest: null,
      });
      await s.activator.activate(s.tx, 'v2', TODAY);
      expect(s.db.programVersion.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'fixed', programId: 'p1', status: 'HISTORICAL' },
        }),
      );
      expect(s.db.program.update).toHaveBeenCalledTimes(
        previousCode === 'M02' ? 0 : 1,
      );
      expect(s.notifier.effective).not.toHaveBeenCalled();
    },
  );
  it('follows an explicit major correction even when a later pending syllabus revision activates first', async () => {
    s.version.originRequest.requestType = 'SYLLABUS_CONTENT';
    s.version.previousVersionId = 'correction';
    s.db.programVersion.findUnique
      .mockResolvedValueOnce({
        majorCode: 'M02',
        previousVersionId: 'v1',
        correctionOfId: 'v1',
        originRequest: null,
      })
      .mockResolvedValueOnce({
        majorCode: 'M01',
        previousVersionId: null,
        correctionOfId: null,
        originRequest: null,
      });
    await s.activator.activate(s.tx, 'v2', TODAY);
    expect(s.db.program.update).toHaveBeenCalledExactlyOnceWith({
      where: { id: 'p1' },
      data: { majorId: 'm2' },
    });
  });

  it('stops on a cycle of pending copies without a PROGRAM_INFO source', async () => {
    s.version.previousVersionId = 'v1';
    s.db.programVersion.findUnique.mockResolvedValue({
      previousVersionId: 'v2',
      originRequest: { requestType: 'SYLLABUS_CONTENT' },
    });
    await s.activator.activate(s.tx, 'v2', TODAY);
    expect(s.db.programVersion.findUnique).toHaveBeenCalledTimes(1);
    expect(s.db.major.findUnique).not.toHaveBeenCalled();
    expect(s.db.program.update).not.toHaveBeenCalled();
  });

  it.each([
    ['2.0', '3.0', TODAY],
    ['2.0', '3.0', PAST],
    ['1.9', '1.10', PAST],
    ['1.9', '1.10', null],
    ['1.11', '1.10', TODAY],
  ] as const)(
    'settles overdue %s directly into history behind %s starting %s',
    async (pending, current, start) => {
      s.version.versionNumber = pending;
      s.version.originRequest.requestType = 'PROGRAM_INFO';
      s.db.programVersion.findFirst.mockResolvedValue(active(current, start));
      expect(await s.activator.activate(s.tx, 'v2', TODAY)).toBe(true);
      expect(s.db.programVersion.updateMany).toHaveBeenCalledExactlyOnceWith({
        where: { id: 'v2', status: 'PENDING' },
        data: { status: 'HISTORICAL' },
      });
      expect(s.recorder.close).toHaveBeenCalledWith(s.tx, 'req', 'EFFECTIVE');
      expect(s.db.major.findUnique).not.toHaveBeenCalled();
      expect(s.db.program.update).not.toHaveBeenCalled();
      expect(s.notifier.effective).toHaveBeenCalledTimes(1);
      s.version.status = 'HISTORICAL';
      expect(await s.activator.activate(s.tx, 'v2', TODAY)).toBe(false);
      expect(s.recorder.close).toHaveBeenCalledTimes(1);
      expect(s.notifier.effective).toHaveBeenCalledTimes(1);
    },
  );

  it('activates 0.1 over a same-day legacy 0.1062010 frame reference instead of retiring 0.1 (P0-09)', async () => {
    s.version.versionNumber = '0.1';
    s.db.programVersion.findFirst.mockResolvedValue(active('0.1062010', PAST));

    expect(await s.activator.activate(s.tx, 'v2', TODAY)).toBe(true);
    expect(s.db.programVersion.updateMany).toHaveBeenNthCalledWith(1, {
      where: { programId: 'p1', status: 'ACTIVE' },
      data: { status: 'HISTORICAL' },
    });
    expect(s.db.programVersion.updateMany).toHaveBeenNthCalledWith(2, {
      where: { id: 'v2', status: 'PENDING' },
      data: { status: 'ACTIVE' },
    });
  });

  it('keeps the request open when a superseded version has pending siblings', async () => {
    s.db.programVersion.findFirst.mockResolvedValue(active('3.0', TODAY));
    s.db.programVersion.count.mockResolvedValue(1);
    await s.activator.activate(s.tx, 'v2', TODAY);
    expect(s.recorder.close).not.toHaveBeenCalled();
    expect(s.notifier.effective).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    'orders a chain of same-day corrections by the original edition (pending correction = %s)',
    async (pendingCorrection) => {
      s.version.versionNumber = pendingCorrection ? '1.12' : '1.10';
      s.version.originRequest.requestType = 'PROGRAM_INFO';
      s.version.correctionOfId = pendingCorrection ? 'fix' : null;
      s.db.programVersion.findFirst.mockResolvedValue(
        pendingCorrection ? active('1.10', PAST) : active('1.12', PAST, 'fix'),
      );
      s.db.programVersion.findMany.mockResolvedValue([
        {
          id: 'fix',
          status: 'HISTORICAL',
          versionNumber: '1.11',
          correctionOfId: 'original',
        },
        {
          id: 'original',
          status: 'HISTORICAL',
          versionNumber: '1.9',
          correctionOfId: null,
        },
      ]);
      await s.activator.activate(s.tx, 'v2', TODAY);
      expect(s.db.programVersion.updateMany).toHaveBeenLastCalledWith({
        where: { id: 'v2', status: 'PENDING' },
        data: { status: pendingCorrection ? 'HISTORICAL' : 'ACTIVE' },
      });
      expect(s.db.programVersion.updateMany).toHaveBeenCalledTimes(
        pendingCorrection ? 1 : 2,
      );
      expect(s.db.program.update).toHaveBeenCalledTimes(
        pendingCorrection ? 0 : 1,
      );
    },
  );

  it('does not settle an edition corrected while waiting for the program lock', async () => {
    s.db.programVersion.findUniqueOrThrow
      .mockResolvedValueOnce(s.version)
      .mockResolvedValueOnce({ ...s.version, status: 'HISTORICAL' });
    expect(await s.activator.activate(s.tx, 'v2', TODAY)).toBe(false);
    expect(s.db.programVersion.updateMany).not.toHaveBeenCalled();
    expect(s.recorder.close).not.toHaveBeenCalled();
  });

  it('retires the Active version, then activates, then closes the request once and tells its creator once', async () => {
    expect(await s.activator.activate(s.tx, 'v2', TODAY)).toBe(true);

    expect(s.calls).toEqual([
      'lock',
      'claim-request',
      'lock',
      'updateMany:HISTORICAL',
      'updateMany:ACTIVE',
      'close',
      'notify',
    ]);
    expect(s.recorder.close).toHaveBeenCalledWith(s.tx, 'req', 'EFFECTIVE');
    expect(s.notifier.effective).toHaveBeenCalledWith(
      s.tx,
      expect.objectContaining({ id: 'req' }),
      'sem',
      'office',
    );
  });

  it('takes the semester, then the request, then the program lock (the order a date edit uses)', async () => {
    await s.activator.activate(s.tx, 'v2', TODAY);

    const order = s.calls.filter(
      (call) => call === 'lock' || call === 'claim-request',
    );
    expect(order).toEqual(['lock', 'claim-request', 'lock']);
  });

  it('does nothing before the semester starts, and nothing for a version that is no longer Pending', async () => {
    s.db.semester.findUniqueOrThrow.mockResolvedValue({ startDate: FUTURE });
    expect(await s.activator.activate(s.tx, 'v2', TODAY)).toBe(false);

    s.db.semester.findUniqueOrThrow.mockResolvedValue({ startDate: PAST });
    s.version.status = 'ACTIVE';
    expect(await s.activator.activate(s.tx, 'v2', TODAY)).toBe(false);

    expect(s.db.programVersion.updateMany).not.toHaveBeenCalled();
    expect(s.notifier.effective).not.toHaveBeenCalled();
  });

  it('is a no-op on the second run: Active is not Pending, so no demotion, no second notice (K-7)', async () => {
    await s.activator.activate(s.tx, 'v2', TODAY);
    s.version.status = 'ACTIVE';
    s.calls.length = 0;

    expect(await s.activator.activate(s.tx, 'v2', TODAY)).toBe(false);

    expect(s.calls).toEqual([]);
    expect(s.notifier.effective).toHaveBeenCalledTimes(1);
  });

  it('does not activate a version rescheduled while waiting for locks', async () => {
    s.db.programVersion.findUniqueOrThrow
      .mockResolvedValueOnce(s.version)
      .mockResolvedValueOnce({ ...s.version, effectiveSemesterId: 'later' });
    expect(await s.activator.activate(s.tx, 'v2', TODAY)).toBe(false);
    expect(s.db.programVersion.updateMany).not.toHaveBeenCalled();
  });

  it('keeps the request open for a pending syllabus', async () => {
    s.db.syllabus.count.mockResolvedValue(1);
    await s.activator.activate(s.tx, 'v2', TODAY);
    expect(s.recorder.close).not.toHaveBeenCalled();
  });
  it('publishes due sibling before closing the request', async () => {
    const row = {
      id: 's',
      courseId: 'c',
      effectiveSemesterId: 'sem',
      status: 'PENDING',
      revisionNumber: 2,
      effectiveSemester: { startDate: TODAY },
    };
    s.db.syllabus.findMany.mockResolvedValue([row]);
    s.db.syllabus.findUniqueOrThrow.mockResolvedValue(row);
    await s.activator.activate(s.tx, 'v2', TODAY);
    expect(s.db.syllabus.update).toHaveBeenCalledWith({
      where: { id: 's', status: 'PENDING' },
      data: { status: 'PUBLISHED' },
    });
    expect(s.recorder.close).toHaveBeenCalledAfter(s.db.syllabus.update);
  });
  it('activates a syllabus without versions once, only when due', async () => {
    const row = {
      id: 's',
      courseId: 'c',
      originRequestId: 'req',
      effectiveSemesterId: 'sem',
      status: 'PENDING',
      revisionNumber: 2,
      effectiveSemester: { startDate: TODAY },
    };
    s.db.syllabus.findUniqueOrThrow.mockResolvedValue(row);
    s.db.semester.findUniqueOrThrow.mockResolvedValue({ startDate: TODAY });
    expect(await s.activator.activateSyllabus(s.tx, 's', PAST)).toBe(false);
    expect(s.db.syllabus.updateMany).not.toHaveBeenCalled();
    expect(await s.activator.activateSyllabus(s.tx, 's', TODAY)).toBe(true);
    expect(s.db.syllabus.updateMany).toHaveBeenCalledBefore(
      s.db.syllabus.update,
    );
    row.status = 'PUBLISHED';
    expect(await s.activator.activateSyllabus(s.tx, 's', TODAY)).toBe(false);
    expect(s.notifier.effective).toHaveBeenCalledTimes(1);
  });
  it('leaves the request open while another of its versions still waits', async () => {
    s.db.programVersion.count.mockResolvedValue(1);

    expect(await s.activator.activate(s.tx, 'v2', TODAY)).toBe(true);

    expect(s.recorder.close).not.toHaveBeenCalled();
    expect(s.notifier.effective).not.toHaveBeenCalled();
  });

  it('does not close or notify a request that is no longer Approved (already Effective)', async () => {
    s.db.changeRequest.updateMany.mockResolvedValue({ count: 0 });

    expect(await s.activator.activate(s.tx, 'v2', TODAY)).toBe(true);

    expect(s.recorder.close).not.toHaveBeenCalled();
    expect(s.notifier.effective).not.toHaveBeenCalled();
  });

  it('activates a version released without a request and sends nothing', async () => {
    s.version.originRequestId = null as never;
    s.version.previousVersionId = 'v1';

    expect(await s.activator.activate(s.tx, 'v2', TODAY)).toBe(true);

    expect(s.db.changeRequest.updateMany).not.toHaveBeenCalled();
    expect(s.db.programVersion.findUnique).not.toHaveBeenCalled();
    expect(s.db.program.update).not.toHaveBeenCalled();
    expect(s.notifier.effective).not.toHaveBeenCalled();
  });

  it('rolls back when a racing writer already moved the version (the conditional write finds nothing)', async () => {
    s.version.originRequest.requestType = 'PROGRAM_INFO';
    s.db.programVersion.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });

    await expect(s.activator.activate(s.tx, 'v2', TODAY)).rejects.toMatchObject(
      {
        code: 'REQUEST_STATE_CHANGED',
      },
    );
    expect(s.notifier.effective).not.toHaveBeenCalled();
    expect(s.db.program.update).not.toHaveBeenCalled();
  });
});

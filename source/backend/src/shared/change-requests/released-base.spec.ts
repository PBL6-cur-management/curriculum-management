import { describe, expect, it, vi } from 'vitest';
import type { Prisma } from '../../generated/prisma/client.js';
import { newestReleasedVersion } from './released-base.js';
import { StaleChecker } from './stale-checker.js';

const subject = {
  id: 'request',
  requestType: 'CURRICULUM',
  targetType: 'PROGRAM',
  programId: 'program',
  courseId: null,
} as const;

function setup(baseVersionId: string, candidates: string[]) {
  const findMany = vi.fn().mockResolvedValue(
    candidates.map((versionNumber, i) => ({
      ...edition(versionNumber, i === 0 ? 'ACTIVE' : 'PENDING', '2026-09-01'),
      createdAt: new Date(2026, 1, candidates.length - i),
    })),
  );
  const db = {
    programVersion: {
      findMany,
      findUniqueOrThrow: vi.fn().mockResolvedValue({ baseVersionId }),
    },
  } as unknown as Prisma.TransactionClient;
  return { db, findMany };
}

function edition(
  versionNumber: string,
  status: 'ACTIVE' | 'PENDING' | 'HISTORICAL',
  start: string | null,
  correctionOfId: string | null = null,
) {
  return {
    id: versionNumber,
    programId: subject.programId,
    versionNumber,
    status,
    correctionOfId,
    effectiveSemester: { startDate: start ? new Date(start) : null },
  };
}

describe('newestReleasedVersion', () => {
  it('returns the sole active edition when nothing is pending', async () => {
    const { db } = setup('1.0', ['1.0']);
    expect((await newestReleasedVersion(db, 'program'))?.id).toBe('1.0');
  });

  it('limits bases to numbered current releases of the program, excluding historical corrections and working copies', async () => {
    const { db, findMany } = setup('1.9', ['1.9', '1.10']);
    expect((await newestReleasedVersion(db, 'program'))?.id).toBe('1.10');
    expect(findMany).toHaveBeenCalledWith({
      where: {
        programId: 'program',
        sourceRequestId: null,
        status: { in: ['ACTIVE', 'PENDING'] },
        versionNumber: { not: null },
      },
      include: { effectiveSemester: { select: { startDate: true } } },
    });
  });

  it.each(['1.1', '1.2'])(
    'keeps the pending base after a later correction to the previous semester (copy of %s)',
    async (copy) => {
      const { db, findMany } = setup(copy, []);
      findMany.mockResolvedValue([
        edition('1.2', 'ACTIVE', '2026-09-01', '1.0'),
        edition('1.1', 'PENDING', '2027-01-18'),
      ]);
      expect((await newestReleasedVersion(db, 'program'))?.id).toBe('1.1');
      expect(await new StaleChecker().isStale(db, subject)).toBe(
        copy !== '1.1',
      );
      expect(findMany).toHaveBeenCalledTimes(2);
    },
  );

  it('keeps a later active release ahead of overdue pending releases regardless of number or query order', async () => {
    const { db, findMany } = setup('1.1', []);
    const versions = [
      edition('2.0', 'PENDING', '2026-09-01'),
      edition('1.1', 'ACTIVE', '2027-01-18'),
      edition('1.9', 'PENDING', '2026-01-18'),
    ];
    for (const rows of [versions, versions.toReversed()]) {
      findMany.mockResolvedValue(rows);
      expect((await newestReleasedVersion(db, 'program'))?.id).toBe('1.1');
    }
  });

  it.each(['ACTIVE', 'PENDING'] as const)(
    'places a chain of same-day %s corrections at the original numeric position',
    async (status) => {
      const { db, findMany } = setup('1.10', []);
      const start = '2027-01-18';
      findMany
        .mockResolvedValueOnce([
          edition('1.12', status, start, '1.11'),
          edition('1.10', status === 'ACTIVE' ? 'PENDING' : 'ACTIVE', start),
        ])
        .mockResolvedValueOnce([
          edition('1.11', 'HISTORICAL', start, '1.9'),
          edition('1.9', 'HISTORICAL', start),
          edition('9.0', 'HISTORICAL', start),
        ]);
      expect((await newestReleasedVersion(db, 'program'))?.id).toBe('1.10');
      expect(findMany).toHaveBeenCalledTimes(2);
    },
  );

  it('returns the correction itself when its original is the newest edition', async () => {
    const { db, findMany } = setup('1.11', []);
    const start = '2027-01-18';
    findMany
      .mockResolvedValueOnce([
        edition('1.11', 'PENDING', start, '1.10'),
        edition('1.9', 'PENDING', start),
      ])
      .mockResolvedValueOnce([edition('1.10', 'HISTORICAL', start)]);
    expect((await newestReleasedVersion(db, 'program'))?.id).toBe('1.11');
  });

  it('uses numeric precedence when the active semester start is unknown, as activation does', async () => {
    const { db, findMany } = setup('1.10', []);
    findMany.mockResolvedValue([
      edition('1.10', 'ACTIVE', null),
      edition('1.9', 'PENDING', '2027-01-18'),
    ]);
    expect((await newestReleasedVersion(db, 'program'))?.id).toBe('1.10');
  });

  it('compares releases on the same ISO day by number, independent of the time', async () => {
    const { db, findMany } = setup('1.10', []);
    findMany.mockResolvedValue([
      edition('1.9', 'ACTIVE', '2027-01-18T11:00:00Z'),
      edition('1.10', 'PENDING', '2027-01-18T00:00:00Z'),
    ]);
    expect((await newestReleasedVersion(db, 'program'))?.id).toBe('1.10');
  });

  it('orders imported frames by effective day before comparing numbers', async () => {
    const { db, findMany } = setup('0.1', []);
    const reference = edition('0.1062010', 'ACTIVE', '2027-01-18');
    findMany
      .mockResolvedValueOnce([
        reference,
        edition('0.1', 'PENDING', '2026-09-01'),
      ])
      .mockResolvedValueOnce([
        reference,
        edition('0.1', 'PENDING', '2027-01-18'),
      ]);
    expect((await newestReleasedVersion(db, 'program'))?.id).toBe(reference.id);
    expect((await newestReleasedVersion(db, 'program'))?.id).toBe('0.1');
  });

  it('does not follow a correction outside its program when history is batched', async () => {
    const { db, findMany } = setup('1.12', []);
    const day = '2027-01-18';
    findMany
      .mockResolvedValueOnce([
        edition('1.12', 'PENDING', day, '1.0'),
        edition('1.10', 'ACTIVE', day),
      ])
      .mockResolvedValueOnce([
        { ...edition('1.0', 'HISTORICAL', day), programId: 'different' },
      ]);
    expect((await newestReleasedVersion(db, 'program'))?.id).toBe('1.12');
  });

  it.each([
    ['10.0', ['2.0', '10.0', '9.11'], false],
    ['9.11', ['2.0', '10.0', '9.11'], true],
    ['10.0', ['10.0', '9.11'], false],
    ['10.0', [], true],
  ] as const)(
    'checks staleness for base %s among %j',
    async (base, versions, stale) => {
      const { db } = setup(base, [...versions]);
      expect(await new StaleChecker().isStale(db, subject)).toBe(stale);
    },
  );

  it('returns null when there is no eligible release', async () => {
    const { db } = setup('1.0', []);
    expect(await newestReleasedVersion(db, 'program')).toBeNull();
  });
});

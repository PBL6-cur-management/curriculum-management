import { describe, expect, it, vi } from 'vitest';
import type { Prisma } from '../../generated/prisma/client.js';
import { newestVersionsContainingCourse } from './fan-out-targets.js';

const EARLY = '2026-09-01';
const LATE = '2027-01-18';

function edition(
  programId: string,
  versionNumber: string,
  status: 'ACTIVE' | 'PENDING' | 'HISTORICAL',
  start: string,
  matches: number,
  correctionOf: string | null = null,
) {
  return {
    id: `${programId}-${versionNumber}`,
    programId,
    program: { programCode: programId },
    versionNumber,
    status,
    correctionOfId: correctionOf && `${programId}-${correctionOf}`,
    effectiveSemester: { startDate: new Date(start) },
    _count: { curriculumItems: matches },
  };
}

function setup(
  rows: ReturnType<typeof edition>[],
  history: ReturnType<typeof edition>[] = [],
) {
  const findMany = vi
    .fn()
    .mockResolvedValueOnce(rows)
    .mockResolvedValueOnce(history);
  const db = {
    programVersion: { findMany },
  } as unknown as Prisma.TransactionClient;
  return { db, findMany };
}

describe('newestVersionsContainingCourse', () => {
  it('filters by course at program scope and counts matches on every eligible edition', async () => {
    const { db, findMany } = setup([]);
    expect(await newestVersionsContainingCourse(db, 'X')).toEqual([]);
    const eligible = {
      sourceRequestId: null,
      versionNumber: { not: null },
      status: { in: ['ACTIVE', 'PENDING'] },
    };
    expect(findMany).toHaveBeenCalledExactlyOnceWith({
      where: {
        ...eligible,
        program: {
          status: 'ACTIVE',
          versions: {
            some: { ...eligible, curriculumItems: { some: { courseId: 'X' } } },
          },
        },
      },
      include: {
        program: { select: { programCode: true } },
        effectiveSemester: { select: { startDate: true } },
        _count: { select: { curriculumItems: { where: { courseId: 'X' } } } },
      },
    });
  });

  it.each([true, false])(
    'does not restore X from a later correction of the active version (correction first = %s)',
    async (correctionFirst) => {
      const correction = edition('A', '1.2', 'ACTIVE', EARLY, 1, '1.0');
      const removal = edition('A', '1.1', 'PENDING', LATE, 0);
      const { db, findMany } = setup(
        correctionFirst ? [correction, removal] : [removal, correction],
      );
      expect(await newestVersionsContainingCourse(db, 'X')).toEqual([]);
      expect(findMany).toHaveBeenCalledTimes(1);
    },
  );

  it('selects one complete target per program in lock order, including newly added and repeated courses', async () => {
    const later = edition('Z', '1.1', 'PENDING', LATE, 2);
    const numeric = edition('A', '1.10', 'PENDING', LATE, 1);
    const { db } = setup([
      later,
      edition('Z', '1.2', 'ACTIVE', EARLY, 0, '1.0'),
      edition('B', '1.10', 'PENDING', LATE, 0),
      edition('B', '1.9', 'PENDING', LATE, 2),
      edition('A', '1.9', 'PENDING', LATE, 1),
      numeric,
    ]);
    expect(await newestVersionsContainingCourse(db, 'X')).toEqual([
      numeric,
      later,
    ]);
  });

  it('loads same-day correction ancestry in a single batch and never selects history as a target', async () => {
    const newest = edition('B', '1.3', 'PENDING', LATE, 2, '1.1');
    const { db, findMany } = setup(
      [
        edition('A', '1.3', 'PENDING', LATE, 1, '1.2'),
        edition('A', '1.1', 'PENDING', LATE, 0),
        edition('B', '1.4', 'PENDING', LATE, 0, '1.0'),
        newest,
        edition('C', '1.4', 'ACTIVE', EARLY, 1, '1.0'),
        edition('C', '1.1', 'PENDING', LATE, 0),
      ],
      [
        edition('A', '1.2', 'HISTORICAL', LATE, 1, '1.0'),
        edition('A', '1.0', 'HISTORICAL', LATE, 1),
        edition('B', '1.0', 'HISTORICAL', LATE, 1),
        edition('B', '1.1', 'HISTORICAL', LATE, 1),
      ],
    );
    expect(await newestVersionsContainingCourse(db, 'X')).toEqual([newest]);
    expect(findMany).toHaveBeenCalledTimes(2);
    expect(findMany.mock.calls[1][0].where).toEqual({
      programId: { in: ['A', 'B'] },
      status: 'HISTORICAL',
    });
  });
});

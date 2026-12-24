import { describe, expect, it, vi } from 'vitest';
import { SyllabusStatus } from '../../generated/prisma/client.js';
import { revisionForItems } from './revision-for-items.js';

interface Row {
  id: string;
  courseId: string;
  revisionNumber: number | null;
  status: SyllabusStatus;
  sourceRequestId?: string;
}

function prismaWith(
  rows: Row[],
  drafts: { id: string; courseId: string }[] = [],
) {
  const findMany = vi.fn(
    ({
      where,
    }: {
      where: {
        id?: { in: string[] };
        courseId?: { in: string[] };
        status?: { in: SyllabusStatus[] };
        sourceRequestId?: null;
      };
    }) =>
      Promise.resolve(
        rows.filter(
          (row) =>
            (!where.id || where.id.in.includes(row.id)) &&
            (!where.courseId || where.courseId.in.includes(row.courseId)) &&
            (!where.status || where.status.in.includes(row.status)) &&
            (where.sourceRequestId !== null || !row.sourceRequestId),
        ),
      ),
  );
  const findDrafts = vi.fn().mockResolvedValue(drafts);
  return {
    db: {
      syllabus: { findMany },
      curriculumItem: { findMany: findDrafts },
    } as never,
    findMany,
    findDrafts,
  };
}

const draft: Row = {
  id: 'd',
  courseId: 'c1',
  revisionNumber: 2,
  status: 'DRAFT',
};
const published: Row = {
  id: 'p',
  courseId: 'c1',
  revisionNumber: 1,
  status: 'PUBLISHED',
};
const historical: Row = {
  id: 'h',
  courseId: 'c1',
  revisionNumber: 0,
  status: 'HISTORICAL',
};

describe('revisionForItems', () => {
  it('resolves a pending pin without using it as a draft fallback', async () => {
    const { db } = prismaWith([published, { ...draft, status: 'PENDING' }]);
    const rows = await revisionForItems(
      db,
      [
        { id: 'i', courseId: 'c1', syllabusId: 'd' },
        { id: 'j', courseId: 'c1', syllabusId: null },
      ],
      'DRAFT',
    );
    expect(rows.get('i')?.status).toBe('PENDING');
    expect(rows.get('j')?.id).toBe('p');
  });
  it.each(['ACTIVE', 'PENDING', 'HISTORICAL'] as const)(
    'keeps an unpinned %s row empty even if a sibling track has a pin',
    async (status) => {
      const { db, findMany, findDrafts } = prismaWith([
        draft,
        published,
        historical,
      ]);
      const result = await revisionForItems(
        db,
        [
          { id: 'missing', courseId: 'c1', syllabusId: null },
          { id: 'pinned', courseId: 'c1', syllabusId: historical.id },
        ],
        status,
      );
      expect(result.get('missing')).toBeNull();
      expect(result.get('pinned')?.id).toBe(historical.id);
      expect(findDrafts).not.toHaveBeenCalled();
      expect(findMany).toHaveBeenCalledOnce();
      expect(findMany.mock.calls[0][0].where.id).toEqual({
        in: [historical.id],
      });
    },
  );

  it('checks draft ownership in the database when the caller does not supply a status', async () => {
    const { db, findMany } = prismaWith([]);
    const result = await revisionForItems(db, [
      { id: 'i1', courseId: 'c1', syllabusId: null },
    ]);
    expect(result.get('i1')).toBeNull();
    expect(findMany.mock.calls[0][0].where).toMatchObject({
      courseId: { in: ['c1'] },
      sourceRequestId: null,
      course: {
        curriculumItems: {
          some: {
            id: { in: ['i1'] },
            syllabusId: null,
            version: { status: 'DRAFT' },
          },
        },
      },
    });
  });

  it('does not transfer a draft preview to the same course in another version or a row whose course changed', async () => {
    const { db, findDrafts } = prismaWith(
      [draft, published],
      [
        { id: 'draft', courseId: 'c1' },
        { id: 'changed', courseId: 'c2' },
      ],
    );
    const items = ['old', 'draft', 'changed'].map((id) => ({
      id,
      courseId: 'c1',
      syllabusId: null,
    }));
    const result = await revisionForItems(db, items);
    expect(result.get('old')).toBeNull();
    expect(result.get('changed')).toBeNull();
    expect(result.get('draft')?.id).toBe(published.id);
    expect(findDrafts).toHaveBeenCalledWith({
      where: {
        id: { in: ['old', 'draft', 'changed'] },
        syllabusId: null,
        version: { status: 'DRAFT' },
      },
      select: { id: true, courseId: true },
    });
  });

  it('skips the course lookup when none of the repeated rows is a draft', async () => {
    const { db, findMany } = prismaWith([draft, published]);
    const result = await revisionForItems(db, [
      { id: 'one', courseId: 'c1', syllabusId: null },
      { id: 'two', courseId: 'c1', syllabusId: null },
    ]);
    expect([...result.values()]).toEqual([null, null]);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('allows the same syllabus preview for every track of an authorized draft', async () => {
    const { db } = prismaWith([draft, published]);
    const result = await revisionForItems(
      db,
      [
        { id: 'track-a', courseId: 'c1', syllabusId: null },
        { id: 'track-b', courseId: 'c1', syllabusId: null },
      ],
      'DRAFT',
    );
    expect(result.get('track-a')?.id).toBe(published.id);
    expect(result.get('track-b')?.id).toBe(published.id);
  });

  it.each([
    draft,
    { ...historical, courseId: 'wrong' },
    { ...historical, sourceRequestId: 'request' },
    { ...historical, revisionNumber: null },
  ])(
    'does not use invalid pin %j or fall back to a different revision',
    async (pin) => {
      const { db, findMany } = prismaWith([pin, published]);
      const result = await revisionForItems(
        db,
        [{ id: 'pinned', courseId: 'c1', syllabusId: pin.id }],
        'DRAFT',
      );
      expect(result.get('pinned')).toBeNull();
      expect(findMany).toHaveBeenCalledOnce();
    },
  );

  it('excludes request working copies and unrelated history from draft previews', async () => {
    const { db, findDrafts } = prismaWith([
      { ...draft, sourceRequestId: 'request' },
      historical,
    ]);
    const result = await revisionForItems(
      db,
      [{ id: 'i1', courseId: 'c1', syllabusId: null }],
      'DRAFT',
    );
    expect(result.get('i1')).toBeNull();
    expect(findDrafts).not.toHaveBeenCalled();
  });

  it('reads the Draft when nothing is published and the row is not pinned', async () => {
    const { db } = prismaWith([draft]);
    const result = await revisionForItems(db, [
      { id: 'i1', courseId: 'c1', syllabusId: null },
    ]);
    expect(result.get('i1')).toEqual({
      id: 'd',
      revisionNumber: 2,
      status: 'DRAFT',
    });
  });

  it('prefers the published revision over a Draft, whatever the row order', async () => {
    for (const rows of [
      [draft, published],
      [published, draft],
    ]) {
      const { db } = prismaWith(rows);
      const result = await revisionForItems(db, [
        { id: 'i1', courseId: 'c1', syllabusId: null },
      ]);
      expect(result.get('i1')?.id).toBe('p');
    }
  });

  it('keeps a pinned row on its revision even when it is historical and another is published', async () => {
    const { db } = prismaWith([published, historical]);
    const result = await revisionForItems(db, [
      { id: 'old', courseId: 'c1', syllabusId: 'h' },
      { id: 'new', courseId: 'c1', syllabusId: null },
    ]);
    expect(result.get('old')?.id).toBe('h');
    expect(result.get('new')?.id).toBe('p');
  });

  it('maps a row without any revision to null and skips queries for no rows', async () => {
    const { db, findMany } = prismaWith([]);
    expect(
      (
        await revisionForItems(db, [
          { id: 'i1', courseId: 'c1', syllabusId: null },
        ])
      ).get('i1'),
    ).toBeNull();
    findMany.mockClear();
    await revisionForItems(db, []);
    expect(findMany).not.toHaveBeenCalled();
  });
});

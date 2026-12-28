import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Prisma } from '../../generated/prisma/client.js';
import { SyllabusPublisher } from './syllabus.publisher.js';

const NOW = new Date('2026-10-19T03:00:00.000Z');
const COMPLETE = {
  courseDescription: '<p>Mô tả</p>',
  objectives: '<p>Mục tiêu</p>',
  failingScore: null,
  clos: [{ id: 'k1', cloCode: 'CLO1', sortOrder: 1 }],
  assessmentComponents: [
    {
      id: 'a1',
      componentCode: 'GK',
      weight: '100',
      isConditional: false,
      conditionThreshold: null,
      failingScore: null,
      mappings: [{ cloId: 'k1', cloWeight: null }],
    },
  ],
};

describe('SyllabusPublisher', () => {
  let calls: string[];
  let locked: string[];
  let rows: Record<string, Record<string, unknown>>;
  let syllabus: {
    findFirst: ReturnType<typeof vi.fn>;
    findMany: ReturnType<typeof vi.fn>;
    findUnique: ReturnType<typeof vi.fn>;
    findUniqueOrThrow: ReturnType<typeof vi.fn>;
    aggregate: ReturnType<typeof vi.fn>;
    updateMany: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  let tx: Prisma.TransactionClient;
  const publisher = new SyllabusPublisher();

  beforeEach(() => {
    calls = [];
    locked = [];
    rows = {};
    syllabus = {
      findFirst: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue({ sourceRequestId: null }),
      findUniqueOrThrow: vi.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(rows[where.id]),
      ),
      aggregate: vi.fn().mockResolvedValue({ _max: { revisionNumber: 2 } }),
      updateMany: vi.fn(() => calls.push('base:HISTORICAL')),
      update: vi.fn(
        (args: { where: { id: string }; data: { status?: string } }) => {
          calls.push(`${args.where.id}:${args.data.status}`);
          return Promise.resolve({ id: args.where.id, ...args.data });
        },
      ),
    };
    const $queryRaw = vi.fn((strings: TemplateStringsArray) => {
      locked.push(/FROM "(\w+)"/.exec(strings.join(''))![1]!);
      return Promise.resolve([]);
    });
    tx = { syllabus, $queryRaw } as unknown as Prisma.TransactionClient;
  });

  describe('publishDraftForFirstPin', () => {
    it('reuses a published revision and writes nothing (even without grade formula)', async () => {
      rows['pub'] = {
        id: 'pub',
        courseId: 'c1',
        ...COMPLETE,
        assessmentComponents: [],
      };
      syllabus.findMany.mockResolvedValueOnce([
        {
          id: 'pub',
          status: 'PUBLISHED',
          revisionNumber: 1,
          effectiveSemester: { startDate: new Date('2026-08-01T00:00:00.000Z') },
        },
      ]);

      expect(await publisher.publishDraftForFirstPin(tx, 'c1', NOW)).toBe(
        'pub',
      );
      expect(syllabus.update).not.toHaveBeenCalled();
    });

    it('picks a PENDING revision whose effectiveSemester <= target semester over an older PUBLISHED one (P1-2)', async () => {
      syllabus.findMany.mockResolvedValueOnce([
        {
          id: 'rev1',
          status: 'PUBLISHED',
          revisionNumber: 1,
          effectiveSemester: { startDate: new Date('2026-08-01T00:00:00.000Z') },
        },
        {
          id: 'rev2',
          status: 'PENDING',
          revisionNumber: 2,
          effectiveSemester: { startDate: new Date('2027-01-01T00:00:00.000Z') },
        },
      ]);

      expect(
        await publisher.publishDraftForFirstPin(
          tx,
          'c1',
          NOW,
          new Date('2027-08-01T00:00:00.000Z'),
        ),
      ).toBe('rev2');
      expect(syllabus.update).not.toHaveBeenCalled();

      // For an earlier semester (HK1), rev2 (HK2) is not yet effective, so rev1 wins
      syllabus.findMany.mockResolvedValueOnce([
        {
          id: 'rev1',
          status: 'PUBLISHED',
          revisionNumber: 1,
          effectiveSemester: { startDate: new Date('2026-08-01T00:00:00.000Z') },
        },
        {
          id: 'rev2',
          status: 'PENDING',
          revisionNumber: 2,
          effectiveSemester: { startDate: new Date('2027-01-01T00:00:00.000Z') },
        },
      ]);
      expect(
        await publisher.publishDraftForFirstPin(
          tx,
          'c1',
          NOW,
          new Date('2026-09-01T00:00:00.000Z'),
        ),
      ).toBe('rev1');
    });

    it('publishes an existing Draft with the publication time', async () => {
      rows['draft'] = { id: 'draft', courseId: 'c1', ...COMPLETE };
      syllabus.findMany.mockResolvedValueOnce([]);
      syllabus.findFirst.mockResolvedValueOnce(rows['draft']);

      expect(await publisher.publishDraftForFirstPin(tx, 'c1', NOW)).toBe(
        'draft',
      );
      expect(syllabus.update).toHaveBeenCalledWith({
        where: { id: 'draft' },
        data: { status: 'PUBLISHED', publishedAt: NOW },
      });
    });

    it('publishes an incomplete draft without blocking on syllabus completeness', async () => {
      syllabus.findMany.mockResolvedValueOnce([]);
      syllabus.findFirst.mockResolvedValueOnce({
        id: 'draft-partial',
        courseId: 'c1',
        ...COMPLETE,
        objectives: null,
        assessmentComponents: [],
      });
      expect(await publisher.publishDraftForFirstPin(tx, 'c1', NOW)).toBe(
        'draft-partial',
      );
      expect(syllabus.update).toHaveBeenCalledWith({
        where: { id: 'draft-partial' },
        data: { status: 'PUBLISHED', publishedAt: NOW },
      });
    });
    it('returns null without throwing when a course has no syllabus yet', async () => {
      expect(await publisher.publishDraftForFirstPin(tx, 'c1', NOW)).toBeNull();
      expect(syllabus.update).not.toHaveBeenCalled();
    });
  });

  describe('publishFromRequest', () => {
    const copy = {
      id: 'copy',
      courseId: 'c1',
      sourceRequestId: 'r1',
      baseRevisionId: 'base',
      ...COMPLETE,
    };

    beforeEach(() => {
      rows['copy'] = copy;
      rows['base'] = { id: 'base', courseId: 'c1', status: 'PUBLISHED' };
      syllabus.findUnique.mockResolvedValue({ sourceRequestId: 'r1' });
    });

    it.each(['PENDING', 'PUBLISHED'])(
      'chains a future revision from %s without retiring it',
      async (status) => {
        rows['base'] = { id: 'base', courseId: 'c1', status };
        const { revision } = await publisher.publishFromRequest(
          tx,
          'copy',
          'r1',
          NOW,
          { effectiveSemesterId: 'next' },
          new Date('2027-01-01'),
          NOW,
        );
        expect(revision).toMatchObject({
          previousVersionId: 'base',
          status: 'PENDING',
          effectiveSemesterId: 'next',
          revisionNumber: 3,
          publishedAt: NOW,
        });
        expect(syllabus.updateMany).not.toHaveBeenCalled();
      },
    );
    it('moves the published revision to Historical before the copy becomes Published', async () => {
      const result = await publisher.publishFromRequest(tx, 'copy', 'r1', NOW);

      expect(calls).toEqual(['base:HISTORICAL', 'copy:PUBLISHED']);
      expect(syllabus.update).toHaveBeenLastCalledWith({
        where: { id: 'copy' },
        data: expect.objectContaining({
          sourceRequestId: null,
          originRequestId: 'r1',
          baseRevisionId: null,
          revisionNumber: 3,
          previousVersionId: 'base',
          publishedAt: NOW,
        }),
      });
      expect(result.previous).toMatchObject({ id: 'base' });
    });

    it('refuses a copy of another request, and a base that is no longer the published revision', async () => {
      await expect(
        publisher.publishFromRequest(tx, 'copy', 'other', NOW),
      ).rejects.toMatchObject({
        code: 'ITEM_APPLY_FAILED',
      });
      rows['base'] = { id: 'base', status: 'HISTORICAL' };
      await expect(
        publisher.publishFromRequest(tx, 'copy', 'r1', NOW),
      ).rejects.toMatchObject({
        code: 'ITEM_APPLY_FAILED',
      });
      expect(syllabus.update).not.toHaveBeenCalled();
    });
  });
});

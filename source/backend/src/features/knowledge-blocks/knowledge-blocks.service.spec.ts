import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '../../generated/prisma/client.js';
import {
  KNOWLEDGE_BLOCK_ERRORS,
  KnowledgeBlocksService,
} from './knowledge-blocks.service.js';

function createPrismaMock() {
  const prisma = {
    knowledgeBlock: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      aggregate: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    course: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb(prisma),
    ),
  };
  return prisma;
}

describe('KnowledgeBlocksService', () => {
  it.each([
    [false, null, false],
    [false, true, true],
    [true, false, false],
    [null, null, true],
    [null, false, false],
  ] as const)(
    'resolves block=%s, override=%s to effective=%s',
    async (block, override, effective) => {
      const prisma = createPrismaMock();
      prisma.course.findMany.mockResolvedValue([
        {
          id: 'c1',
          credits: new Prisma.Decimal('2.5'),
          ownerFaculty: { unitName: 'CNTT' },
          knowledgeBlock:
            block === null ? null : { requiresDirectorApproval: block },
          requiresDirectorApprovalOverride: override,
        },
      ]);
      const service = new KnowledgeBlocksService(prisma as never);
      const result = await service.listDirectorRoutingCourses(
        block === null ? '__UNASSIGNED__' : 'kb1',
        ' IT ',
      );
      expect(prisma.course.findMany.mock.calls[0][0].where).toEqual({
        status: { not: 'CANCELLED' },
        knowledgeBlockId: block === null ? null : 'kb1',
        OR: [
          { courseCode: { contains: 'IT', mode: 'insensitive' } },
          { courseName: { contains: 'IT', mode: 'insensitive' } },
        ],
      });
      expect(result[0]).toMatchObject({
        blockDefaultRequiresDirector: block ?? true,
        courseOverride: override,
        effectiveRequiresDirector: effective,
      });
    },
  );

  it.each(['blockName', 'requiresDirectorApproval', 'sortOrder'])(
    'rejects explicit null for %s on PATCH',
    async (field) => {
      const prisma = createPrismaMock();
      const service = new KnowledgeBlocksService(prisma as never);
      await expect(
        service.update('kb-1', { [field]: null }, 'u1'),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
      expect(prisma.knowledgeBlock.update).not.toHaveBeenCalled();
    },
  );

  it('requires the course override property and accepts explicit null to clear it', async () => {
    const prisma = createPrismaMock();
    const service = new KnowledgeBlocksService(prisma as never);
    await expect(
      service.setCourseDirectorOverride('c1', {} as never, 'u1'),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(prisma.course.update).not.toHaveBeenCalled();
    prisma.course.findUnique.mockResolvedValue({ id: 'c1' });
    prisma.course.update.mockResolvedValue({
      credits: new Prisma.Decimal(1),
      ownerFaculty: { unitName: 'CNTT' },
    });
    await service.setCourseDirectorOverride(
      'c1',
      { requiresDirectorApprovalOverride: null },
      'u1',
    );
    expect(prisma.course.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { requiresDirectorApprovalOverride: null },
      }),
    );
  });

  it('lists knowledge blocks with course counts', async () => {
    const prisma = createPrismaMock();
    prisma.knowledgeBlock.findMany.mockResolvedValue([
      {
        id: 'kb-1',
        blockCode: 'GDDC',
        blockName: 'Giáo dục đại cương',
        requiredCredits: new Prisma.Decimal(30),
        requiresDirectorApproval: false,
        sortOrder: 1,
        _count: { courses: 12 },
      },
    ]);
    const service = new KnowledgeBlocksService(prisma as never);
    const result = await service.list();
    expect(result).toEqual([
      {
        id: 'kb-1',
        blockCode: 'GDDC',
        blockName: 'Giáo dục đại cương',
        requiredCredits: '30',
        requiresDirectorApproval: false,
        sortOrder: 1,
        courseCount: 12,
      },
    ]);
  });

  it('auto-appends sortOrder on create when omitted', async () => {
    const prisma = createPrismaMock();
    prisma.knowledgeBlock.aggregate.mockResolvedValue({
      _max: { sortOrder: 7 },
    });
    prisma.knowledgeBlock.create.mockResolvedValue({
      id: 'kb-8',
      blockCode: 'CUSTOM',
      blockName: 'Khối mở rộng',
      requiredCredits: null,
      requiresDirectorApproval: true,
      sortOrder: 8,
      _count: { courses: 0 },
    });
    const service = new KnowledgeBlocksService(prisma as never);
    const created = await service.create(
      { blockCode: 'CUSTOM', blockName: 'Khối mở rộng' },
      'u1',
    );
    expect(created.sortOrder).toBe(8);
    expect(prisma.knowledgeBlock.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ sortOrder: 8 }),
      }),
    );
  });

  it('resets course overrides when toggling block director routing with resetCourseOverrides=true', async () => {
    const prisma = createPrismaMock();
    prisma.knowledgeBlock.findUnique.mockResolvedValue({
      id: 'kb-1',
      blockCode: 'GDDC',
    });
    prisma.knowledgeBlock.update.mockResolvedValue({
      id: 'kb-1',
      blockCode: 'GDDC',
      blockName: 'Giáo dục đại cương',
      requiredCredits: null,
      requiresDirectorApproval: false,
      sortOrder: 1,
      _count: { courses: 10 },
    });
    const service = new KnowledgeBlocksService(prisma as never);
    const updated = await service.setBlockDirectorApproval(
      'kb-1',
      { requiresDirectorApproval: false, resetCourseOverrides: true },
      'u1',
    );
    expect(updated.requiresDirectorApproval).toBe(false);
    expect(prisma.course.updateMany).toHaveBeenCalledWith({
      where: { knowledgeBlockId: 'kb-1' },
      data: { requiresDirectorApprovalOverride: null },
    });
  });

  it('throws NOT_FOUND when removing missing block', async () => {
    const prisma = createPrismaMock();
    prisma.knowledgeBlock.findUnique.mockResolvedValue(null);
    const service = new KnowledgeBlocksService(prisma as never);
    await expect(service.remove('missing', 'u1')).rejects.toMatchObject({
      code: KNOWLEDGE_BLOCK_ERRORS.NOT_FOUND.code,
    });
  });
});

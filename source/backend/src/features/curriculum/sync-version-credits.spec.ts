import { describe, expect, it, vi } from 'vitest';
import { Prisma, ProgramVersionStatus } from '../../generated/prisma/client.js';
import type { PrismaService } from '../../shared/prisma/prisma.service.js';
import { syncDraftVersionCredits } from './sync-version-credits.js';

const dec = (value: string) => new Prisma.Decimal(value);

describe('syncDraftVersionCredits', () => {
  it('updates total, compulsory, and elective credits from computed items and groups', async () => {
    const db = {
      curriculumItem: {
        findMany: vi.fn().mockResolvedValue([
          {
            trackId: null,
            isElective: false,
            electiveGroupId: null,
            creditsSnapshot: null,
            course: { credits: dec('3') },
          },
          {
            trackId: null,
            isElective: false,
            electiveGroupId: null,
            creditsSnapshot: null,
            course: { credits: dec('2') },
          },
          {
            trackId: null,
            isElective: true,
            electiveGroupId: 'g1',
            creditsSnapshot: null,
            course: { credits: dec('3') },
          },
        ]),
      },
      electiveGroup: {
        findMany: vi.fn().mockResolvedValue([
          { id: 'g1', trackId: null, minCredits: dec('3'), minCourses: null },
        ]),
      },
      programTrack: { findMany: vi.fn().mockResolvedValue([]) },
      programVersion: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    };

    await syncDraftVersionCredits(db as unknown as PrismaService, 'v1');

    expect(db.programVersion.updateMany).toHaveBeenCalledWith({
      where: { id: 'v1', status: ProgramVersionStatus.DRAFT },
      data: {
        totalCredits: dec('8'),
        compulsoryCredits: dec('5'),
        electiveCredits: dec('3'),
      },
    });
  });

  it('uses common core + primary track when tracks exist', async () => {
    const db = {
      curriculumItem: {
        findMany: vi.fn().mockResolvedValue([
          {
            trackId: null,
            isElective: false,
            electiveGroupId: null,
            creditsSnapshot: null,
            course: { credits: dec('10') },
          },
          {
            trackId: 't-cnpm',
            isElective: false,
            electiveGroupId: null,
            creditsSnapshot: null,
            course: { credits: dec('4') },
          },
          {
            trackId: 't-ai',
            isElective: false,
            electiveGroupId: null,
            creditsSnapshot: null,
            course: { credits: dec('2') },
          },
        ]),
      },
      electiveGroup: { findMany: vi.fn().mockResolvedValue([]) },
      programTrack: {
        findMany: vi
          .fn()
          .mockResolvedValue([{ id: 't-cnpm' }, { id: 't-ai' }]),
      },
      programVersion: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    };

    await syncDraftVersionCredits(db as unknown as PrismaService, 'v1');

    expect(db.programVersion.updateMany).toHaveBeenCalledWith({
      where: { id: 'v1', status: ProgramVersionStatus.DRAFT },
      data: {
        totalCredits: dec('14'),
        compulsoryCredits: dec('14'),
        electiveCredits: dec('0'),
      },
    });
  });
});

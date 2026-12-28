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

  it('syncs each track independently without mutating unrelated tracks or version baseline', async () => {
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
            trackId: 't-httt',
            isElective: false,
            electiveGroupId: null,
            creditsSnapshot: null,
            course: { credits: dec('2') },
          },
        ]),
      },
      electiveGroup: { findMany: vi.fn().mockResolvedValue([]) },
      programTrack: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 't-cnpm',
            compulsoryCredits: dec('2'),
            electiveCredits: dec('0'),
          },
          {
            id: 't-httt',
            compulsoryCredits: dec('2'),
            electiveCredits: dec('0'),
          },
        ]),
        update: vi.fn().mockResolvedValue({}),
      },
      programVersion: {
        findUnique: vi.fn().mockResolvedValue({
          status: ProgramVersionStatus.DRAFT,
          totalCredits: dec('12'),
          compulsoryCredits: dec('12'),
          electiveCredits: dec('0'),
        }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    };

    await syncDraftVersionCredits(db as unknown as PrismaService, 'v1', [
      't-cnpm',
    ]);

    expect(db.programTrack.update).toHaveBeenCalledTimes(1);
    expect(db.programTrack.update).toHaveBeenCalledWith({
      where: { id: 't-cnpm' },
      data: {
        compulsoryCredits: dec('4'),
        electiveCredits: dec('0'),
      },
    });
    // Version baseline still matches t-httt (12), so editing t-cnpm alone does not overwrite it.
    expect(db.programVersion.updateMany).not.toHaveBeenCalled();
  });

  it('updates version baseline when common core changes and all tracks shift together', async () => {
    const db = {
      curriculumItem: {
        findMany: vi.fn().mockResolvedValue([
          {
            trackId: null,
            isElective: false,
            electiveGroupId: null,
            creditsSnapshot: null,
            course: { credits: dec('12') },
          },
          {
            trackId: 't-cnpm',
            isElective: false,
            electiveGroupId: null,
            creditsSnapshot: null,
            course: { credits: dec('2') },
          },
          {
            trackId: 't-httt',
            isElective: false,
            electiveGroupId: null,
            creditsSnapshot: null,
            course: { credits: dec('2') },
          },
        ]),
      },
      electiveGroup: { findMany: vi.fn().mockResolvedValue([]) },
      programTrack: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 't-cnpm',
            compulsoryCredits: dec('2'),
            electiveCredits: dec('0'),
          },
          {
            id: 't-httt',
            compulsoryCredits: dec('2'),
            electiveCredits: dec('0'),
          },
        ]),
        update: vi.fn().mockResolvedValue({}),
      },
      programVersion: {
        findUnique: vi.fn().mockResolvedValue({
          status: ProgramVersionStatus.DRAFT,
          totalCredits: dec('12'),
          compulsoryCredits: dec('12'),
          electiveCredits: dec('0'),
        }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    };

    await syncDraftVersionCredits(db as unknown as PrismaService, 'v1', [null]);

    expect(db.programTrack.update).not.toHaveBeenCalled();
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

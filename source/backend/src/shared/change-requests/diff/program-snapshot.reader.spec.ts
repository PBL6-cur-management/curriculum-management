import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '../../../generated/prisma/client.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { toDiffSections } from './diff-presenter.js';
import { readProgramSnapshot } from './program-snapshot.reader.js';
import { diffSnapshots } from './snapshot-differ.js';
import { SNAPSHOT_ENTITY } from './snapshot-entry.js';

function makeVersion(overrides: Record<string, unknown> = {}) {
  return {
    id: 'v1',
    programName: 'Công nghệ thông tin',
    majorCode: '7480201',
    majorName: 'Công nghệ thông tin',
    semesterCount: 8,
    totalCredits: new Prisma.Decimal('130'),
    compulsoryCredits: new Prisma.Decimal('100'),
    electiveCredits: new Prisma.Decimal('30'),
    creditMismatchReason: null,
    tracks: [],
    electiveGroups: [],
    curriculumItems: [],
    plos: [],
    ...overrides,
  };
}

function makeItem(overrides: Record<string, unknown> = {}) {
  return {
    id: 'item-1',
    course: { courseCode: 'IT101', courseName: 'Nhập môn lập trình' },
    plannedSemester: 1,
    sortOrder: 0,
    blockSymbol: 'BB',
    isElective: false,
    electiveGroup: null,
    track: null,
    htDa: false,
    tqDa: false,
    minStudiedScore: null,
    minTransferScore: null,
    note: null,
    requisites: [],
    ploMappings: [],
    ...overrides,
  };
}

describe('readProgramSnapshot — ProgramTrack support', () => {
  it('produces a non-empty diff when adding or renaming a ProgramTrack', async () => {
    const baseVersion = makeVersion({
      id: 'v-base',
      tracks: [
        {
          id: 't1-base',
          trackCode: 'AI',
          trackName: 'Trí tuệ nhân tạo',
          englishName: 'Artificial Intelligence',
          description: null,
          sortOrder: 1,
          compulsoryCredits: new Prisma.Decimal('15'),
          electiveCredits: new Prisma.Decimal('10'),
        },
      ],
    });
    const copyVersion = makeVersion({
      id: 'v-copy',
      tracks: [
        {
          id: 't1-copy',
          trackCode: 'AI',
          trackName: 'Trí tuệ nhân tạo & Khoa học dữ liệu',
          englishName: 'Artificial Intelligence',
          description: null,
          sortOrder: 1,
          compulsoryCredits: new Prisma.Decimal('15'),
          electiveCredits: new Prisma.Decimal('10'),
        },
        {
          id: 't2-copy',
          trackCode: 'SE',
          trackName: 'Kỹ thuật phần mềm',
          englishName: 'Software Engineering',
          description: 'Định hướng phần mềm',
          sortOrder: 2,
          compulsoryCredits: new Prisma.Decimal('15'),
          electiveCredits: new Prisma.Decimal('10'),
        },
      ],
    });

    const db = {
      programVersion: {
        findUniqueOrThrow: vi
          .fn()
          .mockResolvedValueOnce(baseVersion)
          .mockResolvedValueOnce(copyVersion),
      },
    } as unknown as PrismaService;

    const before = await readProgramSnapshot(db, 'v-base');
    const after = await readProgramSnapshot(db, 'v-copy');
    const drafts = diffSnapshots(before, after, 'v-base');

    expect(drafts).toHaveLength(2);
    expect(drafts.map((d) => [d.entityType, d.itemKey])).toEqual([
      [SNAPSHOT_ENTITY.PROGRAM_TRACK, 'AI'],
      [SNAPSHOT_ENTITY.PROGRAM_TRACK, 'SE'],
    ]);

    const sections = toDiffSections(drafts);
    expect(sections).toHaveLength(1);
    expect(sections[0].entityType).toBe(SNAPSHOT_ENTITY.PROGRAM_TRACK);
    expect(sections[0].rows.map((r) => [r.itemKey, r.change])).toEqual([
      ['AI', 'CHANGED'],
      ['SE', 'ADDED'],
    ]);
  });

  it('prevents key collisions when the same course appears in multiple tracks or moves into a track', async () => {
    const baseVersion = makeVersion({
      id: 'v-base',
      curriculumItems: [
        makeItem({
          id: 'i-core',
          course: { courseCode: 'IT201', courseName: 'Cơ sở dữ liệu' },
          track: null,
        }),
      ],
    });
    const copyVersion = makeVersion({
      id: 'v-copy',
      curriculumItems: [
        makeItem({
          id: 'i-ai',
          course: { courseCode: 'IT201', courseName: 'Cơ sở dữ liệu' },
          track: { trackCode: 'AI' },
          plannedSemester: 5,
        }),
        makeItem({
          id: 'i-se',
          course: { courseCode: 'IT201', courseName: 'Cơ sở dữ liệu' },
          track: { trackCode: 'SE' },
          plannedSemester: 6,
        }),
      ],
    });

    const db = {
      programVersion: {
        findUniqueOrThrow: vi
          .fn()
          .mockResolvedValueOnce(baseVersion)
          .mockResolvedValueOnce(copyVersion),
      },
    } as unknown as PrismaService;

    const before = await readProgramSnapshot(db, 'v-base');
    const after = await readProgramSnapshot(db, 'v-copy');

    expect(
      before.find((e) => e.entityType === SNAPSHOT_ENTITY.CURRICULUM_ITEM)
        ?.itemKey,
    ).toBe('IT201');

    const afterItems = after.filter(
      (e) => e.entityType === SNAPSHOT_ENTITY.CURRICULUM_ITEM,
    );
    expect(afterItems.map((e) => [e.itemKey, e.label, e.value.track])).toEqual([
      ['IT201@AI', 'IT201 Cơ sở dữ liệu [AI]', 'AI'],
      ['IT201@SE', 'IT201 Cơ sở dữ liệu [SE]', 'SE'],
    ]);

    const drafts = diffSnapshots(before, after, 'v-base');
    expect(
      drafts.map((d) => [d.itemKey, d.oldValue === null ? 'ADDED' : 'REMOVED']),
    ).toEqual([
      ['IT201', 'REMOVED'],
      ['IT201@AI', 'ADDED'],
      ['IT201@SE', 'ADDED'],
    ]);
  });

  it('includes track code on elective groups', async () => {
    const baseVersion = makeVersion({
      electiveGroups: [
        {
          id: 'g1',
          groupCode: 'TC1',
          groupName: 'Tự chọn AI',
          track: { trackCode: 'AI' },
          minCredits: new Prisma.Decimal('6'),
          minCourses: null,
        },
      ],
    });
    const db = {
      programVersion: {
        findUniqueOrThrow: vi.fn().mockResolvedValueOnce(baseVersion),
      },
    } as unknown as PrismaService;

    const entries = await readProgramSnapshot(db, 'v1');
    expect(
      entries.find((e) => e.entityType === SNAPSHOT_ENTITY.ELECTIVE_GROUP),
    ).toMatchObject({
      itemKey: 'TC1',
      value: expect.objectContaining({ track: 'AI' }),
    });
  });
});

it.each(['isCore', 'contributionLevel'])(
  'shows a single change to %s in the program diff',
  async (field) => {
    const version = (changed: boolean) =>
      makeVersion({
        curriculumItems: [
          makeItem({
            isCore: changed && field === 'isCore',
            ploMappings: [
              {
                id: 'm',
                plo: { ploCode: 'PLO1' },
                weight: null,
                cloLinks: [],
                contributionLevel:
                  changed && field === 'contributionLevel' ? 'M' : null,
              },
            ],
          }),
        ],
      });
    const db = {
      programVersion: {
        findUniqueOrThrow: vi
          .fn()
          .mockResolvedValueOnce(version(false))
          .mockResolvedValueOnce(version(true)),
      },
    } as unknown as PrismaService;
    const before = await readProgramSnapshot(db, 'base');
    const after = await readProgramSnapshot(db, 'copy');
    const diff = diffSnapshots(before, after, 'base');
    expect(diff).toHaveLength(1);
    const fields = toDiffSections(diff)[0].rows[0].fields;
    expect(fields).toHaveLength(1);
    expect(fields[0].name).toBe(field);
    expect(fields[0].label).not.toBe(field);
  },
);

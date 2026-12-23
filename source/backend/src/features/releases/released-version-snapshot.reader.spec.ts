import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '../../generated/prisma/client.js';
import { readReleasedVersionSnapshot } from './released-version-snapshot.reader.js';

function setup() {
  const syllabus = {
    id: 'pin',
    courseId: 'course',
    revisionNumber: 1,
    status: 'HISTORICAL',
    sourceRequestId: null,
  };
  const item = {
    id: 'item',
    courseId: 'course',
    course: { courseCode: 'C1', courseName: 'Live name' },
    courseNameSnapshot: 'Frozen name',
    creditsSnapshot: new Prisma.Decimal('3.00'),
    plannedSemester: 1,
    sortOrder: 0,
    blockSymbol: null,
    isElective: false,
    isCore: true,
    electiveGroup: { groupCode: 'G' },
    htDa: false,
    tqDa: false,
    minStudiedScore: null,
    minTransferScore: null,
    note: '',
    syllabusId: syllabus.id,
    syllabus,
    requisites: [
      {
        id: 'req',
        sourceCourse: { courseCode: 'C0' },
        relationType: 'PREREQUISITE',
        minScore: new Prisma.Decimal('4.50'),
      },
    ],
    ploMappings: [
      {
        id: 'map',
        plo: { ploCode: 'P1', versionId: 'v' },
        weight: new Prisma.Decimal('0.1234'),
        contributionLevel: 'M',
        cloLinks: [
          { id: 'link', clo: { cloCode: 'CLO1', syllabus: { ...syllabus } } },
        ],
      },
    ],
  };
  const version = {
    id: 'v',
    programId: 'p',
    status: 'ACTIVE',
    sourceRequestId: null,
    versionNumber: '1.0',
    decisionNumber: 'QD',
    publishedAt: new Date(),
    effectiveSemester: {
      id: 's',
      semesterCode: 'S',
      academicYear: 'Y',
      termInYear: 1,
      startDate: new Date('2026-01-01'),
    },
    programName: 'Program',
    majorCode: 'M',
    majorName: 'Major',
    semesterCount: 8,
    totalCredits: new Prisma.Decimal('120'),
    compulsoryCredits: new Prisma.Decimal('110'),
    electiveCredits: new Prisma.Decimal('10'),
    creditMismatchReason: null,
    curriculumItems: [item],
    electiveGroups: [
      {
        id: 'group',
        groupCode: 'G',
        groupName: 'Group',
        minCredits: new Prisma.Decimal('3'),
        minCourses: null,
      },
    ],
    plos: [
      {
        id: 'plo',
        ploCode: 'P1',
        description: 'Outcome',
        englishDescription: null,
        competencyGroup: null,
        sortOrder: 0,
      },
    ],
  };
  const db = {
    programVersion: { findFirst: vi.fn().mockResolvedValue(version) },
  };
  return {
    version,
    item,
    syllabus,
    db,
    tx: db as unknown as Prisma.TransactionClient,
  };
}

describe('released version snapshot reader', () => {
  it('reads all eight natural-key entry types with frozen values, exact decimals and no writes', async () => {
    const { tx, db } = setup();
    const snapshot = await readReleasedVersionSnapshot(tx, 'p', 'v');
    expect(new Set(snapshot.entries.map((row) => row.entityType)).size).toBe(8);
    expect(
      snapshot.entries.find((row) => row.entityType === 'CURRICULUM_ITEM'),
    ).toMatchObject({
      label: 'C1 Frozen name',
      value: {
        courseName: 'Frozen name',
        credits: '3',
        note: '',
        isCore: 'true',
      },
    });
    expect(
      snapshot.entries.find((row) => row.entityType === 'COURSE_PLO'),
    ).toMatchObject({
      itemKey: JSON.stringify(['C1', 'P1']),
      value: { weight: '0.1234', contributionLevel: 'M' },
    });
    expect(
      snapshot.entries.find((row) => row.entityType === 'CURRICULUM_REQUISITE')
        ?.itemKey,
    ).toBe(JSON.stringify(['C1', 'C0', 'PREREQUISITE']));
    expect(snapshot.pinsByCourseCode.get('C1')).toEqual({
      courseId: 'course',
      syllabusId: 'pin',
      revisionNumber: 1,
    });
    expect(db.programVersion.findFirst).toHaveBeenCalledOnce();
    expect(db.programVersion.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'v', programId: 'p' } }),
    );
  });
  it.each(['DRAFT', 'PENDING', 'HISTORICAL'])(
    'handles lifecycle %s without treating it as content',
    async (status) => {
      const { tx, version } = setup();
      version.status = status;
      if (status === 'DRAFT')
        await expect(
          readReleasedVersionSnapshot(tx, 'p', 'v'),
        ).rejects.toMatchObject({ code: 'VERSION_NOT_ISSUED' });
      else
        expect(
          (await readReleasedVersionSnapshot(tx, 'p', 'v')).version.status,
        ).toBe(status);
    },
  );
  it('hides absent and wrong-program versions', async () => {
    const { tx, db } = setup();
    db.programVersion.findFirst.mockResolvedValue(null);
    await expect(
      readReleasedVersionSnapshot(tx, 'other', 'v'),
    ).rejects.toMatchObject({ code: 'PROGRAM_VERSION_NOT_FOUND' });
  });
  it.each(['versionNumber', 'publishedAt', 'effectiveSemester'])(
    'refuses missing release fact %s',
    async (field) => {
      const { tx, version } = setup();
      Object.assign(version, { [field]: null });
      await expect(
        readReleasedVersionSnapshot(tx, 'p', 'v'),
      ).rejects.toMatchObject({ code: 'VERSION_NOT_ISSUED' });
    },
  );
  it('reads a released version that has no decision number yet (seeded from the school data)', async () => {
    const { tx, version } = setup();
    Object.assign(version, { decisionNumber: null });
    await expect(
      readReleasedVersionSnapshot(tx, 'p', 'v'),
    ).resolves.toMatchObject({ version: { decisionNumber: null } });
  });
  it('refuses a request copy even with forged publication facts', async () => {
    const { tx, version } = setup();
    Object.assign(version, { sourceRequestId: 'request' });
    await expect(
      readReleasedVersionSnapshot(tx, 'p', 'v'),
    ).rejects.toMatchObject({ code: 'VERSION_NOT_ISSUED' });
  });
  it('preserves frozen facts and mappings without inventing a pin', async () => {
    const { tx, item } = setup();
    Object.assign(item, {
      syllabusId: null,
      syllabus: null,
      creditsSnapshot: new Prisma.Decimal(0),
    });
    const result = await readReleasedVersionSnapshot(tx, 'p', 'v');
    expect(result.unpinned).toEqual([
      { courseId: 'course', label: 'C1 Frozen name' },
    ]);
    expect(result.pinsByCourseCode.size).toBe(0);
    expect(result.entries.map((row) => row.entityType)).not.toContain(
      'PINNED_SYLLABUS',
    );
    expect(result.entries.map((row) => row.entityType)).toEqual(
      expect.arrayContaining(['CURRICULUM_REQUISITE', 'COURSE_PLO', 'CLO_PLO']),
    );
    expect(
      result.entries.find((row) => row.entityType === 'CURRICULUM_ITEM')?.value
        .credits,
    ).toBe('0');
  });
  it.each([
    { syllabusId: null, syllabus: null, courseNameSnapshot: null },
    { syllabusId: null, syllabus: null, creditsSnapshot: null },
    { syllabusId: null },
    { syllabusId: 'other' },
    { courseNameSnapshot: null },
    { creditsSnapshot: null },
    { syllabus: null },
  ])('rejects incomplete frozen row %j', async (patch) => {
    const { tx, item } = setup();
    Object.assign(item, patch);
    await expect(
      readReleasedVersionSnapshot(tx, 'p', 'v'),
    ).rejects.toMatchObject({ code: 'VERSION_SNAPSHOT_INCOMPLETE' });
  });
  it.each([
    { courseId: 'other' },
    { status: 'DRAFT' },
    { revisionNumber: null },
    { sourceRequestId: 'request' },
  ])('rejects invalid pin %j', async (patch) => {
    const { tx, syllabus } = setup();
    Object.assign(syllabus, patch);
    await expect(
      readReleasedVersionSnapshot(tx, 'p', 'v'),
    ).rejects.toMatchObject({ code: 'VERSION_SNAPSHOT_INCOMPLETE' });
  });

  it('rejects a matrix cell whose PLO belongs to a different program version', async () => {
    const { tx, item } = setup();
    item.ploMappings[0].plo.versionId = 'other-version';
    await expect(
      readReleasedVersionSnapshot(tx, 'p', 'v'),
    ).rejects.toMatchObject({
      code: 'VERSION_SNAPSHOT_INCOMPLETE',
    });
  });

  it('rejects a CLO that has the right code but comes from a different revision', async () => {
    const { tx, item } = setup();
    item.ploMappings[0].cloLinks[0].clo.syllabus.id = 'other-revision';
    await expect(
      readReleasedVersionSnapshot(tx, 'p', 'v'),
    ).rejects.toMatchObject({
      code: 'VERSION_SNAPSHOT_INCOMPLETE',
    });
  });

  it.each([
    { courseId: 'other' },
    { status: 'DRAFT' },
    { sourceRequestId: 'working-copy' },
    { revisionNumber: null },
  ])(
    'refuses an invalid CLO owner %j even when a legacy row has no pin',
    async (patch) => {
      const { tx, item } = setup();
      Object.assign(item, { syllabusId: null, syllabus: null });
      Object.assign(item.ploMappings[0].cloLinks[0].clo.syllabus, patch);
      await expect(
        readReleasedVersionSnapshot(tx, 'p', 'v'),
      ).rejects.toMatchObject({
        code: 'VERSION_SNAPSHOT_INCOMPLETE',
      });
    },
  );

  it.each([null, 'another-pin'])(
    'blocks ambiguous course-only drilldown when another track has pin %s',
    async (id) => {
      const { tx, version, item, syllabus } = setup();
      Object.assign(version, {
        curriculumItems: [
          { ...item, track: { trackCode: 'AI' } },
          {
            ...item,
            id: 'second',
            track: { trackCode: 'SE' },
            syllabusId: id,
            syllabus: id ? { ...syllabus, id, revisionNumber: 2 } : null,
            ploMappings: [],
          },
        ],
      });
      const snapshot = await readReleasedVersionSnapshot(tx, 'p', 'v');
      expect(snapshot.pinsByCourseCode.size).toBe(0);
      expect(
        snapshot.entries.filter((row) => row.entityType === 'PINNED_SYLLABUS'),
      ).toHaveLength(id ? 2 : 1);
      expect(snapshot.unpinned.map((item) => item.label)).toEqual(
        id ? [] : ['C1 Frozen name [SE]'],
      );
    },
  );

  it('includes PROGRAM_TRACK entries and disambiguates same course across tracks', async () => {
    const { tx, version, item } = setup();
    Object.assign(version, {
      tracks: [
        {
          id: 't1',
          trackCode: 'AI',
          trackName: 'Trí tuệ nhân tạo',
          englishName: 'AI',
          description: null,
          sortOrder: 1,
          compulsoryCredits: new Prisma.Decimal('15'),
          electiveCredits: new Prisma.Decimal('6'),
        },
      ],
      electiveGroups: [
        {
          id: 'group',
          groupCode: 'G',
          groupName: 'Group',
          track: { trackCode: 'AI' },
          minCredits: new Prisma.Decimal('3'),
          minCourses: null,
        },
      ],
      curriculumItems: [
        { ...item, id: 'item-ai', track: { trackCode: 'AI' } },
        { ...item, id: 'item-se', track: { trackCode: 'SE' } },
      ],
    });

    const snapshot = await readReleasedVersionSnapshot(tx, 'p', 'v');
    expect(
      snapshot.entries.find((row) => row.entityType === 'PROGRAM_TRACK'),
    ).toMatchObject({
      itemKey: 'AI',
      label: 'AI Trí tuệ nhân tạo',
      value: expect.objectContaining({
        trackName: 'Trí tuệ nhân tạo',
        compulsoryCredits: '15',
        electiveCredits: '6',
      }),
    });
    expect(
      snapshot.entries.find((row) => row.entityType === 'ELECTIVE_GROUP')?.value
        .track,
    ).toBe('AI');
    const items = snapshot.entries.filter(
      (row) => row.entityType === 'CURRICULUM_ITEM',
    );
    expect(items.map((row) => [row.itemKey, row.value.track])).toEqual([
      ['C1@AI', 'AI'],
      ['C1@SE', 'SE'],
    ]);
    expect(snapshot.pinsByCourseCode.has('C1@AI')).toBe(true);
    expect(snapshot.pinsByCourseCode.has('C1@SE')).toBe(true);
  });
});

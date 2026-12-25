import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Readable } from 'node:stream';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CourseRelationType,
  CourseStatus,
  CourseType,
  Prisma,
  ProgramVersionStatus,
  SyllabusMaterialKind,
  SyllabusStatus,
} from '../../generated/prisma/client.js';
import type { FileStorageService } from '../../shared/files/file-storage.service.js';
import type { PrismaService } from '../../shared/prisma/prisma.service.js';
import { STORED_VERSION_NUMBER_PATTERN } from '../../shared/releases/version-number.js';
import { DdutApiService } from './ddut-api.service.js';
import { DdutCoursesService } from './ddut-courses.service.js';
import {
  DdutCourseCatalogQueryDto,
  DdutProgramCatalogQueryDto,
  DdutSyllabusQueryDto,
} from './dto/ddut-api.dto.js';

const FORBIDDEN_ID_KEYS = [
  'id',
  'itemId',
  'courseId',
  'programVersionId',
  'programId',
  'semesterId',
  'cohortId',
  'trackId',
  'curriculumItemId',
  'groupId',
  'equivalenceGroupId',
  'electiveGroupId',
  'attachmentId',
];

function collectObjectKeys(
  value: unknown,
  found = new Set<string>(),
): Set<string> {
  if (Array.isArray(value)) {
    for (const entry of value) collectObjectKeys(entry, found);
  } else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      found.add(key);
      collectObjectKeys(child, found);
    }
  }
  return found;
}

describe('DdutApiService & DdutCoursesService (natural codes, CUID-free)', () => {
  let courseFindMany: ReturnType<typeof vi.fn>;
  let courseCount: ReturnType<typeof vi.fn>;
  let courseFindFirst: ReturnType<typeof vi.fn>;
  let semesterFindMany: ReturnType<typeof vi.fn>;
  let semesterFindFirst: ReturnType<typeof vi.fn>;
  let cohortFindMany: ReturnType<typeof vi.fn>;
  let cohortFindFirst: ReturnType<typeof vi.fn>;
  let cohortVersionFindMany: ReturnType<typeof vi.fn>;
  let programFindMany: ReturnType<typeof vi.fn>;
  let programCount: ReturnType<typeof vi.fn>;
  let programVersionFindFirst: ReturnType<typeof vi.fn>;
  let curriculumItemFindFirst: ReturnType<typeof vi.fn>;
  let syllabusFindUniqueOrThrow: ReturnType<typeof vi.fn>;
  let syllabusAttachmentFindMany: ReturnType<typeof vi.fn>;
  let fileOpen: ReturnType<typeof vi.fn>;
  let service: DdutApiService;

  beforeEach(() => {
    courseFindMany = vi.fn().mockResolvedValue([]);
    courseCount = vi.fn().mockResolvedValue(0);
    courseFindFirst = vi.fn().mockResolvedValue(null);
    semesterFindMany = vi.fn().mockResolvedValue([]);
    semesterFindFirst = vi.fn().mockResolvedValue(null);
    cohortFindMany = vi.fn().mockResolvedValue([]);
    cohortFindFirst = vi.fn().mockResolvedValue(null);
    cohortVersionFindMany = vi.fn().mockResolvedValue([]);
    programFindMany = vi.fn().mockResolvedValue([]);
    programCount = vi.fn().mockResolvedValue(0);
    programVersionFindFirst = vi.fn().mockResolvedValue({
      id: 'cuid_version_internal',
      versionNumber: '1.0',
    });
    curriculumItemFindFirst = vi.fn().mockResolvedValue({
      courseId: 'cuid_course_internal',
      courseNameSnapshot: null,
      creditsSnapshot: null,
      syllabus: {
        id: 'cuid_syllabus_internal',
        courseId: 'cuid_course_internal',
        status: SyllabusStatus.PUBLISHED,
        revisionNumber: 2,
        sourceRequestId: null,
      },
    });
    syllabusFindUniqueOrThrow = vi.fn().mockResolvedValue({
      revisionNumber: 2,
      publishedAt: new Date('2026-09-01T00:00:00.000Z'),
      courseDescription: 'Mô tả',
      objectives: null,
      teachingMethods: null,
      assessmentMethods: null,
      references: null,
      primaryReferences: 'Giáo trình chính',
      studentDuties: 'Tham dự tối thiểu 80%',
      academicEthics: 'Không đạo văn',
      otherContent: null,
      timeAllocation: { theory: 30, practice: 15 },
      course: {
        courseCode: 'IT1010',
        courseName: 'Nhập môn lập trình',
        credits: new Prisma.Decimal('3.00'),
        lecturers: [
          {
            isPrimary: true,
            lecturer: {
              fullName: 'TS. Nguyễn Văn A',
              email: 'nva@dut.udn.vn',
              orgUnit: { unitName: 'Khoa CNTT' },
            },
          },
        ],
      },
      clos: [{ cloCode: 'CLO1', description: 'Mô tả CLO' }],
      weeklyContents: [{ weekLabel: 'Tuần 1', content: 'Giới thiệu' }],
      assessmentComponents: [
        {
          componentCode: 'CK',
          componentName: 'Cuối kỳ',
          weight: new Prisma.Decimal('60.00'),
          assessmentForm: 'Thi viết',
        },
      ],
      attachments: [
        {
          fileName: 'de-cuong-IT1010.pdf',
          materialKind: SyllabusMaterialKind.SIGNED_SYLLABUS,
          sizeBytes: 10240,
        },
      ],
    });
    syllabusAttachmentFindMany = vi.fn().mockResolvedValue([]);
    fileOpen = vi.fn().mockResolvedValue({ stream: Readable.from(['pdf']) });

    const prisma = {
      course: {
        findMany: courseFindMany,
        count: courseCount,
        findFirst: courseFindFirst,
      },
      semester: {
        findMany: semesterFindMany,
        findFirst: semesterFindFirst,
      },
      cohort: {
        findMany: cohortFindMany,
        findFirst: cohortFindFirst,
      },
      cohortVersion: {
        findMany: cohortVersionFindMany,
      },
      program: {
        findMany: programFindMany,
        count: programCount,
      },
      programVersion: { findFirst: programVersionFindFirst },
      curriculumItem: { findFirst: curriculumItemFindFirst },
      syllabus: { findUniqueOrThrow: syllabusFindUniqueOrThrow },
      syllabusAttachment: { findMany: syllabusAttachmentFindMany },
      $transaction: vi.fn(async (arg: unknown) => {
        if (Array.isArray(arg)) return Promise.all(arg);
        if (typeof arg === 'function') return arg(prisma);
        return arg;
      }),
    } as unknown as PrismaService;

    const files = { open: fileOpen } as unknown as FileStorageService;
    const coursesService = new DdutCoursesService(prisma);
    service = new DdutApiService(prisma, coursesService, files);
  });

  it('lists course catalog keyed strictly by natural codes with no id fields', async () => {
    courseFindMany.mockResolvedValueOnce([
      {
        courseCode: 'IT1010',
        courseName: 'Nhập môn lập trình',
        englishName: 'Intro to Programming',
        credits: new Prisma.Decimal('3.00'),
        courseType: CourseType.THEORY,
        status: CourseStatus.ACTIVE,
        updatedAt: new Date('2026-11-01T00:00:00.000Z'),
        ownerFaculty: {
          unitCode: 'CNTT',
          unitName: 'Khoa Công nghệ Thông tin',
        },
        ownerGroup: { groupCode: 'CNPM', groupName: 'Công nghệ phần mềm' },
        syllabi: [{ revisionNumber: 3 }],
      },
    ]);
    courseCount.mockResolvedValueOnce(1);

    const query = Object.assign(new DdutCourseCatalogQueryDto(), {
      search: 'lập trình',
      facultyCode: 'CNTT',
      page: 1,
      pageSize: 20,
    });
    const page = await service.courseCatalog(query);

    expect(page.total).toBe(1);
    expect(page.items[0]).toEqual({
      courseCode: 'IT1010',
      courseName: 'Nhập môn lập trình',
      englishName: 'Intro to Programming',
      credits: '3',
      courseType: CourseType.THEORY,
      status: CourseStatus.ACTIVE,
      ownerFacultyCode: 'CNTT',
      ownerFacultyName: 'Khoa Công nghệ Thông tin',
      ownerGroupCode: 'CNPM',
      ownerGroupName: 'Công nghệ phần mềm',
      latestSyllabusRevision: 3,
      updatedAt: '2026-11-01T00:00:00.000Z',
    });
    const keys = collectObjectKeys(page);
    for (const forbidden of FORBIDDEN_ID_KEYS) {
      expect(keys.has(forbidden)).toBe(false);
    }
  });

  it('returns full course detail with latest published syllabus, grading formula, and relations by courseCode', async () => {
    courseFindFirst.mockResolvedValueOnce({
      courseCode: 'IT2020',
      courseName: 'Cấu trúc dữ liệu',
      englishName: 'Data Structures',
      credits: new Prisma.Decimal('3.00'),
      courseType: CourseType.THEORY,
      status: CourseStatus.ACTIVE,
      updatedAt: new Date('2026-11-15T00:00:00.000Z'),
      ownerFaculty: { unitCode: 'CNTT', unitName: 'Khoa Công nghệ Thông tin' },
      ownerGroup: { groupCode: 'KHMT', groupName: 'Khoa học máy tính' },
      equivalenceGroup: { groupCode: 'EQ-DS' },
      syllabi: [
        {
          revisionNumber: 2,
          publishedAt: new Date('2026-09-01T00:00:00.000Z'),
          documentNumber: '45/TB-CNTT',
          signedDate: new Date('2026-08-25T00:00:00.000Z'),
          courseDescription: 'Mô tả học phần',
          englishDescription: 'Course description',
          objectives: 'Mục tiêu',
          teachingMethods: 'Giảng dạy',
          assessmentMethods: 'Đánh giá',
          references: 'Tài liệu',
          failingScore: new Prisma.Decimal('4.00'),
          effectiveSemester: { semesterCode: '2610' },
          clos: [
            {
              cloCode: 'CLO1',
              description: 'Hiểu CTDL',
              englishDescription: null,
              cognitiveLevel: 'C3',
            },
          ],
          assessmentComponents: [
            {
              componentCode: 'CK',
              componentName: 'Thi cuối kỳ',
              weight: new Prisma.Decimal('50.00'),
              assessmentForm: 'Tự luận',
              isConditional: false,
              conditionThreshold: null,
              failingScore: new Prisma.Decimal('3.00'),
              mappings: [{ clo: { cloCode: 'CLO1' } }],
            },
          ],
        },
      ],
      relationsAsTarget: [
        {
          relationType: CourseRelationType.PREREQUISITE,
          minScore: new Prisma.Decimal('4.00'),
          sourceCourse: {
            courseCode: 'IT1010',
            courseName: 'Nhập môn lập trình',
          },
        },
      ],
      relationsAsSource: [
        {
          relationType: CourseRelationType.REPLACEMENT,
          minScore: null,
          targetCourse: {
            courseCode: 'IT2021',
            courseName: 'Cấu trúc dữ liệu nâng cao',
          },
        },
      ],
    });

    const detail = await service.courseDetail('IT2020');
    expect(courseFindFirst.mock.calls[0][0].select.syllabi.where.status).toBe(
      SyllabusStatus.PUBLISHED,
    );
    expect(detail.courseCode).toBe('IT2020');
    expect(detail.equivalenceGroupCode).toBe('EQ-DS');
    expect(detail.latestPublishedSyllabus?.revisionNumber).toBe(2);
    expect(detail.latestPublishedSyllabus?.effectiveSemesterCode).toBe('2610');
    expect(detail.gradingFormula).toEqual([
      {
        componentCode: 'CK',
        componentName: 'Thi cuối kỳ',
        weight: '50',
        assessmentForm: 'Tự luận',
        isConditional: false,
        conditionThreshold: null,
        failingScore: '3',
        cloCodes: ['CLO1'],
      },
    ]);
    expect(detail.relations).toEqual([
      {
        relationType: CourseRelationType.PREREQUISITE,
        sourceCourseCode: 'IT1010',
        sourceCourseName: 'Nhập môn lập trình',
        targetCourseCode: 'IT2020',
        targetCourseName: 'Cấu trúc dữ liệu',
        minScore: '4',
      },
      {
        relationType: CourseRelationType.REPLACEMENT,
        sourceCourseCode: 'IT2020',
        sourceCourseName: 'Cấu trúc dữ liệu',
        targetCourseCode: 'IT2021',
        targetCourseName: 'Cấu trúc dữ liệu nâng cao',
        minScore: null,
      },
    ]);
    const keys = collectObjectKeys(detail);
    for (const forbidden of FORBIDDEN_ID_KEYS) {
      expect(keys.has(forbidden)).toBe(false);
    }

    courseFindFirst.mockResolvedValueOnce(null);
    await expect(service.courseDetail('UNKNOWN')).rejects.toMatchObject({
      code: 'API_COURSE_NOT_FOUND',
    });
  });

  it('returns pinned syllabus for an explicit program version without internal CUIDs', async () => {
    const syllabusRes = await service.syllabus('IT1010', {
      program: 'CNTT-KS',
      programVersion: '1.0',
    });
    expect(syllabusRes.context).toEqual({
      programCode: 'CNTT-KS',
      versionNumber: '1.0',
    });
    expect(syllabusRes.syllabus.attachments).toEqual([
      {
        fileName: 'de-cuong-IT1010.pdf',
        materialKind: SyllabusMaterialKind.SIGNED_SYLLABUS,
        sizeBytes: 10240,
      },
    ]);
    const keys = collectObjectKeys(syllabusRes);
    for (const forbidden of FORBIDDEN_ID_KEYS) {
      expect(keys.has(forbidden)).toBe(false);
    }
    expect(JSON.stringify(syllabusRes)).not.toContain('cuid_');
  });

  it('matches a track deterministically and uses historical row facts', async () => {
    curriculumItemFindFirst.mockResolvedValueOnce({
      courseId: 'cuid_course_internal',
      courseNameSnapshot: 'Tên cũ',
      creditsSnapshot: new Prisma.Decimal(2),
      syllabus: {
        id: 'pin',
        courseId: 'cuid_course_internal',
        status: SyllabusStatus.HISTORICAL,
        revisionNumber: 2,
        sourceRequestId: null,
      },
    });
    const response = await service.syllabus(' it1010 ', {
      program: 'CNTT',
      programVersion: '1.0',
      trackCode: 'AI',
    });
    expect(curriculumItemFindFirst.mock.calls[0][0]).toMatchObject({
      where: {
        track: { trackCode: 'AI' },
        course: { courseCode: { equals: 'it1010', mode: 'insensitive' } },
      },
      orderBy: [
        { trackId: { sort: 'asc', nulls: 'first' } },
        { sortOrder: 'asc' },
        { id: 'asc' },
      ],
    });
    expect(response.syllabus).toMatchObject({
      courseName: 'Tên cũ',
      credits: '2',
    });
  });

  it('requires program and programVersion query params for syllabus lookup', async () => {
    await expect(service.syllabus('IT1010', {})).rejects.toMatchObject({
      code: 'API_SYLLABUS_SELECTOR_REQUIRED',
    });
    await expect(
      service.syllabus('IT1010', { program: 'CNTT-KS' }),
    ).rejects.toMatchObject({
      code: 'API_SYLLABUS_SELECTOR_REQUIRED',
    });
  });

  it('lists semesters and cohorts using natural codes without internal IDs and counts distinct programs', async () => {
    semesterFindMany.mockResolvedValueOnce([
      {
        semesterCode: '2610',
        academicYear: '2026-2027',
        termInYear: 1,
        startDate: new Date('2026-08-10T00:00:00.000Z'),
        startDateEstimated: false,
      },
    ]);
    cohortFindMany.mockResolvedValueOnce([
      {
        cohortCode: 'K2026',
        intakeYear: 2026,
        versions: [
          { programVersion: { programId: 'p1' } },
          { programVersion: { programId: 'p1' } },
          { programVersion: { programId: 'p2' } },
        ],
      },
    ]);

    const semesters = await service.listSemesters();
    const cohorts = await service.listCohorts();

    expect(semesters.items).toEqual([
      {
        semesterCode: '2610',
        academicYear: '2026-2027',
        termInYear: 1,
        startDate: '2026-08-10',
        startDateEstimated: false,
        isStarted: true,
      },
    ]);
    expect(cohorts.items).toEqual([
      { cohortCode: 'K2026', intakeYear: 2026, programCount: 2 },
    ]);
    for (const payload of [semesters, cohorts]) {
      const keys = collectObjectKeys(payload);
      for (const forbidden of FORBIDDEN_ID_KEYS) {
        expect(keys.has(forbidden)).toBe(false);
      }
    }
  });

  it('resolves latest applicable program version per cohort and semester', async () => {
    semesterFindFirst.mockResolvedValueOnce({
      semesterCode: '2610',
      startDate: new Date('2026-08-10T00:00:00.000Z'),
    });
    cohortFindFirst.mockResolvedValueOnce({
      id: 'cuid_cohort',
      cohortCode: 'K2025',
    });
    cohortVersionFindMany.mockResolvedValueOnce([
      {
        id: 'cv-1',
        createdAt: new Date('2025-08-01T00:00:00.000Z'),
        fromSemester: {
          semesterCode: '2510',
          startDate: new Date('2025-08-04T00:00:00.000Z'),
        },
        programVersion: {
          programName: 'Kỹ sư CNTT',
          majorCode: '7480201',
          majorName: 'Công nghệ thông tin',
          versionNumber: '2.0',
          status: ProgramVersionStatus.HISTORICAL,
          decisionNumber: '1500/QĐ-ĐHBK',
          totalCredits: new Prisma.Decimal('150.00'),
          effectiveSemester: { semesterCode: '2510' },
          _count: { tracks: 2 },
          program: {
            programCode: 'CNTT-KS-CNPM',
            faculty: { unitCode: '102', unitName: 'Khoa CNTT' },
          },
        },
      },
      {
        id: 'cv-2',
        createdAt: new Date('2026-07-01T00:00:00.000Z'),
        fromSemester: {
          semesterCode: '2610',
          startDate: new Date('2026-08-10T00:00:00.000Z'),
        },
        programVersion: {
          programName: 'Kỹ sư CNTT',
          majorCode: '7480201',
          majorName: 'Công nghệ thông tin',
          versionNumber: '3.0',
          status: ProgramVersionStatus.ACTIVE,
          decisionNumber: '1620/QĐ-ĐHBK',
          totalCredits: new Prisma.Decimal('155.00'),
          effectiveSemester: { semesterCode: '2610' },
          _count: { tracks: 3 },
          program: {
            programCode: 'CNTT-KS-CNPM',
            faculty: { unitCode: '102', unitName: 'Khoa CNTT' },
          },
        },
      },
      {
        id: 'cv-3',
        createdAt: new Date('2026-12-01T00:00:00.000Z'),
        fromSemester: {
          semesterCode: '2710',
          startDate: new Date('2027-08-02T00:00:00.000Z'),
        },
        programVersion: {
          programName: 'Kỹ sư CNTT',
          majorCode: '7480201',
          majorName: 'Công nghệ thông tin',
          versionNumber: '4.0',
          status: ProgramVersionStatus.PENDING,
          decisionNumber: '1700/QĐ-ĐHBK',
          totalCredits: new Prisma.Decimal('155.00'),
          effectiveSemester: { semesterCode: '2710' },
          _count: { tracks: 3 },
          program: {
            programCode: 'CNTT-KS-CNPM',
            faculty: { unitCode: '102', unitName: 'Khoa CNTT' },
          },
        },
      },
    ]);

    const query = Object.assign(new DdutProgramCatalogQueryDto(), {
      cohortCode: 'K2025',
      semesterCode: '2610',
      page: 1,
      pageSize: 20,
    });
    const result = await service.programCatalog(query);

    expect(result.cohortCode).toBe('K2025');
    expect(result.semesterCode).toBe('2610');
    expect(result.total).toBe(1);
    expect(result.items[0]).toMatchObject({
      programCode: 'CNTT-KS-CNPM',
      versionNumber: '3.0',
      effectiveSemesterCode: '2610',
      totalCredits: '155',
      trackCount: 3,
    });
    const keys = collectObjectKeys(result);
    for (const forbidden of FORBIDDEN_ID_KEYS) {
      expect(keys.has(forbidden)).toBe(false);
    }
  });

  it('includes 2026 syllabus fields, lecturers, and streams pinned attachments by fileName', async () => {
    const syllabusRes = await service.syllabus('IT1010', {
      program: 'CNTT-KS',
      programVersion: '1.0',
    });
    expect(syllabusRes.syllabus).toMatchObject({
      primaryReferences: 'Giáo trình chính',
      studentDuties: 'Tham dự tối thiểu 80%',
      academicEthics: 'Không đạo văn',
      timeAllocation: { theory: 30, practice: 15 },
      lecturers: [
        {
          fullName: 'TS. Nguyễn Văn A',
          email: 'nva@dut.udn.vn',
          department: 'Khoa CNTT',
          isPrimary: true,
        },
      ],
    });

    syllabusAttachmentFindMany.mockResolvedValueOnce([
      {
        fileName: 'de-cuong-IT1010.pdf',
        filePath: 'syllabi/cuid_syllabus_internal/abc.pdf',
      },
    ]);
    const opened = await service.openSyllabusAttachment(
      'IT1010',
      'de-cuong-IT1010.pdf',
      { program: 'CNTT-KS', programVersion: '1.0' },
    );
    expect(opened.fileName).toBe('de-cuong-IT1010.pdf');
    expect(opened.mime).toBe('application/pdf');
    expect(fileOpen).toHaveBeenCalledWith(
      'syllabi/cuid_syllabus_internal/abc.pdf',
    );

    syllabusAttachmentFindMany.mockResolvedValueOnce([]);
    await expect(
      service.openSyllabusAttachment('IT1010', 'missing.pdf', {
        program: 'CNTT-KS',
        programVersion: '1.0',
      }),
    ).rejects.toMatchObject({ code: 'API_ATTACHMENT_NOT_FOUND' });

    syllabusAttachmentFindMany.mockResolvedValueOnce([
      { fileName: 'dup.pdf', filePath: 'syllabi/s/1.pdf' },
      { fileName: 'dup.pdf', filePath: 'syllabi/s/2.pdf' },
    ]);
    await expect(
      service.openSyllabusAttachment('IT1010', 'dup.pdf', {
        program: 'CNTT-KS',
        programVersion: '1.0',
      }),
    ).rejects.toMatchObject({
      code: 'API_ATTACHMENT_NAME_AMBIGUOUS',
      status: 409,
    });
  });

  it('respects semesterCode in programCatalog without cohortCode and falls back to ACTIVE->PENDING->HISTORICAL when omitted (P0-01)', async () => {
    const programRow = {
      programCode: 'CNTT',
      faculty: { unitCode: '102', unitName: 'Khoa CNTT' },
      versions: [
        {
          id: 'v1',
          programName: 'CNTT v1',
          majorCode: '7480201',
          majorName: 'CNTT',
          versionNumber: '1.0',
          status: ProgramVersionStatus.HISTORICAL,
          decisionNumber: 'QD-1',
          totalCredits: new Prisma.Decimal('150'),
          publishedAt: new Date('2025-07-01T00:00:00.000Z'),
          effectiveSemester: {
            semesterCode: '2510',
            startDate: new Date('2025-08-04T00:00:00.000Z'),
          },
          _count: { tracks: 0 },
        },
        {
          id: 'v2',
          programName: 'CNTT v2',
          majorCode: '7480201',
          majorName: 'CNTT',
          versionNumber: '2.0',
          status: ProgramVersionStatus.ACTIVE,
          decisionNumber: 'QD-2',
          totalCredits: new Prisma.Decimal('150'),
          publishedAt: new Date('2026-07-01T00:00:00.000Z'),
          effectiveSemester: {
            semesterCode: '2610',
            startDate: new Date('2026-08-10T00:00:00.000Z'),
          },
          _count: { tracks: 0 },
        },
        {
          id: 'v3',
          programName: 'CNTT v3',
          majorCode: '7480201',
          majorName: 'CNTT',
          versionNumber: '3.0',
          status: ProgramVersionStatus.PENDING,
          decisionNumber: 'QD-3',
          totalCredits: new Prisma.Decimal('150'),
          publishedAt: new Date('2026-12-01T00:00:00.000Z'),
          effectiveSemester: {
            semesterCode: '2710',
            startDate: new Date('2027-08-02T00:00:00.000Z'),
          },
          _count: { tracks: 0 },
        },
      ],
    };

    for (const [semCode, startDate, expectedVersion] of [
      ['2510', new Date('2025-08-04T00:00:00.000Z'), '1.0'],
      ['2610', new Date('2026-08-10T00:00:00.000Z'), '2.0'],
      ['2710', new Date('2027-08-02T00:00:00.000Z'), '3.0'],
    ] as const) {
      semesterFindFirst.mockResolvedValueOnce({
        semesterCode: semCode,
        startDate,
      });
      programFindMany.mockResolvedValueOnce([programRow]);
      const page = await service.programCatalog(
        Object.assign(new DdutProgramCatalogQueryDto(), {
          semesterCode: semCode,
          page: 1,
          pageSize: 20,
        }),
      );
      expect(page.total).toBe(1);
      expect(page.items[0]?.versionNumber).toBe(expectedVersion);
    }

    // Without semesterCode and cohortCode: ACTIVE wins over PENDING and HISTORICAL
    semesterFindFirst.mockResolvedValueOnce({
      semesterCode: '2610',
      startDate: new Date('2026-08-10T00:00:00.000Z'),
    });
    programFindMany.mockResolvedValueOnce([programRow]);
    const defaultPage = await service.programCatalog(
      Object.assign(new DdutProgramCatalogQueryDto(), {
        page: 1,
        pageSize: 20,
      }),
    );
    expect(defaultPage.items[0]?.versionNumber).toBe('2.0');
  });

  it('filters search only on the resolved effective version in both branches (P0-02)', async () => {
    // Without cohortCode: v1 named Alpha, v2 (effective at 2610) named Beta -> searching Alpha must NOT match
    semesterFindFirst.mockResolvedValueOnce({
      semesterCode: '2610',
      startDate: new Date('2026-08-10T00:00:00.000Z'),
    });
    programFindMany.mockResolvedValueOnce([
      {
        programCode: 'P-1',
        faculty: { unitCode: '102', unitName: 'Khoa CNTT' },
        versions: [
          {
            id: 'v1',
            programName: 'Alpha Program',
            majorCode: '748',
            majorName: 'Ngành chung',
            versionNumber: '1.0',
            status: ProgramVersionStatus.HISTORICAL,
            decisionNumber: null,
            totalCredits: new Prisma.Decimal('150'),
            publishedAt: new Date('2025-07-01T00:00:00.000Z'),
            effectiveSemester: {
              semesterCode: '2510',
              startDate: new Date('2025-08-04T00:00:00.000Z'),
            },
            _count: { tracks: 0 },
          },
          {
            id: 'v2',
            programName: 'Beta Program',
            majorCode: '748',
            majorName: 'Ngành chung',
            versionNumber: '2.0',
            status: ProgramVersionStatus.ACTIVE,
            decisionNumber: null,
            totalCredits: new Prisma.Decimal('150'),
            publishedAt: new Date('2026-07-01T00:00:00.000Z'),
            effectiveSemester: {
              semesterCode: '2610',
              startDate: new Date('2026-08-10T00:00:00.000Z'),
            },
            _count: { tracks: 0 },
          },
        ],
      },
    ]);
    const resNoCohort = await service.programCatalog(
      Object.assign(new DdutProgramCatalogQueryDto(), {
        semesterCode: '2610',
        search: 'Alpha',
        page: 1,
        pageSize: 20,
      }),
    );
    expect(resNoCohort.total).toBe(0);
    expect(resNoCohort.items).toEqual([]);

    // With cohortCode: searching Alpha when v2 (Beta) is the latest assignment must NOT fall back to v1
    semesterFindFirst.mockResolvedValueOnce({
      semesterCode: '2610',
      startDate: new Date('2026-08-10T00:00:00.000Z'),
    });
    cohortFindFirst.mockResolvedValueOnce({ id: 'c1', cohortCode: 'K2025' });
    cohortVersionFindMany.mockResolvedValueOnce([
      {
        id: 'cv1',
        createdAt: new Date('2025-08-01T00:00:00.000Z'),
        fromSemester: {
          semesterCode: '2510',
          startDate: new Date('2025-08-04T00:00:00.000Z'),
        },
        programVersion: {
          programName: 'Alpha Program',
          majorCode: '748',
          majorName: 'Ngành chung',
          versionNumber: '1.0',
          status: ProgramVersionStatus.HISTORICAL,
          decisionNumber: null,
          totalCredits: new Prisma.Decimal('150'),
          effectiveSemester: { semesterCode: '2510' },
          _count: { tracks: 0 },
          program: {
            programCode: 'P-1',
            faculty: { unitCode: '102', unitName: 'Khoa CNTT' },
          },
        },
      },
      {
        id: 'cv2',
        createdAt: new Date('2026-08-01T00:00:00.000Z'),
        fromSemester: {
          semesterCode: '2610',
          startDate: new Date('2026-08-10T00:00:00.000Z'),
        },
        programVersion: {
          programName: 'Beta Program',
          majorCode: '748',
          majorName: 'Ngành chung',
          versionNumber: '2.0',
          status: ProgramVersionStatus.ACTIVE,
          decisionNumber: null,
          totalCredits: new Prisma.Decimal('150'),
          effectiveSemester: { semesterCode: '2610' },
          _count: { tracks: 0 },
          program: {
            programCode: 'P-1',
            faculty: { unitCode: '102', unitName: 'Khoa CNTT' },
          },
        },
      },
    ]);
    const resCohort = await service.programCatalog(
      Object.assign(new DdutProgramCatalogQueryDto(), {
        cohortCode: 'K2025',
        semesterCode: '2610',
        search: 'Alpha',
        page: 1,
        pageSize: 20,
      }),
    );
    expect(resCohort.total).toBe(0);
    expect(resCohort.items).toEqual([]);
  });

  it('accepts legacy stored version numbers like 0.1062010 in query DTO and pattern (P0-03)', async () => {
    expect(STORED_VERSION_NUMBER_PATTERN.test('0.1062010')).toBe(true);
    expect(STORED_VERSION_NUMBER_PATTERN.test('1.0')).toBe(true);
    expect(STORED_VERSION_NUMBER_PATTERN.test('1.2.3')).toBe(true);
    expect(STORED_VERSION_NUMBER_PATTERN.test('abc')).toBe(false);

    const dto = plainToInstance(DdutSyllabusQueryDto, {
      program: 'CNTT',
      programVersion: '0.1062010',
    });
    expect(await validate(dto)).toHaveLength(0);
  });

  it('rejects pinned syllabus with mismatched courseId or non-null sourceRequestId (P1-05)', async () => {
    curriculumItemFindFirst.mockResolvedValueOnce({
      courseId: 'course-A',
      courseNameSnapshot: null,
      creditsSnapshot: null,
      syllabus: {
        id: 'syl-B',
        courseId: 'course-B',
        status: SyllabusStatus.PUBLISHED,
        revisionNumber: 1,
        sourceRequestId: null,
      },
    });
    await expect(
      service.syllabus('IT1010', { program: 'CNTT', programVersion: '1.0' }),
    ).rejects.toMatchObject({ code: 'API_SYLLABUS_NOT_ISSUED' });

    curriculumItemFindFirst.mockResolvedValueOnce({
      courseId: 'course-A',
      courseNameSnapshot: null,
      creditsSnapshot: null,
      syllabus: {
        id: 'syl-copy',
        courseId: 'course-A',
        status: SyllabusStatus.PUBLISHED,
        revisionNumber: 2,
        sourceRequestId: 'cr-1',
      },
    });
    await expect(
      service.syllabus('IT1010', { program: 'CNTT', programVersion: '1.0' }),
    ).rejects.toMatchObject({ code: 'API_SYLLABUS_NOT_ISSUED' });
  });

  it('strips unexpected keys and rejects arrays in timeAllocation (P1-06)', async () => {
    const baseSyllabus = {
      revisionNumber: 2,
      publishedAt: new Date('2026-09-01T00:00:00.000Z'),
      courseDescription: 'Mô tả',
      objectives: null,
      teachingMethods: null,
      assessmentMethods: null,
      references: null,
      primaryReferences: null,
      studentDuties: null,
      academicEthics: null,
      otherContent: null,
      course: {
        courseCode: 'IT1010',
        courseName: 'Nhập môn lập trình',
        credits: new Prisma.Decimal('3.00'),
        lecturers: [],
      },
      clos: [],
      weeklyContents: [],
      assessmentComponents: [],
      attachments: [],
    };
    syllabusFindUniqueOrThrow.mockResolvedValueOnce({
      ...baseSyllabus,
      timeAllocation: {
        theory: 30,
        practice: '15 tiết',
        selfStudy: null,
        courseId: 'cuid_leak',
        extra: 'bad',
      },
    });
    const res = await service.syllabus('IT1010', {
      program: 'CNTT',
      programVersion: '1.0',
    });
    expect(res.syllabus.timeAllocation).toEqual({
      theory: 30,
      practice: '15 tiết',
      selfStudy: null,
    });

    syllabusFindUniqueOrThrow.mockResolvedValueOnce({
      ...baseSyllabus,
      timeAllocation: ['not', 'an', 'object'],
    });
    const resArr = await service.syllabus('IT1010', {
      program: 'CNTT',
      programVersion: '1.0',
    });
    expect(resArr.syllabus.timeAllocation).toBeNull();
  });

  it('throws SEMESTER_START_UNKNOWN when cohort assignment semester has null startDate (P1-01)', async () => {
    semesterFindFirst.mockResolvedValueOnce({
      semesterCode: '2610',
      startDate: new Date('2026-08-10T00:00:00.000Z'),
    });
    cohortFindFirst.mockResolvedValueOnce({ id: 'c1', cohortCode: 'K2025' });
    cohortVersionFindMany.mockResolvedValueOnce([
      {
        id: 'cv1',
        createdAt: new Date('2025-08-01T00:00:00.000Z'),
        fromSemester: { semesterCode: '2510', startDate: null },
        programVersion: {
          programName: 'CNTT',
          majorCode: '748',
          majorName: 'CNTT',
          versionNumber: '1.0',
          status: ProgramVersionStatus.ACTIVE,
          decisionNumber: null,
          totalCredits: new Prisma.Decimal('150'),
          effectiveSemester: { semesterCode: '2510' },
          _count: { tracks: 0 },
          program: {
            programCode: 'CNTT',
            faculty: { unitCode: '102', unitName: 'Khoa CNTT' },
          },
        },
      },
    ]);
    await expect(
      service.programCatalog(
        Object.assign(new DdutProgramCatalogQueryDto(), {
          cohortCode: 'K2025',
          semesterCode: '2610',
          page: 1,
          pageSize: 20,
        }),
      ),
    ).rejects.toMatchObject({ code: 'SEMESTER_START_UNKNOWN' });
  });
});

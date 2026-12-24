import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CourseRelationType,
  CourseStatus,
  CourseType,
  Prisma,
  SyllabusMaterialKind,
  SyllabusStatus,
} from '../../generated/prisma/client.js';
import type { PrismaService } from '../../shared/prisma/prisma.service.js';
import { DdutApiService } from './ddut-api.service.js';
import { DdutCoursesService } from './ddut-courses.service.js';
import { DdutCourseCatalogQueryDto } from './dto/ddut-api.dto.js';

const FORBIDDEN_ID_KEYS = [
  'id',
  'itemId',
  'courseId',
  'programVersionId',
  'programId',
  'semesterId',
  'curriculumItemId',
  'groupId',
  'equivalenceGroupId',
  'electiveGroupId',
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
  let programVersionFindFirst: ReturnType<typeof vi.fn>;
  let curriculumItemFindFirst: ReturnType<typeof vi.fn>;
  let syllabusFindUniqueOrThrow: ReturnType<typeof vi.fn>;
  let service: DdutApiService;

  beforeEach(() => {
    courseFindMany = vi.fn().mockResolvedValue([]);
    courseCount = vi.fn().mockResolvedValue(0);
    courseFindFirst = vi.fn().mockResolvedValue(null);
    programVersionFindFirst = vi.fn().mockResolvedValue({
      id: 'cuid_version_internal',
      versionNumber: '1.0',
    });
    curriculumItemFindFirst = vi.fn().mockResolvedValue({
      syllabus: {
        id: 'cuid_syllabus_internal',
        status: SyllabusStatus.PUBLISHED,
        revisionNumber: 2,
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
      course: {
        courseCode: 'IT1010',
        courseName: 'Nhập môn lập trình',
        credits: new Prisma.Decimal('3.00'),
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

    const prisma = {
      course: {
        findMany: courseFindMany,
        count: courseCount,
        findFirst: courseFindFirst,
      },
      programVersion: { findFirst: programVersionFindFirst },
      curriculumItem: { findFirst: curriculumItemFindFirst },
      syllabus: { findUniqueOrThrow: syllabusFindUniqueOrThrow },
      $transaction: vi.fn(async (arg: unknown) => {
        if (Array.isArray(arg)) return Promise.all(arg);
        if (typeof arg === 'function') return arg(prisma);
        return arg;
      }),
    } as unknown as PrismaService;

    const coursesService = new DdutCoursesService(prisma);
    service = new DdutApiService(prisma, coursesService);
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
      courseNameSnapshot: 'Tên cũ',
      creditsSnapshot: new Prisma.Decimal(2),
      syllabus: {
        id: 'pin',
        status: SyllabusStatus.HISTORICAL,
        revisionNumber: 2,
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
});

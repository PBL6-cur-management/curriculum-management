import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CourseRelationType,
  CourseStatus,
  Prisma,
  ProgramVersionStatus,
  SyllabusStatus,
} from '../../generated/prisma/client.js';
import type { AccessContext } from '../../shared/authz/access-context.js';
import {
  assertDirectEdit,
  EDIT_PATH,
  editPathFor,
} from '../../shared/authz/edit-path.js';
import {
  PERMISSIONS,
  type PermissionCode,
} from '../../shared/authz/permission-codes.js';
import { canEditCopy } from '../../shared/change-requests/request-draft.js';
import type { Env } from '../../shared/config/env.validation.js';
import { CourseUsageReader } from '../../shared/courses/course-usage.reader.js';
import { rowCourse } from '../../shared/curriculum/row-course.js';
import { AppException } from '../../shared/exception/app.exception.js';
import {
  ATTACHMENT_FILE_TYPES,
  BYTES_PER_MB,
} from '../../shared/files/attachment-types.js';
import { PrismaService } from '../../shared/prisma/prisma.service.js';
import { HOME_FACULTY_CODE } from '../../shared/org-units/home-faculty.js';
import { programTarget } from '../../shared/programs/program-target.js';
import { toSemesterDto } from '../../shared/releases/semester.dto.js';
import { toIsoDay } from '../../shared/time/today.js';
import { revisionForItems } from '../../shared/syllabi/revision-for-items.js';
import { mapUniqueViolation } from '../../shared/prisma/unique-violation.js';
import { sanitizeRichText } from '../../shared/rich-text/sanitize-rich-text.js';
import {
  assertCourseVisible,
  assertCourseAssignment,
  assertCopyReadable,
  assignedToCourse,
  syllabusTarget,
  lockDraftForWrite,
  SYLLABUS_COURSE_SELECT,
  seesDrafts,
  syllabusEditState,
  type SyllabusCourseRow,
} from './syllabus-access.js';
import type { AttachmentRulesDto } from './syllabus-attachment.dto.js';
import {
  SYLLABUS_INCLUDE,
  toSyllabusCourseDto,
  toSyllabusDto,
  type CourseSyllabusDto,
  type SyllabusDto,
  type SyllabusHistoryItemDto,
} from './syllabus.dto.js';
import { SYLLABUS_ERRORS, SYLLABUS_LIMITS } from './syllabus.errors.js';
import {
  SYLLABUS_SECTION_FIELDS,
  type UpdateSyllabusDto,
} from './update-syllabus.dto.js';

const DEFAULT_ACADEMIC_ETHICS =
  '<p>1. Các bài tập, dự án, báo cáo phải do chính sinh viên thực hiện; nghiêm cấm mọi hình thức sao chép, đạo văn hoặc nhờ người khác làm hộ.</p>' +
  '<p>2. Khi sử dụng tài liệu tham khảo hoặc công cụ hỗ trợ (bao gồm công cụ AI tạo sinh), sinh viên phải trích dẫn rõ nguồn và tuân thủ quy định của giảng viên.</p>' +
  '<p>3. Mọi hành vi gian lận trong kiểm tra, thi cử và đánh giá học phần sẽ bị xử lý theo Quy chế đào tạo hiện hành của Trường Đại học Bách khoa – Đại học Đà Nẵng.</p>';

// Adding a signed file to a published revision needs the same cell as editing the syllabus, over this course.
export function canAttachTo(
  access: AccessContext,
  course: SyllabusCourseRow,
): boolean {
  return (
    assignedToCourse(access, course) &&
    access.modeFor(PERMISSIONS.SYLLABUS_EDIT, syllabusTarget(course)) !== null
  );
}

@Injectable()
export class SyllabiService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usage: CourseUsageReader,
    private readonly config: ConfigService<Env, true>,
  ) {}

  // Always answers for a visible course: both revisions may be null ("chưa có đề cương", US-038 AC3).
  // With requestId the answer shows that request's working copy as the Draft; the published revision is unchanged.
  async forCourse(
    courseId: string,
    access: AccessContext,
    requestId?: string,
    versionId?: string,
  ): Promise<CourseSyllabusDto> {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: SYLLABUS_COURSE_SELECT,
    });
    assertCourseVisible(course, access);
    if (versionId) return this.forVersion(course, versionId, access);
    const revisions = await this.prisma.syllabus.findMany({
      where: {
        courseId,
        status: {
          in: [
            SyllabusStatus.PUBLISHED,
            SyllabusStatus.PENDING,
            SyllabusStatus.DRAFT,
          ],
        },
        sourceRequestId: null,
      },
      include: SYLLABUS_INCLUDE,
      orderBy: [
        { effectiveSemester: { startDate: 'asc' } },
        { revisionNumber: 'desc' },
      ],
    });
    const copy = requestId
      ? await this.findCopy(courseId, requestId, access)
      : null;
    const isForeign = course.ownerFaculty.unitCode !== HOME_FACULTY_CODE;
    const assigned = assignedToCourse(access, course);
    const copyEditable = (permission: PermissionCode) =>
      assigned &&
      copy !== null &&
      copy.sourceRequest !== null &&
      canEditCopy(
        access,
        permission,
        syllabusTarget(course),
        copy.sourceRequest,
        isForeign,
      );
    const state = await syllabusEditState(this.prisma, course);
    const editPath = !assigned
      ? null
      : copy
        ? copyEditable(PERMISSIONS.SYLLABUS_EDIT)
          ? EDIT_PATH.DIRECT
          : EDIT_PATH.VIA_REQUEST
        : editPathFor(
            access,
            PERMISSIONS.SYLLABUS_EDIT,
            syllabusTarget(course),
            state,
          );
    const gradingEditPath = !assigned
      ? null
      : copy
        ? copyEditable(PERMISSIONS.GRADING_FORMULA_EDIT)
          ? EDIT_PATH.DIRECT
          : access.modeFor(
                PERMISSIONS.GRADING_FORMULA_EDIT,
                syllabusTarget(course),
              ) !== null
            ? EDIT_PATH.VIA_REQUEST
            : null
        : editPathFor(
            access,
            PERMISSIONS.GRADING_FORMULA_EDIT,
            syllabusTarget(course),
            state,
          );
    const published =
      revisions.find((row) => row.status === SyllabusStatus.PUBLISHED) ?? null;
    const draft = copy
      ? copy
      : seesDrafts(access)
        ? (revisions.find((row) => row.status === SyllabusStatus.DRAFT) ?? null)
        : null;
    const hasAnyRevision = revisions.length > 0 || state.released;
    const canDeleteFrom = (uploadedById: string) =>
      uploadedById === access.userId && editPath === EDIT_PATH.DIRECT;
    return {
      course: toSyllabusCourseDto(course),
      programsUsing: await this.usage.programsUsing(courseId),
      pendingRevisions: revisions
        .filter((row) => row.status === SyllabusStatus.PENDING)
        .map((row) => toSyllabusDto(row, () => false)),
      published: published && toSyllabusDto(published, () => false),
      draft: draft && toSyllabusDto(draft, canDeleteFrom),
      canCreate:
        copy === null &&
        !hasAnyRevision &&
        course.status !== CourseStatus.CANCELLED &&
        editPath === EDIT_PATH.DIRECT,
      canEditClos: copy
        ? copyEditable(PERMISSIONS.CLO_EDIT)
        : assigned &&
          draft !== null &&
          editPathFor(
            access,
            PERMISSIONS.CLO_EDIT,
            syllabusTarget(course),
            state,
          ) === EDIT_PATH.DIRECT,
      editPath,
      gradingEditPath,
      canEditGradingFormula:
        draft !== null && gradingEditPath === EDIT_PATH.DIRECT,
      attachmentRules: this.attachmentRules(),
      canAttachToPublished: published !== null && canAttachTo(access, course),
      version: null,
    };
  }

  // A course-only URL is unambiguous only when every matching track points at
  // the same revision. Only a draft program can preview an unpinned syllabus.
  private async forVersion(
    course: SyllabusCourseRow,
    versionId: string,
    access: AccessContext,
  ): Promise<CourseSyllabusDto> {
    const version = await this.prisma.programVersion.findFirst({
      where: {
        id: versionId,
        sourceRequestId: null,
        curriculumItems: { some: { courseId: course.id } },
      },
      select: {
        id: true,
        status: true,
        versionNumber: true,
        programName: true,
        program: { select: { id: true, facultyId: true, programCode: true } },
        curriculumItems: {
          // Read the version's names for neighbours and both directions of a
          // corequisite. Only relevant edges are needed for the syllabus.
          select: {
            id: true,
            courseId: true,
            courseNameSnapshot: true,
            creditsSnapshot: true,
            course: { select: { courseCode: true, courseName: true } },
            syllabusId: true,
            isElective: true,
            plannedSemester: true,
            requisites: {
              where: {
                OR: [
                  { item: { courseId: course.id } },
                  {
                    sourceCourseId: course.id,
                    relationType: CourseRelationType.COREQUISITE,
                  },
                ],
              },
              select: {
                relationType: true,
                sourceCourseId: true,
                sourceCourse: {
                  select: { courseCode: true, courseName: true },
                },
              },
            },
          },
        },
      },
    });
    if (
      !version ||
      (version.status === ProgramVersionStatus.DRAFT && !seesDrafts(access))
    ) {
      throw new AppException(SYLLABUS_ERRORS.SYLLABUS_NOT_FOUND);
    }
    access.assertCan(PERMISSIONS.PROGRAM_VIEW, programTarget(version.program));
    const items = version.curriculumItems.filter(
      (item) => item.courseId === course.id,
    );
    const [first] = items;
    if (!first) throw new AppException(SYLLABUS_ERRORS.SYLLABUS_NOT_FOUND);
    const revisions = await revisionForItems(
      this.prisma,
      items,
      version.status,
    );
    const revision = revisions.get(first.id);
    const row =
      revision &&
      items.every((item) => revisions.get(item.id)?.id === revision.id)
        ? await this.prisma.syllabus.findUniqueOrThrow({
            where: { id: revision.id, AND: [{ sourceRequestId: null }] },
            include: SYLLABUS_INCLUDE,
          })
        : null;
    const names = new Map(
      version.curriculumItems.map((entry) => [
        entry.courseId,
        entry.courseNameSnapshot,
      ]),
    );
    const versionCourse = rowCourse({ ...first, course });
    versionCourse.relationsAsTarget = items.flatMap((item) =>
      item.requisites.map(({ relationType, sourceCourseId, sourceCourse }) => ({
        relationType,
        sourceCourse: {
          courseCode: sourceCourse.courseCode,
          courseName: names.get(sourceCourseId) ?? sourceCourse.courseName,
        },
      })),
    );
    versionCourse.relationsAsSource = version.curriculumItems
      .filter((entry) =>
        entry.requisites.some(
          (edge) =>
            edge.sourceCourseId === course.id &&
            edge.relationType === CourseRelationType.COREQUISITE,
        ),
      )
      .map((entry) => ({
        relationType: CourseRelationType.COREQUISITE,
        targetCourse: {
          courseCode: entry.course.courseCode,
          courseName: entry.courseNameSnapshot ?? entry.course.courseName,
        },
      }));
    return {
      course: toSyllabusCourseDto(versionCourse),
      // Sections 7 and 12 belong to this version, even after it leaves active use.
      programsUsing: items.map((entry) => ({
        curriculumItemId: entry.id,
        versionId: version.id,
        isElective: entry.isElective,
        programId: version.program.id,
        programCode: version.program.programCode,
        programName: version.programName,
        versionLabel: version.versionNumber,
        plannedSemester: entry.plannedSemester,
      })),
      published:
        row && row.status !== SyllabusStatus.PENDING
          ? toSyllabusDto(row, () => false)
          : null,
      pendingRevisions:
        row?.status === SyllabusStatus.PENDING
          ? [toSyllabusDto(row, () => false)]
          : [],
      draft: null,
      canCreate: false,
      canEditClos: false,
      editPath: null,
      gradingEditPath: null,
      canEditGradingFormula: false,
      attachmentRules: this.attachmentRules(),
      canAttachToPublished:
        row !== null &&
        row.status !== SyllabusStatus.PENDING &&
        row.status !== SyllabusStatus.DRAFT &&
        canAttachTo(access, course),
      version: {
        id: version.id,
        programId: version.program.id,
        programCode: version.program.programCode,
        versionNumber: version.versionNumber,
      },
    };
  }

  // All revisions of a course (newest first), excluding unmerged CR working copies.
  async history(
    courseId: string,
    access: AccessContext,
  ): Promise<SyllabusHistoryItemDto[]> {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: SYLLABUS_COURSE_SELECT,
    });
    assertCourseVisible(course, access);
    const rows = await this.prisma.syllabus.findMany({
      where: {
        courseId,
        sourceRequestId: null,
        ...(!seesDrafts(access) && { status: { not: SyllabusStatus.DRAFT } }),
      },
      include: {
        effectiveSemester: true,
        _count: { select: { attachments: true } },
      },
      orderBy: [
        { revisionNumber: { sort: 'desc', nulls: 'last' } },
        { createdAt: 'desc' },
        { id: 'desc' },
      ],
    });
    return rows.map((row) => ({
      id: row.id,
      revisionNumber: row.revisionNumber,
      status: row.status,
      effectiveSemester: row.effectiveSemester
        ? toSemesterDto(row.effectiveSemester)
        : null,
      documentNumber: row.documentNumber ?? null,
      signedDate: row.signedDate ? toIsoDay(row.signedDate) : null,
      publishedAt: row.publishedAt?.toISOString() ?? null,
      originRequestId: row.originRequestId ?? null,
      attachmentCount: row._count.attachments,
    }));
  }

  // Fetch a specific syllabus revision (including HISTORICAL) by id for a course.
  async revision(
    courseId: string,
    syllabusId: string,
    access: AccessContext,
  ): Promise<SyllabusDto> {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: SYLLABUS_COURSE_SELECT,
    });
    assertCourseVisible(course, access);
    const row = await this.prisma.syllabus.findFirst({
      where: { id: syllabusId, courseId, sourceRequestId: null },
      include: SYLLABUS_INCLUDE,
    });
    if (!row || (row.status === SyllabusStatus.DRAFT && !seesDrafts(access))) {
      throw new AppException(SYLLABUS_ERRORS.SYLLABUS_NOT_FOUND);
    }
    return toSyllabusDto(row, () => false);
  }

  // DC-01: the first revision, as a Draft. Any existing revision makes this a conflict.
  async create(
    courseId: string,
    access: AccessContext,
  ): Promise<CourseSyllabusDto> {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: SYLLABUS_COURSE_SELECT,
    });
    assertCourseVisible(course, access);
    assertCourseAssignment(access, course);
    assertDirectEdit(
      access,
      PERMISSIONS.SYLLABUS_EDIT,
      syllabusTarget(course),
      await syllabusEditState(this.prisma, course),
    );
    if (course.status === CourseStatus.CANCELLED) {
      throw new AppException(SYLLABUS_ERRORS.COURSE_CANCELLED);
    }
    if (
      (await this.prisma.syllabus.count({
        where: { courseId, sourceRequestId: null },
      })) > 0
    ) {
      throw new AppException(SYLLABUS_ERRORS.SYLLABUS_ALREADY_EXISTS);
    }
    try {
      await this.prisma.syllabus.create({
        data: {
          courseId,
          revisionNumber: SYLLABUS_LIMITS.FIRST_REVISION,
          status: SyllabusStatus.DRAFT,
          academicEthics: DEFAULT_ACADEMIC_ETHICS,
        },
      });
    } catch (error) {
      throw mapUniqueViolation(
        error,
        SYLLABUS_ERRORS.SYLLABUS_ALREADY_EXISTS,
        'courseId',
      );
    }
    return this.forCourse(courseId, access);
  }

  // DC-02: only the sections present in the body change; each is sanitized, empty becomes null.
  // Locks the Syllabus row inside a transaction and re-verifies DRAFT status before writing (P0-12).
  async update(
    syllabusId: string,
    dto: UpdateSyllabusDto,
    access: AccessContext,
  ): Promise<SyllabusDto> {
    const data: Prisma.SyllabusUpdateInput = {};
    for (const field of SYLLABUS_SECTION_FIELDS) {
      if (dto[field] !== undefined) {
        data[field] = sanitizeRichText(dto[field]);
      }
    }
    if (dto.timeAllocation !== undefined) {
      data.timeAllocation =
        dto.timeAllocation === null
          ? Prisma.JsonNull
          : (dto.timeAllocation as unknown as Prisma.InputJsonValue);
    }
    if (dto.approvalSigners !== undefined) {
      data.approvalSigners =
        dto.approvalSigners === null
          ? Prisma.JsonNull
          : (dto.approvalSigners as unknown as Prisma.InputJsonValue);
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      await lockDraftForWrite(tx, syllabusId, access);
      return tx.syllabus.update({
        where: { id: syllabusId },
        data,
        include: SYLLABUS_INCLUDE,
      });
    });
    return toSyllabusDto(
      updated,
      (uploadedById) => uploadedById === access.userId,
    );
  }

  // A working copy requires access to the request itself.
  private async findCopy(
    courseId: string,
    requestId: string,
    access: AccessContext,
  ) {
    const copy = seesDrafts(access)
      ? await this.prisma.syllabus.findFirst({
          where: { courseId, sourceRequestId: requestId },
          include: SYLLABUS_INCLUDE,
        })
      : null;
    if (!copy) {
      throw new AppException(SYLLABUS_ERRORS.SYLLABUS_NOT_FOUND);
    }
    await assertCopyReadable(this.prisma, access, copy);
    return copy;
  }

  attachmentRules(): AttachmentRulesDto {
    return {
      maxBytes:
        this.config.get('ATTACHMENT_MAX_MB', { infer: true }) * BYTES_PER_MB,
      fileTypes: ATTACHMENT_FILE_TYPES,
    };
  }
}

import { Injectable, Logger, Optional } from '@nestjs/common';
import {
  ChangeRequestStatus,
  CourseRelationType,
  CourseStatus,
  Prisma,
  SyllabusStatus,
} from '../../generated/prisma/client.js';
import type { AccessContext } from '../../shared/authz/access-context.js';
import {
  assertDirectEdit,
  editPathFor,
  type EditState,
} from '../../shared/authz/edit-path.js';
import { PERMISSIONS } from '../../shared/authz/permission-codes.js';
import {
  courseDetailScopeWhere,
  courseScopeWhere,
  resolveRoleResourceScope,
} from '../../shared/authz/role-resource-scope.js';
import {
  AUTO_CODE_RETRY_ATTEMPTS,
  facultyPrefix3,
  isPrismaUniqueViolation,
  nextSequentialCode,
} from '../../shared/codes/auto-code.js';
import {
  assertCourseOwners,
  type Owners,
} from '../../shared/courses/course.writer.js';
import { courseEditState } from '../../shared/courses/course-edit-state.js';
import { courseTarget } from '../../shared/courses/course-target.js';
import { CourseUsageReader } from '../../shared/courses/course-usage.reader.js';
import {
  RELATED_COURSE_SELECT,
  toRelatedCourseDto,
} from '../../shared/courses/related-course.js';
import { AppException } from '../../shared/exception/app.exception.js';
import { COMMON_ERRORS } from '../../shared/exception/error-codes.js';
import { HOME_FACULTY_CODE } from '../../shared/org-units/home-faculty.js';
import { toPage, toSkipTake, type Page } from '../../shared/pagination/page.js';
import { PrismaService } from '../../shared/prisma/prisma.service.js';
import { mapUniqueViolation } from '../../shared/prisma/unique-violation.js';
import { toIsoDay } from '../../shared/time/today.js';
import type { CourseHistoryDto } from './course-history.dto.js';
import { CourseLecturersService } from './course-lecturers.service.js';
import {
  COURSE_TRANSITION,
  COURSE_TRANSITIONS,
  type CourseTransition,
} from './course-status.js';
import { CourseQueryDto } from './course-query.dto.js';
import {
  COURSE_INCLUDE,
  toCourseSummaryDto,
  type CourseDetailDto,
  type CourseRow,
  type CourseSummaryDto,
} from './course.dto.js';
import { COURSE_ERRORS } from './courses.errors.js';
import { CreateCourseDto } from './create-course.dto.js';
import { UpdateCourseDto } from './update-course.dto.js';

@Injectable()
export class CoursesService {
  private readonly logger = new Logger(CoursesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly usage: CourseUsageReader,
    @Optional() private readonly courseLecturers?: CourseLecturersService,
  ) {}

  async list(
    query: CourseQueryDto,
    access: AccessContext,
  ): Promise<Page<CourseSummaryDto>> {
    const where = await this.listWhere(query, access);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.course.findMany({
        where,
        include: COURSE_INCLUDE,
        orderBy: [{ [query.sort]: query.order }, { id: 'desc' }],
        ...toSkipTake(query),
      }),
      this.prisma.course.count({ where }),
    ]);
    return toPage(
      rows.map((row) => toCourseSummaryDto(row, access.isPublicDemo)),
      total,
      query,
    );
  }

  async detail(
    courseId: string,
    access: AccessContext,
  ): Promise<CourseDetailDto> {
    const row = await this.findVisibleOrThrow(courseId, access);
    return this.toDetail(row, access);
  }

  async create(
    dto: CreateCourseDto,
    access: AccessContext,
  ): Promise<CourseDetailDto> {
    const owners = await this.assertOwners(
      dto.ownerFacultyId,
      dto.ownerGroupId ?? null,
    );
    assertDirectEdit(
      access,
      PERMISSIONS.COURSE_EDIT,
      courseTarget(owners),
      newObjectState(owners),
    );
    await this.assertKnowledgeBlock(dto.knowledgeBlockId);
    const manualCode = dto.courseCode?.trim().toUpperCase() || null;
    const maxAttempts = manualCode ? 1 : AUTO_CODE_RETRY_ATTEMPTS;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const courseCode =
        manualCode ?? (await this.generateCourseCode(owners.ownerFacultyCode));
      try {
        const row = await this.prisma.course.create({
          data: {
            courseCode,
            courseSymbol: dto.courseSymbol ?? null,
            courseName: dto.courseName,
            englishName: dto.englishName ?? null,
            credits: new Prisma.Decimal(dto.credits),
            courseType: dto.courseType,
            knowledgeBlockId: dto.knowledgeBlockId ?? null,
            isCore: dto.isCore ?? false,
            ownerFacultyId: owners.ownerFacultyId,
            ownerGroupId: owners.ownerGroupId,
          },
          include: COURSE_INCLUDE,
        });
        this.logger.log(`Course ${row.courseCode} created by ${access.userId}`);
        return await this.toDetail(row, access);
      } catch (error) {
        if (
          !manualCode &&
          isPrismaUniqueViolation(error) &&
          attempt < maxAttempts
        ) {
          continue;
        }
        throw mapUniqueViolation(
          error,
          COURSE_ERRORS.COURSE_CODE_TAKEN,
          'courseCode',
        );
      }
    }
    throw new AppException(COURSE_ERRORS.COURSE_CODE_TAKEN);
  }

  private async generateCourseCode(facultyUnitCode?: string): Promise<string> {
    const prefix = facultyPrefix3(facultyUnitCode);
    const existing = await this.prisma.course.findMany({
      where: { courseCode: { startsWith: prefix } },
      select: { courseCode: true },
    });
    return nextSequentialCode(
      existing.map((item) => item.courseCode),
      prefix,
      4,
    );
  }

  async update(
    courseId: string,
    dto: UpdateCourseDto,
    access: AccessContext,
  ): Promise<CourseDetailDto> {
    const current = await this.findOrThrow(courseId);
    if (current.status === CourseStatus.CANCELLED) {
      throw new AppException(COURSE_ERRORS.COURSE_CANCELLED);
    }
    assertDirectEdit(
      access,
      PERMISSIONS.COURSE_EDIT,
      courseTarget(current),
      await courseEditState(this.usage, current),
    );
    const nextFacultyId = dto.ownerFacultyId ?? current.ownerFacultyId;
    const nextGroupId =
      dto.ownerGroupId === undefined ? current.ownerGroupId : dto.ownerGroupId;
    const ownersChange =
      nextFacultyId !== current.ownerFacultyId ||
      nextGroupId !== current.ownerGroupId;
    const owners = ownersChange
      ? await this.assertOwners(nextFacultyId, nextGroupId)
      : null;
    if (owners) {
      // Moving a course into another group or faculty needs the right on the destination too.
      assertDirectEdit(
        access,
        PERMISSIONS.COURSE_EDIT,
        courseTarget(owners),
        newObjectState(owners),
      );
    }
    await this.assertKnowledgeBlock(dto.knowledgeBlockId);
    const row = await this.prisma.course.update({
      where: { id: courseId },
      data: {
        courseSymbol: dto.courseSymbol,
        courseName: dto.courseName,
        englishName: dto.englishName,
        credits:
          dto.credits === undefined
            ? undefined
            : new Prisma.Decimal(dto.credits),
        courseType: dto.courseType,
        knowledgeBlockId: dto.knowledgeBlockId,
        isCore: dto.isCore,
        ownerFacultyId: owners?.ownerFacultyId,
        ownerGroupId: owners ? owners.ownerGroupId : undefined,
      },
      include: COURSE_INCLUDE,
    });
    this.logger.log(`Course ${row.courseCode} updated by ${access.userId}`);
    return this.toDetail(row, access);
  }

  async transition(
    courseId: string,
    transition: CourseTransition,
    access: AccessContext,
    options: { replacementCourseId?: string } = {},
  ): Promise<CourseDetailDto> {
    const current = await this.findOrThrow(courseId);
    if (current.status === CourseStatus.CANCELLED) {
      throw new AppException(COURSE_ERRORS.COURSE_CANCELLED);
    }
    // HP-02..HP-04 are R1 actions: the raw mode must be DIRECT, draft-open does not apply (D6).
    if (
      access.assertCan(PERMISSIONS.COURSE_EDIT, courseTarget(current)) !==
      'DIRECT'
    ) {
      throw new AppException(COMMON_ERRORS.CHANGE_REQUEST_REQUIRED);
    }
    const rule = COURSE_TRANSITIONS[transition];
    if (!rule.from.includes(current.status)) {
      throw new AppException(COURSE_ERRORS.STATUS_TRANSITION_INVALID);
    }
    if (
      transition === COURSE_TRANSITION.CANCEL &&
      (await this.isInUse(courseId))
    ) {
      throw new AppException(COURSE_ERRORS.COURSE_IN_USE);
    }
    const row =
      transition === COURSE_TRANSITION.DISCONTINUE
        ? await this.discontinue(current, options.replacementCourseId)
        : await this.prisma.course.update({
            where: { id: courseId },
            data: { status: rule.to },
            include: COURSE_INCLUDE,
          });
    this.logger.log(
      `Course ${row.courseCode} ${transition} by ${access.userId}`,
    );
    return this.toDetail(row, access);
  }

  // The replacement relation and the status change commit together or not at all (D11).
  private discontinue(
    current: CourseRow,
    replacementCourseId: string | undefined,
  ): Promise<CourseRow> {
    return this.prisma.$transaction(async (tx) => {
      if (replacementCourseId) {
        await this.addReplacement(tx, current, replacementCourseId);
      }
      if (!(await this.usage.hasActiveReplacement(current.id, tx))) {
        throw new AppException(COURSE_ERRORS.REPLACEMENT_REQUIRED);
      }
      return tx.course.update({
        where: { id: current.id },
        data: { status: CourseStatus.DISCONTINUED },
        include: COURSE_INCLUDE,
      });
    });
  }

  private async addReplacement(
    tx: Prisma.TransactionClient,
    course: CourseRow,
    replacementCourseId: string,
  ): Promise<void> {
    if (replacementCourseId === course.id) {
      throw new AppException(COURSE_ERRORS.REPLACEMENT_INVALID);
    }
    const replacement = await tx.course.findUnique({
      where: { id: replacementCourseId },
      select: { status: true },
    });
    if (!replacement || replacement.status !== CourseStatus.ACTIVE) {
      throw new AppException(COURSE_ERRORS.REPLACEMENT_INVALID);
    }
    await tx.courseRelation.upsert({
      where: {
        sourceCourseId_targetCourseId_relationType: {
          sourceCourseId: course.id,
          targetCourseId: replacementCourseId,
          relationType: CourseRelationType.REPLACEMENT,
        },
      },
      create: {
        sourceCourseId: course.id,
        targetCourseId: replacementCourseId,
        relationType: CourseRelationType.REPLACEMENT,
      },
      update: {},
    });
  }

  private async listWhere(
    query: CourseQueryDto,
    access: AccessContext,
  ): Promise<Prisma.CourseWhereInput> {
    const and: Prisma.CourseWhereInput[] = [];
    if (query.q) {
      and.push({
        OR: [
          { courseCode: { contains: query.q, mode: 'insensitive' } },
          { courseName: { contains: query.q, mode: 'insensitive' } },
        ],
      });
    }
    if (query.foreign !== undefined) {
      and.push({
        ownerFaculty: {
          unitCode: query.foreign
            ? { not: HOME_FACULTY_CODE }
            : HOME_FACULTY_CODE,
        },
      });
    }
    if (!access.has(PERMISSIONS.COURSE_EDIT)) {
      and.push({ status: { not: CourseStatus.CANCELLED } });
    }
    if (!query.allCatalog) {
      const scopeFilter = courseScopeWhere(
        await resolveRoleResourceScope(this.prisma, access),
      );
      if (Object.keys(scopeFilter).length > 0) {
        and.push(scopeFilter);
      }
    }
    return {
      ownerFacultyId: query.ownerFacultyId,
      ownerGroupId: query.ownerGroupId,
      courseType: query.courseType,
      knowledgeBlockId: query.knowledgeBlockId,
      isCore: query.isCore,
      status: query.status ? { in: query.status } : undefined,
      AND: and,
    };
  }

  async history(
    courseId: string,
    access: AccessContext,
  ): Promise<CourseHistoryDto> {
    const course = await this.findVisibleOrThrow(courseId, access);
    // Match the syllabus revision list: scoped program readers cannot see drafts.
    const seesDrafts = access.scopeFor(PERMISSIONS.PROGRAM_VIEW).all;
    const [revisions, requests] = await Promise.all([
      this.prisma.syllabus.findMany({
        where: {
          courseId: course.id,
          sourceRequestId: null,
          status: {
            in: [
              SyllabusStatus.PUBLISHED,
              SyllabusStatus.PENDING,
              SyllabusStatus.HISTORICAL,
              ...(seesDrafts ? [SyllabusStatus.DRAFT] : []),
            ],
          },
        },
        orderBy: [{ revisionNumber: 'desc' }, { createdAt: 'desc' }],
        select: {
          id: true,
          revisionNumber: true,
          status: true,
          documentNumber: true,
          signedDate: true,
          publishedAt: true,
          effectiveSemester: { select: { semesterCode: true } },
          originRequest: {
            select: { id: true, requestCode: true, title: true },
          },
        },
      }),
      this.prisma.changeRequest.findMany({
        where: {
          courseId: course.id,
          status: {
            in: [ChangeRequestStatus.APPROVED, ChangeRequestStatus.EFFECTIVE],
          },
        },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          requestCode: true,
          requestType: true,
          title: true,
          reason: true,
          status: true,
          decisionNumber: true,
          signedDate: true,
          createdAt: true,
          updatedAt: true,
          createdBy: { select: { fullName: true } },
          effectiveSemester: { select: { semesterCode: true } },
          _count: { select: { items: true } },
        },
      }),
    ]);
    return {
      courseId: course.id,
      courseCode: course.courseCode,
      courseName: course.courseName,
      revisions: revisions.map((rev) => ({
        id: rev.id,
        revisionNumber: rev.revisionNumber,
        status: rev.status,
        isActive: rev.status === SyllabusStatus.PUBLISHED,
        effectiveSemesterCode: rev.effectiveSemester?.semesterCode ?? null,
        documentNumber: rev.documentNumber,
        approvedDate: rev.signedDate ? toIsoDay(rev.signedDate) : null,
        publishedAt: rev.publishedAt ? rev.publishedAt.toISOString() : null,
        originRequestId: rev.originRequest?.id ?? null,
        originRequestCode: rev.originRequest?.requestCode ?? null,
        originRequestTitle: rev.originRequest?.title ?? null,
      })),
      changeRequests: requests.map((req) => ({
        id: req.id,
        requestCode: req.requestCode,
        requestType: req.requestType,
        title: req.title,
        reason: req.reason,
        status: req.status,
        createdByName: req.createdBy.fullName,
        documentNumber: req.decisionNumber,
        approvedDate: req.signedDate ? toIsoDay(req.signedDate) : null,
        effectiveSemesterCode: req.effectiveSemester?.semesterCode ?? null,
        itemCount: req._count.items,
        createdAt: req.createdAt.toISOString(),
        updatedAt: req.updatedAt.toISOString(),
      })),
    };
  }

  private async toDetail(
    row: CourseRow,
    access: AccessContext,
  ): Promise<CourseDetailDto> {
    const cancelled = row.status === CourseStatus.CANCELLED;
    const target = courseTarget(row);
    const [programsUsing, state, equivalenceGroup, canManageLecturers] =
      await Promise.all([
        this.usage.programsUsing(row.id),
        courseEditState(this.usage, row),
        this.equivalents(row),
        this.courseLecturers
          ? this.courseLecturers.canManage(row, access)
          : Promise.resolve(false),
      ]);
    return Object.assign(toCourseSummaryDto(row, access.isPublicDemo), {
      programsUsing,
      editPath: cancelled
        ? null
        : editPathFor(access, PERMISSIONS.COURSE_EDIT, target, state),
      canChangeStatus:
        !cancelled &&
        access.modeFor(PERMISSIONS.COURSE_EDIT, target) === 'DIRECT',
      canManageLecturers: !cancelled && canManageLecturers,
      equivalenceGroup,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    });
  }

  // The group the course belongs to, listing the other members only (US-017 AC1).
  private async equivalents(
    row: CourseRow,
  ): Promise<CourseDetailDto['equivalenceGroup']> {
    if (row.equivalenceGroupId === null) {
      return null;
    }
    const group = await this.prisma.equivalentCourseGroup.findUnique({
      where: { id: row.equivalenceGroupId },
      select: {
        id: true,
        groupCode: true,
        members: {
          where: { id: { not: row.id } },
          select: RELATED_COURSE_SELECT,
          orderBy: { courseCode: 'asc' },
        },
      },
    });
    return group
      ? {
          id: group.id,
          groupCode: group.groupCode,
          members: group.members.map(toRelatedCourseDto),
        }
      : null;
  }

  private async isInUse(courseId: string): Promise<boolean> {
    const [released, results] = await Promise.all([
      this.usage.inReleasedVersion(courseId),
      this.usage.hasStudyResults(courseId),
    ]);
    return released || results;
  }

  private async assertKnowledgeBlock(
    id: string | null | undefined,
  ): Promise<void> {
    if (id == null) return;
    const block = await this.prisma.knowledgeBlock.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!block) {
      throw new AppException(COURSE_ERRORS.KNOWLEDGE_BLOCK_NOT_FOUND, [
        { field: 'knowledgeBlockId', constraints: ['exists'] },
      ]);
    }
  }

  private assertOwners(
    ownerFacultyId: string,
    ownerGroupId: string | null,
  ): Promise<Owners> {
    return assertCourseOwners(this.prisma, ownerFacultyId, ownerGroupId);
  }

  private async findOrThrow(
    courseId: string,
    scope?: Prisma.CourseWhereInput,
  ): Promise<CourseRow> {
    const row = await this.prisma.course.findUnique({
      where: { id: courseId, ...(scope && { AND: [scope] }) },
      include: COURSE_INCLUDE,
    });
    if (!row) {
      throw new AppException(COURSE_ERRORS.COURSE_NOT_FOUND);
    }
    return row;
  }

  private async findVisibleOrThrow(
    courseId: string,
    access: AccessContext,
  ): Promise<CourseRow> {
    const scope =
      access.activeRoleCode !== null
        ? courseDetailScopeWhere(
            await resolveRoleResourceScope(this.prisma, access),
          )
        : undefined;
    const row = await this.findOrThrow(courseId, scope);
    if (
      row.status === CourseStatus.CANCELLED &&
      !access.has(PERMISSIONS.COURSE_EDIT)
    ) {
      throw new AppException(COURSE_ERRORS.COURSE_NOT_FOUND);
    }
    return row;
  }
}

// A course being created or moved is not in any version yet.
function newObjectState(owners: Owners): EditState {
  return { released: false, draftOpenToRequestHolders: !owners.isForeign };
}

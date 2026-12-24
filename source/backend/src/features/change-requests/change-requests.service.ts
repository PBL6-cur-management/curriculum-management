import { Injectable, Logger } from '@nestjs/common';
import {
  ChangeRequestStatus,
  ChangeRequestType,
  RequestOrigin,
  ChangeTargetType,
  type Prisma,
} from '../../generated/prisma/client.js';
import type { AccessContext } from '../../shared/authz/access-context.js';
import { PERMISSIONS } from '../../shared/authz/permission-codes.js';
import { isAcademicOfficeHolder } from '../../shared/change-requests/academic-office.js';
import { REQUEST_DRAFT_ERRORS } from '../../shared/change-requests/change-request.errors.js';
import {
  editPermissionsFor,
  TYPE_TARGETS,
  workspaceKindFor,
} from '../../shared/change-requests/request-kinds.js';
import { AppException } from '../../shared/exception/app.exception.js';
import { COMMON_ERRORS } from '../../shared/exception/error-codes.js';
import { FileStorageService } from '../../shared/files/file-storage.service.js';
import { HOME_FACULTY_CODE } from '../../shared/org-units/home-faculty.js';
import { toPage, toSkipTake, type Page } from '../../shared/pagination/page.js';
import { PrismaService } from '../../shared/prisma/prisma.service.js';
import {
  lockRequest,
  lockSemester,
} from '../../shared/releases/release-locks.js';
import { RELEASE_ERRORS } from '../../shared/releases/release.errors.js';
import { assertCohortsExist } from '../../shared/releases/semester-start.js';
import { waitingBefore } from '../../shared/time/days-since.js';
import { todayDate } from '../../shared/time/today.js';
import { ChangeRequestDetailReader } from './change-request-detail.reader.js';
import { CHANGE_REQUEST_ERRORS } from './change-request-feature.errors.js';
import {
  REQUEST_SUMMARY_SELECT,
  toSummaryDto,
} from './change-request.mapper.js';
import {
  ChangeRequestQueryDto,
  CreateChangeRequestDto,
  UpdateChangeRequestDto,
} from './change-request.dto.js';
import { REQUEST_CODE } from './change-request.constants.js';
import type {
  ChangeRequestDetailDto,
  ChangeRequestSummaryDto,
  ConflictDto,
} from './change-request-response.dto.js';
import {
  creationPermission,
  draftCreationError,
} from './draft-creation-permission.js';
import { ConflictFinder } from './conflict-finder.js';
import {
  RequestTargetResolver,
  targetKey,
  type ResolvedTarget,
} from './request-target.resolver.js';
import {
  findVisibleRequest,
  visibleWhere,
  type RequestCore,
} from './request-visibility.js';
import { WorkingCopyService } from './working-copy.service.js';

@Injectable()
export class ChangeRequestsService {
  private readonly logger = new Logger(ChangeRequestsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly targets: RequestTargetResolver,
    private readonly copies: WorkingCopyService,
    private readonly conflicts: ConflictFinder,
    private readonly files: FileStorageService,
    private readonly details: ChangeRequestDetailReader,
  ) {}

  async list(
    query: ChangeRequestQueryDto,
    access: AccessContext,
  ): Promise<Page<ChangeRequestSummaryDto>> {
    const where: Prisma.ChangeRequestWhereInput = {
      AND: [
        visibleWhere(access),
        {
          ...(query.status && { status: query.status }),
          ...(query.requestType && { requestType: query.requestType }),
          ...(query.origin && { origin: query.origin }),
          ...(query.createdById && { createdById: query.createdById }),
          ...(query.mine && { createdById: access.userId }),
          // Only PENDING_* rows have levelEnteredAt, so the filter implies them. "N days or more" includes day N.
          ...(query.minDaysWaiting && {
            levelEnteredAt: {
              lt: waitingBefore(query.minDaysWaiting),
            },
          }),
        },
      ],
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.changeRequest.findMany({
        where,
        select: REQUEST_SUMMARY_SELECT,
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        ...toSkipTake(query),
      }),
      this.prisma.changeRequest.count({ where }),
    ]);
    return toPage(rows.map(toSummaryDto), total, query);
  }

  async create(
    dto: CreateChangeRequestDto,
    access: AccessContext,
  ): Promise<ChangeRequestDetailDto> {
    if (!TYPE_TARGETS[dto.requestType].includes(dto.targetType)) {
      throw new AppException(CHANGE_REQUEST_ERRORS.TYPE_TARGET_MISMATCH);
    }
    // The permission first, so a caller who may not create this kind of request learns that before the target is looked up.
    if (!access.has(creationPermission(dto.requestType)))
      throw new AppException(COMMON_ERRORS.PERMISSION_DENIED);
    if (
      dto.requestType === ChangeRequestType.COURSE_RELATION &&
      dto.cohortIds?.length
    ) {
      throw new AppException(RELEASE_ERRORS.COHORTS_NOT_ALLOWED);
    }
    const target = await this.targets.resolve(dto.targetType, dto.targetId);
    const key = targetKey(target);
    await assertLecturer(this.prisma, access, key);
    assertCanCreate(access, dto.requestType, dto.targetType, target);
    const today = todayDate();
    const id = await this.prisma.$transaction(async (tx) => {
      await checkSemester(tx, dto.effectiveSemesterId);
      if (dto.cohortIds && dto.cohortIds.length > 0) {
        await assertCohortsExist(tx, dto.cohortIds);
      }
      const request = await tx.changeRequest.create({
        data: {
          requestCode: await nextRequestCode(tx),
          requestType: dto.requestType,
          targetType: dto.targetType,
          targetCode: target.code,
          ...key,
          createdById: access.userId,
          title: dto.title,
          reason: dto.reason,
          origin: dto.origin,
          basisDocumentNumber: dto.basisDocumentNumber ?? null,
          ...(dto.effectiveSemesterId !== undefined && {
            effectiveSemesterId: dto.effectiveSemesterId ?? null,
          }),
          // Stored now: F-15 decides who may release into a started semester from the day of creation, not from today's roles.
          createdByAcademicOffice: await isAcademicOfficeHolder(
            tx,
            access.userId,
            today,
          ),
        },
        select: {
          id: true,
          requestType: true,
          targetType: true,
          programId: true,
          courseId: true,
        },
      });
      if (dto.cohortIds && dto.cohortIds.length > 0) {
        await tx.changeRequestCohort.createMany({
          data: dto.cohortIds.map((cohortId) => ({
            changeRequestId: request.id,
            cohortId,
          })),
        });
      }
      await this.copies.create(tx, request);
      return request.id;
    });
    this.logger.log(
      `Change request ${id} (${dto.requestType}) created by ${access.userId}`,
    );
    return this.details.read(id, access);
  }

  async update(
    id: string,
    dto: UpdateChangeRequestDto,
    access: AccessContext,
  ): Promise<ChangeRequestDetailDto> {
    const row = await this.findOwnDraft(id, access);
    const isCourseRelation =
      row.requestType === ChangeRequestType.COURSE_RELATION;
    if (isCourseRelation && dto.cohortIds?.length) {
      throw new AppException(RELEASE_ERRORS.COHORTS_NOT_ALLOWED);
    }
    // Clear cohort choices left on older drafts when they are edited.
    const cohortIds = isCourseRelation ? [] : (dto.cohortIds ?? undefined);
    const origin = dto.origin ?? row.origin;
    const basis =
      dto.basisDocumentNumber !== undefined
        ? dto.basisDocumentNumber
        : row.basisDocumentNumber;
    if (origin === RequestOrigin.UNIVERSITY && !basis) {
      throw new AppException(CHANGE_REQUEST_ERRORS.BASIS_REQUIRED);
    }
    const updateData: Prisma.ChangeRequestUpdateManyMutationInput = {
      title: dto.title,
      reason: dto.reason,
      origin,
      basisDocumentNumber: basis,
      ...(dto.effectiveSemesterId !== undefined && {
        effectiveSemesterId: dto.effectiveSemesterId ?? null,
      }),
    };
    await this.prisma.$transaction(async (tx) => {
      await checkSemester(tx, dto.effectiveSemesterId);
      if (cohortIds?.length) await assertCohortsExist(tx, cohortIds);
      const { count } = await tx.changeRequest.updateMany({
        where: {
          id,
          status: ChangeRequestStatus.DRAFT,
          submissionRound: row.submissionRound,
        },
        data: updateData,
      });
      if (!count) throw new AppException(REQUEST_DRAFT_ERRORS.NOT_DRAFT);
      if (!cohortIds) return;
      await tx.changeRequestCohort.deleteMany({
        where: { changeRequestId: id },
      });
      if (cohortIds.length)
        await tx.changeRequestCohort.createMany({
          data: cohortIds.map((cohortId) => ({
            changeRequestId: id,
            cohortId,
          })),
        });
    });
    return this.details.read(id, access);
  }

  async remove(id: string, access: AccessContext): Promise<void> {
    const row = await this.findOwnDraft(id, access);
    if (row.submissionRound > 0) {
      throw new AppException(CHANGE_REQUEST_ERRORS.REQUEST_NOT_DELETABLE);
    }
    const paths = await this.prisma.$transaction(async (tx) => {
      // A guard write inside the transaction: a submit racing this delete changes the row and loses here.
      const { count } = await tx.changeRequest.updateMany({
        where: {
          id,
          status: ChangeRequestStatus.DRAFT,
          submissionRound: 0,
        },
        data: { updatedAt: new Date() },
      });
      if (count === 0) {
        throw new AppException(CHANGE_REQUEST_ERRORS.REQUEST_NOT_DELETABLE);
      }
      await this.copies.discard(tx, id);
      const documents = await tx.changeRequestDocument.findMany({
        where: { changeRequestId: id },
        select: { filePath: true },
      });
      await tx.changeRequestDocument.deleteMany({
        where: { changeRequestId: id },
      });
      await tx.changeRequest.delete({ where: { id } });
      return documents.map((document) => document.filePath);
    });
    // Files go after the commit: a rollback after a removal would leave rows pointing at nothing.
    await Promise.all(paths.map((path) => this.files.remove(path)));
    this.logger.log(`Change request ${id} deleted by ${access.userId}`);
  }

  async rebase(
    id: string,
    access: AccessContext,
  ): Promise<ChangeRequestDetailDto> {
    const row = await this.findOwnDraft(id, access);
    if (!workspaceKindFor(row.requestType, row.targetType)) {
      throw new AppException(CHANGE_REQUEST_ERRORS.NOT_WORKSPACE_TYPE);
    }
    await this.prisma.$transaction(async (tx) => {
      await lockRequest(tx, id);
      const current = await tx.changeRequest.findUnique({
        where: { id },
        select: { status: true, submissionRound: true },
      });
      if (
        current?.status !== 'DRAFT' ||
        current.submissionRound !== row.submissionRound
      )
        throw new AppException(REQUEST_DRAFT_ERRORS.NOT_DRAFT);
      await this.assertTargetWrite(tx, row, access);
      await this.copies.rebase(tx, row);
    });
    this.logger.log(`Change request ${id} rebased by ${access.userId}`);
    return this.details.read(id, access);
  }

  async assertTargetWrite(
    db: Prisma.TransactionClient,
    row: RequestCore,
    access: AccessContext,
  ) {
    const id = row.courseId ?? row.programId ?? row.subjectGroupId;
    if (!id) throw new AppException(CHANGE_REQUEST_ERRORS.TARGET_NOT_FOUND);
    const target = await this.targets.resolve(row.targetType, id, db);
    await assertLecturer(db, access, row);
    assertCanCreate(access, row.requestType, row.targetType, target);
  }

  async conflictsFor(
    targetType: ChangeTargetType,
    targetId: string,
    access: AccessContext,
  ): Promise<ConflictDto[]> {
    const target = await this.targets.resolve(targetType, targetId);
    return this.conflicts.find(targetKey(target), access);
  }

  // Every write by the creator on the request itself starts here; another user's private draft answers 404.
  async findOwnDraft(id: string, access: AccessContext): Promise<RequestCore> {
    const row = await findVisibleRequest(this.prisma, id, access);
    if (row.createdById !== access.userId) {
      throw new AppException(REQUEST_DRAFT_ERRORS.NOT_CREATOR);
    }
    if (row.status !== ChangeRequestStatus.DRAFT) {
      throw new AppException(REQUEST_DRAFT_ERRORS.NOT_DRAFT);
    }
    const denied = draftCreationError(
      access,
      row.requestType,
      row.targetType,
      row.programId,
    );
    if (denied) throw new AppException(denied);
    return row;
  }
}

// An organisational request needs its own permission on the group / program; a data request needs the right to edit
// the target through either path. assertCan reports OUT_OF_SCOPE when the caller holds the permission elsewhere.
function assertCanCreate(
  access: AccessContext,
  type: ChangeRequestType,
  targetType: ChangeTargetType,
  target: ResolvedTarget,
): void {
  if (type === ChangeRequestType.ORGANIZATION) {
    access.assertCan(
      PERMISSIONS.CHANGE_REQUEST_CREATE_ORGANIZATIONAL,
      target.scope,
    );
    return;
  }
  access.assertCan(PERMISSIONS.CHANGE_REQUEST_CREATE, {});
  const denied = draftCreationError(access, type, targetType, target.id);
  if (denied) throw new AppException(denied);
  const codes = editPermissionsFor(type, targetType);
  // EC-24 unlock: allow home-faculty staff (R3/R4/R5 holding the edit permission) to create course-level CRs
  // targeting foreign-faculty courses; routing sends them straight to R1 via FOREIGN_COURSE.
  if (
    targetType === ChangeTargetType.COURSE &&
    target.ownerFacultyCode &&
    target.ownerFacultyCode !== HOME_FACULTY_CODE &&
    codes.some((code) => access.has(code))
  ) {
    return;
  }
  if (!codes.some((code) => access.modeFor(code, target.scope) !== null)) {
    access.assertCan(codes[0], target.scope);
  }
}

// One PostgreSQL sequence: unique and gap-tolerant under concurrency; the year is for reading only (D13).
async function nextRequestCode(tx: Prisma.TransactionClient): Promise<string> {
  const [{ value }] = await tx.$queryRaw<
    { value: bigint }[]
  >`SELECT nextval('change_request_code_seq') AS value`;
  const year = new Date().getFullYear();
  return `${REQUEST_CODE.PREFIX}-${year}-${String(value).padStart(REQUEST_CODE.DIGITS, '0')}`;
}

async function assertLecturer(
  db: Prisma.TransactionClient,
  access: AccessContext,
  key: { courseId: string | null },
) {
  if (access.activeRoleCode === 'R5' && key.courseId !== null) {
    const assignment = await db.courseLecturer.findUnique({
      where: {
        courseId_lecturerId: {
          courseId: key.courseId,
          lecturerId: access.userId,
        },
      },
    });
    if (!assignment) {
      throw new AppException({
        ...COMMON_ERRORS.PERMISSION_DENIED,
        message:
          'Bạn chỉ được tạo đề xuất cho học phần mình tham gia giảng dạy.',
      });
    }
  }
}

async function checkSemester(tx: Prisma.TransactionClient, id?: string | null) {
  if (id == null) return;
  await lockSemester(tx, id);
  if (!(await tx.semester.findUnique({ where: { id }, select: { id: true } })))
    throw new AppException(RELEASE_ERRORS.SEMESTER_NOT_FOUND);
}

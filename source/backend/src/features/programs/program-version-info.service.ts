import { Injectable, Logger } from '@nestjs/common';
import {
  ChangeRequestType,
  ProgramVersionStatus,
} from '../../generated/prisma/client.js';
import type { AccessContext } from '../../shared/authz/access-context.js';
import { EDIT_PATH, editPathFor } from '../../shared/authz/edit-path.js';
import {
  PERMISSIONS,
  type PermissionCode,
} from '../../shared/authz/permission-codes.js';
import { REQUEST_DRAFT_ERRORS } from '../../shared/change-requests/change-request.errors.js';
import { canEditCopy } from '../../shared/change-requests/request-draft.js';
import {
  assertVersionWritePath,
  canEditCorrection,
  isCorrectionDraft,
} from '../../shared/releases/correction-access.js';
import { CurriculumFactsReader } from '../../shared/curriculum/curriculum-facts.reader.js';
import { AppException } from '../../shared/exception/app.exception.js';
import { PrismaService } from '../../shared/prisma/prisma.service.js';
import {
  programEditState,
  programTarget,
} from '../../shared/programs/program-target.js';
import { assertCreditsAddUp } from './credits-check.js';
import { PROGRAM_ERRORS } from './programs.errors.js';
import { assertSemestersCoverCurriculum } from './semester-check.js';
import {
  toVersionInfoEditDto,
  VERSION_INFO_ROW_SELECT,
  type UpdateVersionInfoDto,
  type VersionInfoEditDto,
  type VersionInfoRowWithProgram,
} from './version-info.dto.js';
import { versionData } from './version-data.js';

// The info fields of one version by its id: the only route that writes a request's working copy (F-13).
// ProgramsService.update stays the route for the program's own Draft.
@Injectable()
export class ProgramVersionInfoService {
  private readonly logger = new Logger(ProgramVersionInfoService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly curriculumFacts: CurriculumFactsReader,
  ) {}

  async read(
    versionId: string,
    access: AccessContext,
  ): Promise<VersionInfoEditDto> {
    const row = await this.findOrThrow(versionId);
    access.assertCan(PERMISSIONS.PROGRAM_VIEW, programTarget(row.program));
    return toVersionInfoEditDto(row, await this.canEdit(row, access));
  }

  async update(
    versionId: string,
    dto: UpdateVersionInfoDto,
    access: AccessContext,
  ): Promise<VersionInfoEditDto> {
    const row = await this.findOrThrow(versionId);
    if (row.status !== ProgramVersionStatus.DRAFT) {
      throw new AppException(PROGRAM_ERRORS.VERSION_NOT_EDITABLE);
    }
    const target = programTarget(row.program);
    const hasInfoFields =
      dto.programName !== undefined ||
      dto.majorCode !== undefined ||
      dto.majorName !== undefined;
    const hasStructureFields =
      dto.semesterCount !== undefined ||
      dto.totalCredits !== undefined ||
      dto.compulsoryCredits !== undefined ||
      dto.electiveCredits !== undefined;
    const requestType = row.sourceRequest?.requestType;
    let permission: PermissionCode = PERMISSIONS.PROGRAM_EDIT_INFO;
    if (requestType === ChangeRequestType.PROGRAM_INFO) {
      if (hasStructureFields) {
        throw new AppException({
          ...REQUEST_DRAFT_ERRORS.WRONG_REQUEST_TYPE,
          message:
            'Số học kỳ và định mức tín chỉ phải được chỉnh sửa trong đề xuất Khung chương trình.',
        });
      }
      permission = PERMISSIONS.PROGRAM_EDIT_INFO;
    } else if (requestType === ChangeRequestType.CURRICULUM) {
      if (hasInfoFields) {
        throw new AppException({
          ...REQUEST_DRAFT_ERRORS.WRONG_REQUEST_TYPE,
          message:
            'Tên chương trình và thông tin ngành phải được chỉnh sửa trong đề xuất Thông tin chương trình.',
        });
      }
      permission = PERMISSIONS.CURRICULUM_EDIT;
    } else if (
      !row.sourceRequest &&
      hasStructureFields &&
      !hasInfoFields &&
      access.modeFor(PERMISSIONS.PROGRAM_EDIT_INFO, target) === null
    ) {
      permission = PERMISSIONS.CURRICULUM_EDIT;
    }
    await assertVersionWritePath(access, permission, target, row, () =>
      programEditState(this.prisma, row.programId),
    );
    await assertSemestersCoverCurriculum(
      this.curriculumFacts,
      row.id,
      dto.semesterCount,
    );
    assertCreditsAddUp({
      totalCredits: dto.totalCredits ?? row.totalCredits.toString(),
      compulsoryCredits:
        dto.compulsoryCredits ?? row.compulsoryCredits.toString(),
      electiveCredits: dto.electiveCredits ?? row.electiveCredits.toString(),
    });
    // A submitted request keeps its working copy in DRAFT until publication.
    // Serialize against submission as well as guarding the version itself.
    await this.prisma.$transaction(async (tx) => {
      if (row.sourceRequest) {
        const owned = await tx.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "ChangeRequest"
          WHERE "id" = ${row.sourceRequest.id}
            AND "createdById" = ${access.userId} AND "status" = 'DRAFT'
          FOR UPDATE`;
        if (!owned.length)
          throw new AppException(REQUEST_DRAFT_ERRORS.NOT_DRAFT);
      }
      const { count } = await tx.programVersion.updateMany({
        where: {
          id: row.id,
          status: ProgramVersionStatus.DRAFT,
          sourceRequestId: row.sourceRequest?.id ?? null,
          updatedAt: row.updatedAt,
        },
        data: versionData(dto),
      });
      if (!count)
        throw new AppException({
          ...PROGRAM_ERRORS.VERSION_NOT_EDITABLE,
          message:
            'Bản nháp đã thay đổi hoặc đã đóng. Vui lòng tải lại trước khi sửa.',
        });
    });
    this.logger.log(`Version ${row.id} info updated by ${access.userId}`);
    const updated = await this.findOrThrow(versionId);
    return toVersionInfoEditDto(updated, await this.canEdit(updated, access));
  }

  private async canEdit(
    row: VersionInfoRowWithProgram,
    access: AccessContext,
  ): Promise<boolean> {
    if (row.status !== ProgramVersionStatus.DRAFT) {
      return false;
    }
    const target = programTarget(row.program);
    if (isCorrectionDraft(row)) return canEditCorrection(access);
    if (row.sourceRequest) {
      return canEditCopy(
        access,
        row.sourceRequest.requestType === ChangeRequestType.CURRICULUM
          ? PERMISSIONS.CURRICULUM_EDIT
          : PERMISSIONS.PROGRAM_EDIT_INFO,
        target,
        row.sourceRequest,
      );
    }
    return (
      editPathFor(
        access,
        PERMISSIONS.PROGRAM_EDIT_INFO,
        target,
        await programEditState(this.prisma, row.programId),
      ) === EDIT_PATH.DIRECT
    );
  }

  private async findOrThrow(
    versionId: string,
  ): Promise<VersionInfoRowWithProgram> {
    const row = await this.prisma.programVersion.findUnique({
      where: { id: versionId },
      select: VERSION_INFO_ROW_SELECT,
    });
    if (!row) {
      throw new AppException(PROGRAM_ERRORS.VERSION_NOT_FOUND);
    }
    return row;
  }
}

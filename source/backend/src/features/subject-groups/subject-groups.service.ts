import { Injectable, Logger } from '@nestjs/common';
import {
  CourseStatus,
  OrgUnitStatus,
  OrgUnitType,
  SubjectGroupStatus,
  type Prisma,
} from '../../generated/prisma/client.js';
import type {
  AccessContext,
  ResolvedScope,
  ScopeTarget,
} from '../../shared/authz/access-context.js';
import { PERMISSIONS } from '../../shared/authz/permission-codes.js';
import {
  resolveRoleResourceScope,
  subjectGroupScopeWhere,
} from '../../shared/authz/role-resource-scope.js';
import {
  AUTO_CODE_RETRY_ATTEMPTS,
  initialsCode,
  isPrismaUniqueViolation,
  uniqueCode,
} from '../../shared/codes/auto-code.js';
import { AppException } from '../../shared/exception/app.exception.js';
import { COMMON_ERRORS } from '../../shared/exception/error-codes.js';
import { PrismaService } from '../../shared/prisma/prisma.service.js';
import { mapUniqueViolation } from '../../shared/prisma/unique-violation.js';
import { todayDate } from '../../shared/time/today.js';
import {
  CreateSubjectGroupDto,
  SUBJECT_GROUP_FIELD_LIMITS,
} from './create-subject-group.dto.js';
import { SubjectGroupQueryDto } from './subject-group-query.dto.js';
import { UpdateSubjectGroupDto } from './update-subject-group.dto.js';
import {
  MEMBER_SELECT,
  toSubjectGroupMemberDto,
} from './subject-group-member.dto.js';
import {
  SubjectGroupDeactivationImpactDto,
  SubjectGroupDetailDto,
  SubjectGroupSummaryDto,
  summaryInclude,
  toSubjectGroupSummaryDto,
} from './subject-group.dto.js';
import { SUBJECT_GROUP_ERRORS } from './subject-groups.errors.js';

@Injectable()
export class SubjectGroupsService {
  private readonly logger = new Logger(SubjectGroupsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async list(
    query: SubjectGroupQueryDto,
    access: AccessContext,
  ): Promise<SubjectGroupSummaryDto[]> {
    const scope = access.scopeFor(PERMISSIONS.SUBJECT_GROUP_VIEW);
    const roleFilter = subjectGroupScopeWhere(
      await resolveRoleResourceScope(this.prisma, access),
    );
    const baseScope = scopeWhere(scope);
    const hasRoleFilter = Object.keys(roleFilter).length > 0;
    const where: Prisma.SubjectGroupWhereInput = hasRoleFilter
      ? {
          facultyId: query.facultyId,
          status: query.status,
          AND: [
            ...(Object.keys(baseScope).length > 0 ? [baseScope] : []),
            roleFilter,
          ],
        }
      : {
          facultyId: query.facultyId,
          status: query.status,
          ...baseScope,
        };
    const rows = await this.prisma.subjectGroup.findMany({
      where,
      include: summaryInclude(todayDate()),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return rows.map(toSubjectGroupSummaryDto);
  }

  async detail(
    groupId: string,
    access: AccessContext,
  ): Promise<SubjectGroupDetailDto> {
    const today = todayDate();
    const roleFilter = subjectGroupScopeWhere(
      await resolveRoleResourceScope(this.prisma, access),
    );
    const row = await this.findOrThrow(groupId, today, roleFilter);
    access.assertCan(PERMISSIONS.SUBJECT_GROUP_VIEW, groupTarget(row));
    const members = await this.prisma.subjectGroupMember.findMany({
      where: { subjectGroupId: row.id },
      select: MEMBER_SELECT,
      orderBy: [{ memberRole: 'desc' }, { validFrom: 'desc' }],
    });
    return Object.assign(toSubjectGroupSummaryDto(row), {
      members: members.map((member) => toSubjectGroupMemberDto(member, today)),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    });
  }

  async create(
    dto: CreateSubjectGroupDto,
    actorId: string,
  ): Promise<SubjectGroupSummaryDto> {
    const faculty = await this.assertFaculty(dto.facultyId);
    const manualCode = dto.groupCode?.trim().toUpperCase() || null;
    const maxAttempts = manualCode ? 1 : AUTO_CODE_RETRY_ATTEMPTS;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const groupCode =
        manualCode ??
        (await this.generateGroupCode(faculty.unitCode, dto.groupName));
      try {
        const row = await this.prisma.subjectGroup.create({
          data: {
            groupCode,
            groupName: dto.groupName,
            facultyId: dto.facultyId,
          },
          include: summaryInclude(todayDate()),
        });
        this.logger.log(`Subject group ${row.groupCode} created by ${actorId}`);
        return toSubjectGroupSummaryDto(row);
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
          SUBJECT_GROUP_ERRORS.GROUP_CODE_TAKEN,
          'groupCode',
        );
      }
    }
    throw new AppException(SUBJECT_GROUP_ERRORS.GROUP_CODE_TAKEN);
  }

  private async generateGroupCode(
    facultyUnitCode: string | null | undefined,
    groupName: string,
  ): Promise<string> {
    const facultyShort = facultyUnitCode
      ? facultyUnitCode
          .replace(/^KHOA_/i, '')
          .replace(/[^A-Z0-9]+/gi, '_')
          .replace(/^_|_$/g, '')
          .toUpperCase()
          .slice(0, 10)
      : 'NCM';
    const stripped = groupName.replace(/^(?:Nhóm|Bộ môn)\s+/iu, '');
    const base = `${facultyShort}_${initialsCode(stripped || groupName, 10)}`;
    const existing = await this.prisma.subjectGroup.findMany({
      where: { groupCode: { startsWith: `${facultyShort}_` } },
      select: { groupCode: true },
    });
    return uniqueCode(
      base,
      existing.map((item) => item.groupCode),
      SUBJECT_GROUP_FIELD_LIMITS.CODE_MAX,
      '_',
    );
  }

  async update(
    groupId: string,
    dto: UpdateSubjectGroupDto,
    actorId: string,
  ): Promise<SubjectGroupSummaryDto> {
    await this.findOrThrow(groupId);
    if (dto.facultyId !== undefined) await this.assertFaculty(dto.facultyId);
    const row = await this.prisma.subjectGroup.update({
      where: { id: groupId },
      data: { groupName: dto.groupName, facultyId: dto.facultyId },
      include: summaryInclude(todayDate()),
    });
    this.logger.log(`Subject group ${row.groupCode} updated by ${actorId}`);
    return toSubjectGroupSummaryDto(row);
  }

  async deactivationImpact(
    groupId: string,
  ): Promise<SubjectGroupDeactivationImpactDto> {
    const summary = toSubjectGroupSummaryDto(await this.findOrThrow(groupId));
    // Read through Prisma so this feature does not import the courses feature.
    const courses = await this.prisma.course.findMany({
      where: { ownerGroupId: groupId, status: { not: CourseStatus.CANCELLED } },
      select: { id: true, courseCode: true, courseName: true },
      orderBy: { courseCode: 'asc' },
    });
    return {
      activeMemberCount: summary.activeMemberCount,
      activeCoordinators: summary.activeCoordinators,
      courses,
    };
  }

  async deactivate(
    groupId: string,
    actorId: string,
  ): Promise<SubjectGroupSummaryDto> {
    return this.setStatus(groupId, SubjectGroupStatus.INACTIVE, actorId);
  }

  async activate(
    groupId: string,
    actorId: string,
  ): Promise<SubjectGroupSummaryDto> {
    const group = await this.findOrThrow(groupId);
    if (group.status === SubjectGroupStatus.INACTIVE)
      await this.assertFaculty(group.facultyId);
    return this.setStatus(groupId, SubjectGroupStatus.ACTIVE, actorId);
  }

  private async assertFaculty(
    facultyId: string,
  ): Promise<{ id: string; unitCode?: string }> {
    const unit = await this.prisma.orgUnit.findUnique({
      where: { id: facultyId },
    });
    if (
      !unit ||
      unit.unitType !== OrgUnitType.FACULTY ||
      unit.status !== OrgUnitStatus.ACTIVE
    )
      throw new AppException(SUBJECT_GROUP_ERRORS.FACULTY_INVALID);
    return { id: unit.id, unitCode: unit.unitCode };
  }

  private async findOrThrow(
    groupId: string,
    today: Date = todayDate(),
    roleFilter: Prisma.SubjectGroupWhereInput = {},
  ) {
    const scoped = Object.keys(roleFilter).length > 0;
    const row = await this.prisma.subjectGroup.findUnique({
      where: { id: groupId, ...(scoped && { AND: [roleFilter] }) },
      include: summaryInclude(today),
    });
    if (row) return row;
    if (
      scoped &&
      (await this.prisma.subjectGroup.findUnique({
        where: { id: groupId },
        select: { id: true },
      }))
    ) {
      throw new AppException(COMMON_ERRORS.OUT_OF_SCOPE);
    }
    throw new AppException(SUBJECT_GROUP_ERRORS.SUBJECT_GROUP_NOT_FOUND);
  }

  private async setStatus(
    groupId: string,
    status: SubjectGroupStatus,
    actorId: string,
  ): Promise<SubjectGroupSummaryDto> {
    const today = todayDate();
    const current = await this.findOrThrow(groupId, today);
    if (current.status === status) return toSubjectGroupSummaryDto(current);
    const row = await this.prisma.subjectGroup.update({
      where: { id: groupId },
      data: { status },
      include: summaryInclude(today),
    });
    this.logger.log(
      `Subject group ${row.groupCode} status set to ${status} by ${actorId}`,
    );
    return toSubjectGroupSummaryDto(row);
  }
}

export function groupTarget(group: {
  id: string;
  facultyId: string;
}): ScopeTarget {
  return { subjectGroupIds: [group.id], orgUnitIds: [group.facultyId] };
}

function scopeWhere(scope: ResolvedScope): Prisma.SubjectGroupWhereInput {
  if (scope.all) return {};
  return {
    OR: [
      { id: { in: [...scope.subjectGroupIds] } },
      { facultyId: { in: [...scope.orgUnitIds] } },
    ],
  };
}

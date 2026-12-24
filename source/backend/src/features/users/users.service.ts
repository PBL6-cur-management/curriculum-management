import type { AccessContext } from '../../shared/authz/access-context.js';
import { assertSchoolWideDirect } from '../../shared/authz/edit-path.js';
import { PERMISSIONS } from '../../shared/authz/permission-codes.js';
import { COMMON_ERRORS } from '../../shared/exception/error-codes.js';
import { preserveAcademicOffice } from '../../shared/authz/academic-office-pool.js';
import { Injectable, Logger } from '@nestjs/common';
import {
  Prisma,
  ScopeSource,
  ScopeType,
  SubjectGroupMemberRole,
  UserStatus,
} from '../../generated/prisma/client.js';
import { buildLecturerUsernameBase } from '../../shared/auth/username.js';
import { AppException } from '../../shared/exception/app.exception.js';
import { PrismaService } from '../../shared/prisma/prisma.service.js';
import { activeDirectorWhere } from '../../shared/programs/active-director.js';
import { activeMembershipWhere } from '../../shared/subject-groups/active-membership.js';
import { coversDay } from '../../shared/time/validity.js';
import { PasswordService } from '../../shared/password/password.service.js';
import { generateTemporaryPassword } from '../../shared/password/temporary-password.js';
import { toPage, toSkipTake } from '../../shared/pagination/page.js';
import type { Page } from '../../shared/pagination/page.js';
import { todayDate } from '../../shared/time/today.js';
import { CreateUserDto } from './create-user.dto.js';
import {
  CreatedUserDto,
  GROUP_TEACHING,
  TemporaryPasswordDto,
  toUserDetailDto,
  toUserSummaryDto,
  USER_DETAIL_SELECT,
  type UserDetailDto,
  type UserRow,
  type UserSummaryDto,
} from './user.dto.js';
import { USER_ERRORS } from './users.errors.js';
import { UpdateUserDto } from './update-user.dto.js';
import { ListUsersQueryDto } from './list-users-query.dto.js';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
  ) {}

  async list(query: ListUsersQueryDto): Promise<Page<UserSummaryDto>> {
    const today = todayDate();
    const searchOr: Prisma.UserWhereInput[] | undefined = query.q
      ? [
          { username: { contains: query.q, mode: 'insensitive' } },
          { userCode: { contains: query.q, mode: 'insensitive' } },
          { fullName: { contains: query.q, mode: 'insensitive' } },
        ]
      : undefined;
    const where: Prisma.UserWhereInput = {
      status: query.status,
      orgUnitId: query.orgUnitId,
      ...(searchOr && { OR: searchOr }),
      ...(query.roleCode && {
        AND: [buildRoleCodeFilter(query.roleCode, today)],
      }),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: USER_DETAIL_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        ...toSkipTake(query),
      }),
      this.prisma.user.count({ where }),
    ]);
    return toPage(
      rows.map((row) => toUserSummaryDto(row, today)),
      total,
      query,
    );
  }

  async get(userId: string): Promise<UserDetailDto> {
    return toUserDetailDto(await this.findOrThrow(userId), todayDate());
  }

  async create(dto: CreateUserDto, actorId: string): Promise<CreatedUserDto> {
    const orgUnit = await this.assertOrgUnit(dto.orgUnitId);
    const username = dto.username?.trim()
      ? dto.username
      : await this.generateUniqueUsername(dto.fullName, orgUnit?.unitCode);
    const userCode = dto.userCode?.trim()
      ? dto.userCode
      : await this.generateUniqueUserCode();
    await this.assertUnique(username, userCode);
    if (dto.roleId) {
      const role = await this.prisma.role.findUnique({
        where: { id: dto.roleId },
      });
      const assignable =
        Boolean(role) &&
        (role!.roleCode === 'R5' ||
          (!role!.isSystemRole && role!.scopeSource === ScopeSource.NONE));
      if (!role || !assignable) {
        throw new AppException(USER_ERRORS.ROLE_NOT_ASSIGNABLE);
      }
    }
    const temporaryPassword = generateTemporaryPassword();
    const today = todayDate();
    try {
      const row = await this.prisma.user.create({
        data: {
          username,
          userCode,
          fullName: dto.fullName,
          email: dto.email,
          orgUnitId: dto.orgUnitId,
          passwordHash: await this.passwords.hash(temporaryPassword),
          mustChangePassword: false,
          ...(dto.roleId
            ? {
                roleAssignments: {
                  create: {
                    roleId: dto.roleId,
                    scopeType: dto.orgUnitId
                      ? ScopeType.UNIT
                      : ScopeType.SYSTEM,
                    scopeUnitId: dto.orgUnitId ?? null,
                    validFrom: today,
                    assignedById: actorId,
                  },
                },
              }
            : {}),
        },
        select: USER_DETAIL_SELECT,
      });
      this.logger.log(`User ${row.id} (${row.username}) created by ${actorId}`);
      return { user: toUserDetailDto(row, today), temporaryPassword };
    } catch (error) {
      this.throwUniqueError(error);
      throw error;
    }
  }

  private async generateUniqueUsername(
    fullName: string,
    unitCode?: string | null,
  ): Promise<string> {
    const base = buildLecturerUsernameBase(fullName, unitCode);
    for (let suffix = 0; suffix < 1000; suffix++) {
      const candidate = suffix === 0 ? base : `${base}${suffix + 1}`;
      const existing = await this.prisma.user.findFirst({
        where: { username: candidate },
        select: { id: true },
      });
      if (!existing) return candidate;
    }
    return `${base}.${Date.now().toString(36).slice(-4)}`;
  }

  private async generateUniqueUserCode(): Promise<string> {
    const total = await this.prisma.user.count();
    for (let offset = 1; offset <= 1000; offset++) {
      const candidate = `ND${String(total + offset).padStart(4, '0')}`;
      const existing = await this.prisma.user.findFirst({
        where: { userCode: candidate },
        select: { id: true },
      });
      if (!existing) return candidate;
    }
    return `ND${Date.now().toString().slice(-6)}`;
  }

  async update(userId: string, dto: UpdateUserDto): Promise<UserDetailDto> {
    await this.findOrThrow(userId);
    if (dto.userCode !== undefined) {
      await this.assertUnique(undefined, dto.userCode, userId);
    }
    if (dto.orgUnitId !== undefined) {
      await this.assertOrgUnit(dto.orgUnitId ?? undefined);
    }
    try {
      const row = await this.prisma.user.update({
        where: { id: userId },
        data: {
          userCode: dto.userCode,
          fullName: dto.fullName,
          email: dto.email,
          orgUnitId: dto.orgUnitId,
        },
        select: USER_DETAIL_SELECT,
      });
      return toUserDetailDto(row, todayDate());
    } catch (error) {
      this.throwUniqueError(error);
      throw error;
    }
  }

  async disable(userId: string, actorId: string): Promise<UserDetailDto> {
    if (userId === actorId) {
      throw new AppException(USER_ERRORS.CANNOT_DISABLE_SELF);
    }
    return this.setStatus(userId, UserStatus.DISABLED, actorId);
  }

  async enable(userId: string, actorId: string): Promise<UserDetailDto> {
    return this.setStatus(userId, UserStatus.ACTIVE, actorId);
  }

  async resetPassword(
    userId: string,
    access: AccessContext,
  ): Promise<TemporaryPasswordDto> {
    assertSchoolWideDirect(access, PERMISSIONS.USER_MANAGE);
    const target = await this.findOrThrow(userId);
    if (
      !access.isOnlyRole('R1') &&
      target.roleAssignments.some((a) => a.role.roleCode === 'R1')
    ) {
      throw new AppException(COMMON_ERRORS.PERMISSION_DENIED);
    }
    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await this.passwords.hash(temporaryPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash, mustChangePassword: true },
      }),
      this.prisma.session.deleteMany({
        where: { sess: { path: ['userId'], equals: userId } },
      }),
    ]);
    this.logger.log(`Password of user ${userId} reset by ${access.userId}`);
    return { temporaryPassword };
  }

  private async assertUnique(
    username: string | undefined,
    userCode: string | undefined,
    excludeUserId?: string,
  ): Promise<void> {
    const conditions: Prisma.UserWhereInput[] = [];
    if (username !== undefined) {
      conditions.push({ username });
    }
    if (userCode !== undefined) {
      conditions.push({ userCode });
    }
    if (conditions.length === 0) {
      return;
    }
    const clash = await this.prisma.user.findFirst({
      where: {
        OR: conditions,
        ...(excludeUserId && { id: { not: excludeUserId } }),
      },
      select: { username: true, userCode: true },
    });
    if (clash) {
      const field =
        username !== undefined && clash.username === username
          ? 'username'
          : 'userCode';
      this.throwTaken(field);
    }
  }

  private async assertOrgUnit(
    orgUnitId?: string | null,
  ): Promise<{ id: string; unitCode: string } | null> {
    if (!orgUnitId) {
      return null;
    }
    const unit = await this.prisma.orgUnit.findUnique({
      where: { id: orgUnitId },
      select: { id: true, unitCode: true },
    });
    if (!unit) {
      throw new AppException(USER_ERRORS.ORG_UNIT_NOT_FOUND);
    }
    return unit;
  }

  private async findOrThrow(userId: string): Promise<UserRow> {
    const row = await this.prisma.user.findUnique({
      where: { id: userId },
      select: USER_DETAIL_SELECT,
    });
    if (!row) {
      throw new AppException(USER_ERRORS.USER_NOT_FOUND);
    }
    return row;
  }

  private async setStatus(
    userId: string,
    status: UserStatus,
    actorId: string,
  ): Promise<UserDetailDto> {
    const current = await this.findOrThrow(userId);
    if (current.status === status) {
      return toUserDetailDto(current, todayDate());
    }
    const row = await preserveAcademicOffice(this.prisma, (tx) =>
      tx.user.update({
        where: { id: userId },
        data: { status },
        select: USER_DETAIL_SELECT,
      }),
    );
    this.logger.log(`User ${userId} status set to ${status} by ${actorId}`);
    return toUserDetailDto(row, todayDate());
  }

  private throwUniqueError(error: unknown): void {
    if (
      !(error instanceof Prisma.PrismaClientKnownRequestError) ||
      error.code !== 'P2002'
    ) {
      return;
    }
    const target = error.meta?.target;
    const fields = Array.isArray(target) ? target : [target];
    if (fields.some((field) => String(field).includes('username'))) {
      this.throwTaken('username');
    }
    if (fields.some((field) => String(field).includes('userCode'))) {
      this.throwTaken('userCode');
    }
  }

  private throwTaken(field: 'username' | 'userCode'): never {
    const definition =
      field === 'username'
        ? USER_ERRORS.USERNAME_TAKEN
        : USER_ERRORS.USER_CODE_TAKEN;
    throw new AppException(definition, [{ field, constraints: ['unique'] }]);
  }
}

function buildRoleCodeFilter(
  roleCode: string,
  today: Date,
): Prisma.UserWhereInput {
  const branches: Prisma.UserWhereInput[] = [
    {
      roleAssignments: {
        some: {
          revokedAt: null,
          ...coversDay(today),
          role: { roleCode },
        },
      },
    },
  ];
  if (roleCode === 'R3') {
    branches.push({
      programDirectorships: { some: activeDirectorWhere(today) },
    });
  } else if (roleCode === 'R4') {
    branches.push({
      subjectGroupMemberships: {
        some: {
          ...activeMembershipWhere(today),
          memberRole: SubjectGroupMemberRole.COORDINATOR,
        },
      },
    });
  } else if (roleCode === 'R5') {
    branches.push(
      { subjectGroupMemberships: { some: activeMembershipWhere(today) } },
      { courseTeachingAssignments: { some: GROUP_TEACHING } },
    );
  }
  return branches.length === 1 ? branches[0] : { OR: branches };
}

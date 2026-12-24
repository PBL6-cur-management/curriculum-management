import type { AccessContext } from '../../shared/authz/access-context.js';
import { PERMISSIONS } from '../../shared/authz/permission-codes.js';
import { COMMON_ERRORS } from '../../shared/exception/error-codes.js';
import { preserveAcademicOffice } from '../../shared/authz/academic-office-pool.js';
import { Injectable, Logger } from '@nestjs/common';
import {
  OrgUnitType,
  ScopeType,
  UserStatus,
} from '../../generated/prisma/client.js';
import { buildLecturerUsernameBase } from '../../shared/auth/username.js';
import { AppException } from '../../shared/exception/app.exception.js';
import { PasswordService } from '../../shared/password/password.service.js';
import { generateTemporaryPassword } from '../../shared/password/temporary-password.js';
import { PrismaService } from '../../shared/prisma/prisma.service.js';
import { todayDate, toIsoDay } from '../../shared/time/today.js';
import { parsePeriod } from '../../shared/time/validity.js';
import {
  AddedOrgUnitMemberDto,
  AddOrgUnitMemberDto,
  AppointOrgUnitLeaderDto,
  OrgUnitLeaderDto,
  OrgUnitMemberDto,
  OrgUnitPersonnelDto,
  UpdateOrgUnitLeaderDto,
  UpdateOrgUnitMemberDto,
} from './org-unit-personnel.dto.js';
import { ORG_UNIT_ERRORS } from './org-units.errors.js';

function leaderRoleCodeForUnit(unit: {
  unitCode: string;
  unitType: OrgUnitType;
}): 'R1' | 'R2' {
  if (unit.unitType === OrgUnitType.OFFICE && unit.unitCode === 'PDT') {
    return 'R1';
  }
  return 'R2';
}

@Injectable()
export class OrgUnitPersonnelService {
  private readonly logger = new Logger(OrgUnitPersonnelService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
  ) {}

  async getPersonnel(
    unitId: string,
    access: AccessContext,
  ): Promise<OrgUnitPersonnelDto> {
    if (
      access.isOnlyRole('R6') ||
      access.modeFor(PERMISSIONS.ORG_UNIT_MANAGE, { orgUnitIds: [unitId] }) !==
        'DIRECT'
    ) {
      throw new AppException(COMMON_ERRORS.PERMISSION_DENIED);
    }
    const unit = await this.requireUnit(unitId);
    const leaderRoleCode = leaderRoleCodeForUnit(unit);
    const today = todayDate();

    const [members, leaderAssignments] = await Promise.all([
      this.prisma.user.findMany({
        where: { orgUnitId: unitId },
        orderBy: [{ status: 'asc' }, { fullName: 'asc' }],
        select: {
          id: true,
          userCode: true,
          fullName: true,
          username: true,
          email: true,
          status: true,
        },
      }),
      this.prisma.roleAssignment.findMany({
        where: {
          revokedAt: null,
          role: { roleCode: leaderRoleCode },
          OR: [{ validTo: null }, { validTo: { gte: today } }],
          ...(leaderRoleCode === 'R2'
            ? { scopeType: ScopeType.UNIT, scopeUnitId: unitId }
            : { user: { orgUnitId: unitId } }),
        },
        orderBy: [{ validFrom: 'desc' }, { createdAt: 'desc' }],
        select: {
          id: true,
          userId: true,
          validFrom: true,
          validTo: true,
          role: { select: { roleCode: true } },
          user: {
            select: {
              id: true,
              userCode: true,
              fullName: true,
              username: true,
              email: true,
            },
          },
        },
      }),
    ]);

    const leaderByUserId = new Map<string, string>();
    const leaders: OrgUnitLeaderDto[] = [];
    for (const row of leaderAssignments) {
      if (leaderByUserId.has(row.userId)) continue;
      leaderByUserId.set(row.userId, row.id);
      leaders.push({
        assignmentId: row.id,
        userId: row.user.id,
        userCode: row.user.userCode,
        fullName: row.user.fullName,
        username: row.user.username,
        email: row.user.email,
        roleCode: row.role.roleCode,
        validFrom: toIsoDay(row.validFrom),
        validTo: row.validTo ? toIsoDay(row.validTo) : null,
      });
    }

    const memberDtos: OrgUnitMemberDto[] = members
      .map((member) => ({
        id: member.id,
        userCode: member.userCode,
        fullName: member.fullName,
        username: member.username,
        email: member.email,
        status: member.status,
        isLeader: leaderByUserId.has(member.id),
        leaderAssignmentId: leaderByUserId.get(member.id) ?? null,
      }))
      .sort((a, b) => {
        if (a.isLeader !== b.isLeader) return a.isLeader ? -1 : 1;
        return a.fullName.localeCompare(b.fullName, 'vi');
      });

    return {
      unitId,
      leaderRoleCode,
      leaders,
      members: memberDtos,
    };
  }

  async addMember(
    unitId: string,
    dto: AddOrgUnitMemberDto,
    actorId: string,
  ): Promise<AddedOrgUnitMemberDto> {
    const unit = await this.requireUnit(unitId);

    if (dto.userId) {
      const existing = await this.prisma.user.findUnique({
        where: { id: dto.userId },
        select: {
          id: true,
          userCode: true,
          fullName: true,
          username: true,
          email: true,
          status: true,
        },
      });
      if (!existing) {
        throw new AppException(ORG_UNIT_ERRORS.MEMBER_NOT_FOUND);
      }
      const updated = await this.prisma.user.update({
        where: { id: existing.id },
        data: { orgUnitId: unitId },
        select: {
          id: true,
          userCode: true,
          fullName: true,
          username: true,
          email: true,
          status: true,
        },
      });
      this.logger.log(
        `User ${updated.username} attached to unit ${unitId} by ${actorId}`,
      );
      return {
        member: { ...updated, isLeader: false, leaderAssignmentId: null },
        temporaryPassword: null,
      };
    }

    if (!dto.fullName?.trim()) {
      throw new AppException(ORG_UNIT_ERRORS.MEMBER_INPUT_REQUIRED);
    }

    const fullName = dto.fullName.trim();
    const username = await this.generateUniqueUsername(fullName, unit.unitCode);
    const userCode = await this.generateUniqueUserCode();
    const temporaryPassword = generateTemporaryPassword();
    const r5Role = await this.prisma.role.findUnique({
      where: { roleCode: 'R5' },
      select: { id: true },
    });
    const today = todayDate();

    const created = await this.prisma.user.create({
      data: {
        username,
        userCode,
        fullName,
        email: dto.email ?? null,
        orgUnitId: unitId,
        passwordHash: await this.passwords.hash(temporaryPassword),
        mustChangePassword: false,
        ...(r5Role
          ? {
              roleAssignments: {
                create: {
                  roleId: r5Role.id,
                  scopeType: ScopeType.UNIT,
                  scopeUnitId: unitId,
                  validFrom: today,
                  assignedById: actorId,
                },
              },
            }
          : {}),
      },
      select: {
        id: true,
        userCode: true,
        fullName: true,
        username: true,
        email: true,
        status: true,
      },
    });
    this.logger.log(
      `Quick-created lecturer ${created.username} in unit ${unitId} by ${actorId}`,
    );
    return {
      member: { ...created, isLeader: false, leaderAssignmentId: null },
      temporaryPassword,
    };
  }

  async updateMember(
    unitId: string,
    userId: string,
    dto: UpdateOrgUnitMemberDto,
  ): Promise<OrgUnitMemberDto> {
    await this.requireUnit(unitId);
    const member = await this.prisma.user.findFirst({
      where: { id: userId, orgUnitId: unitId },
      select: { id: true },
    });
    if (!member) {
      throw new AppException(ORG_UNIT_ERRORS.MEMBER_NOT_FOUND);
    }
    const updated = await preserveAcademicOffice(this.prisma, (tx) =>
      tx.user.update({
        where: { id: userId },
        data: {
          ...(dto.fullName !== undefined ? { fullName: dto.fullName } : {}),
          ...(dto.email !== undefined ? { email: dto.email } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
        },
        select: {
          id: true,
          userCode: true,
          fullName: true,
          username: true,
          email: true,
          status: true,
        },
      }),
    );
    return { ...updated, isLeader: false, leaderAssignmentId: null };
  }

  async removeMember(
    unitId: string,
    userId: string,
    actorId: string,
  ): Promise<void> {
    const unit = await this.requireUnit(unitId);
    const leaderRoleCode = leaderRoleCodeForUnit(unit);
    const today = todayDate();
    const member = await this.prisma.user.findFirst({
      where: { id: userId, orgUnitId: unitId },
      select: { id: true },
    });
    if (!member) {
      throw new AppException(ORG_UNIT_ERRORS.MEMBER_NOT_FOUND);
    }
    const activeLeader = await this.prisma.roleAssignment.findFirst({
      where: {
        userId,
        revokedAt: null,
        role: { roleCode: leaderRoleCode },
        OR: [{ validTo: null }, { validTo: { gte: today } }],
        ...(leaderRoleCode === 'R2'
          ? { scopeType: ScopeType.UNIT, scopeUnitId: unitId }
          : {}),
      },
      select: { id: true },
    });
    if (activeLeader) {
      throw new AppException(ORG_UNIT_ERRORS.MEMBER_IS_ACTIVE_LEADER);
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { orgUnitId: null },
    });
    this.logger.log(
      `User ${userId} detached from unit ${unitId} by ${actorId}`,
    );
  }

  async appointLeader(
    unitId: string,
    dto: AppointOrgUnitLeaderDto,
    actorId: string,
  ): Promise<OrgUnitLeaderDto> {
    const unit = await this.requireUnit(unitId);
    const leaderRoleCode = leaderRoleCodeForUnit(unit);

    const member = await this.prisma.user.findUnique({
      where: { id: dto.userId },
      select: {
        id: true,
        orgUnitId: true,
        status: true,
        userCode: true,
        fullName: true,
        username: true,
        email: true,
      },
    });
    if (
      !member ||
      member.orgUnitId !== unitId ||
      member.status !== UserStatus.ACTIVE
    ) {
      throw new AppException(ORG_UNIT_ERRORS.MEMBER_NOT_IN_UNIT);
    }

    const role = await this.prisma.role.findUnique({
      where: { roleCode: leaderRoleCode },
      select: { id: true, roleCode: true },
    });
    if (!role) {
      throw new AppException(ORG_UNIT_ERRORS.LEADER_NOT_FOUND);
    }

    const today = todayDate();
    const period = parsePeriod(dto.validFrom ?? toIsoDay(today), dto.validTo);
    const scopeType =
      leaderRoleCode === 'R2' ? ScopeType.UNIT : ScopeType.SYSTEM;
    const scopeUnitId = leaderRoleCode === 'R2' ? unitId : null;

    const existing = await this.prisma.roleAssignment.findFirst({
      where: {
        userId: member.id,
        roleId: role.id,
        scopeType,
        scopeUnitId,
        revokedAt: null,
        OR: [{ validTo: null }, { validTo: { gte: today } }],
      },
      select: { id: true },
    });
    if (existing) {
      throw new AppException(ORG_UNIT_ERRORS.LEADER_ALREADY_APPOINTED);
    }

    const created = await this.prisma.roleAssignment.create({
      data: {
        userId: member.id,
        roleId: role.id,
        scopeType,
        scopeUnitId,
        ...period,
        assignedById: actorId,
      },
      select: { id: true, validFrom: true, validTo: true },
    });
    this.logger.log(
      `Appointed ${member.username} as ${leaderRoleCode} of unit ${unitId} by ${actorId}`,
    );

    return {
      assignmentId: created.id,
      userId: member.id,
      userCode: member.userCode,
      fullName: member.fullName,
      username: member.username,
      email: member.email,
      roleCode: role.roleCode,
      validFrom: toIsoDay(created.validFrom),
      validTo: created.validTo ? toIsoDay(created.validTo) : null,
    };
  }

  async updateLeader(
    unitId: string,
    assignmentId: string,
    dto: UpdateOrgUnitLeaderDto,
  ): Promise<OrgUnitLeaderDto> {
    const unit = await this.requireUnit(unitId);
    const leaderRoleCode = leaderRoleCodeForUnit(unit);
    const existing = await this.prisma.roleAssignment.findFirst({
      where: {
        id: assignmentId,
        revokedAt: null,
        role: { roleCode: leaderRoleCode },
        ...(leaderRoleCode === 'R2' ? { scopeUnitId: unitId } : {}),
      },
      select: {
        id: true,
        validFrom: true,
        validTo: true,
        role: { select: { roleCode: true } },
        user: {
          select: {
            id: true,
            userCode: true,
            fullName: true,
            username: true,
            email: true,
          },
        },
      },
    });
    if (!existing) {
      throw new AppException(ORG_UNIT_ERRORS.LEADER_NOT_FOUND);
    }
    const nextFrom = dto.validFrom ?? toIsoDay(existing.validFrom);
    const nextTo =
      dto.validTo === undefined
        ? existing.validTo
          ? toIsoDay(existing.validTo)
          : null
        : dto.validTo;
    const period = parsePeriod(nextFrom, nextTo);
    const updated = await preserveAcademicOffice(this.prisma, (tx) =>
      tx.roleAssignment.update({
        where: { id: existing.id },
        data: period,
        select: { id: true, validFrom: true, validTo: true },
      }),
    );
    return {
      assignmentId: updated.id,
      userId: existing.user.id,
      userCode: existing.user.userCode,
      fullName: existing.user.fullName,
      username: existing.user.username,
      email: existing.user.email,
      roleCode: existing.role.roleCode,
      validFrom: toIsoDay(updated.validFrom),
      validTo: updated.validTo ? toIsoDay(updated.validTo) : null,
    };
  }

  async removeLeader(
    unitId: string,
    assignmentId: string,
    actorId: string,
  ): Promise<void> {
    const unit = await this.requireUnit(unitId);
    const leaderRoleCode = leaderRoleCodeForUnit(unit);
    const existing = await this.prisma.roleAssignment.findFirst({
      where: {
        id: assignmentId,
        revokedAt: null,
        role: { roleCode: leaderRoleCode },
        ...(leaderRoleCode === 'R2' ? { scopeUnitId: unitId } : {}),
      },
      select: { id: true },
    });
    if (!existing) {
      throw new AppException(ORG_UNIT_ERRORS.LEADER_NOT_FOUND);
    }
    await preserveAcademicOffice(this.prisma, (tx) =>
      tx.roleAssignment.update({
        where: { id: existing.id },
        data: { revokedAt: new Date(), revokedById: actorId },
      }),
    );
    this.logger.log(
      `Revoked leader assignment ${assignmentId} in unit ${unitId} by ${actorId}`,
    );
  }

  private async requireUnit(unitId: string) {
    const unit = await this.prisma.orgUnit.findUnique({
      where: { id: unitId },
      select: { id: true, unitCode: true, unitType: true },
    });
    if (!unit) {
      throw new AppException(ORG_UNIT_ERRORS.ORG_UNIT_NOT_FOUND);
    }
    return unit;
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
}

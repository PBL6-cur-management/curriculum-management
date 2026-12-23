import { ApiProperty } from '@nestjs/swagger';
import type { Prisma } from '../../generated/prisma/client.js';
import {
  ProgramStatus,
  SubjectGroupMemberRole,
  SubjectGroupStatus,
  UserStatus,
} from '../../generated/prisma/client.js';
import { OrgUnitRefDto } from '../../shared/dtos/ref.dto.js';

// ScopeSourceReader also derives R5 from teaching a course owned by a group.
export const GROUP_TEACHING = {
  course: { ownerGroupId: { not: null } },
} as const satisfies Prisma.CourseLecturerWhereInput;

export const USER_DETAIL_SELECT = {
  id: true,
  username: true,
  userCode: true,
  fullName: true,
  email: true,
  status: true,
  mustChangePassword: true,
  createdAt: true,
  updatedAt: true,
  orgUnit: { select: { id: true, unitCode: true, unitName: true } },
  roleAssignments: {
    where: { revokedAt: null },
    select: {
      validFrom: true,
      validTo: true,
      role: { select: { roleCode: true } },
    },
  },
  subjectGroupMemberships: {
    where: {
      revokedAt: null,
      subjectGroup: { status: SubjectGroupStatus.ACTIVE },
    },
    select: {
      memberRole: true,
      validFrom: true,
      validTo: true,
    },
  },
  programDirectorships: {
    where: { revokedAt: null, program: { status: ProgramStatus.ACTIVE } },
    select: {
      validFrom: true,
      validTo: true,
    },
  },
  courseTeachingAssignments: {
    where: GROUP_TEACHING,
    select: { id: true },
    take: 1,
  },
  student: { select: { id: true } },
} as const satisfies Prisma.UserSelect;

export type UserRow = Prisma.UserGetPayload<{
  select: typeof USER_DETAIL_SELECT;
}>;

export class UserSummaryDto {
  @ApiProperty() id!: string;
  @ApiProperty() username!: string;
  @ApiProperty() userCode!: string;
  @ApiProperty() fullName!: string;
  @ApiProperty({ type: String, nullable: true }) email!: string | null;
  @ApiProperty({ type: OrgUnitRefDto, nullable: true })
  orgUnit!: OrgUnitRefDto | null;
  @ApiProperty({ enum: UserStatus }) status!: UserStatus;
  @ApiProperty({ type: [String] }) activeRoleCodes!: string[];
}

export class UserDetailDto extends UserSummaryDto {
  @ApiProperty() mustChangePassword!: boolean;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}

export class UserPageDto {
  @ApiProperty({ type: [UserSummaryDto] }) items!: UserSummaryDto[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
}

export class TemporaryPasswordDto {
  @ApiProperty() temporaryPassword!: string;
}

export class CreatedUserDto {
  @ApiProperty({ type: UserDetailDto }) user!: UserDetailDto;
  @ApiProperty() temporaryPassword!: string;
}

function isLiveOn(
  period: { validFrom: Date; validTo: Date | null },
  today: Date,
): boolean {
  return (
    period.validFrom <= today && (!period.validTo || period.validTo >= today)
  );
}

function collectActiveRoleCodes(row: UserRow, today: Date): string[] {
  const codes = new Set<string>();
  for (const assignment of row.roleAssignments ?? []) {
    if (isLiveOn(assignment, today)) {
      codes.add(assignment.role.roleCode);
    }
  }
  for (const directorship of row.programDirectorships ?? []) {
    if (isLiveOn(directorship, today)) {
      codes.add('R3');
      break;
    }
  }
  for (const membership of row.subjectGroupMemberships ?? []) {
    if (!isLiveOn(membership, today)) continue;
    codes.add('R5');
    if (membership.memberRole === SubjectGroupMemberRole.COORDINATOR) {
      codes.add('R4');
    }
  }
  if (row.courseTeachingAssignments?.length) codes.add('R5');
  if (row.student) {
    codes.add('R6');
  }
  return [...codes].sort((a, b) => a.localeCompare(b));
}

export function toUserSummaryDto(row: UserRow, today: Date): UserSummaryDto {
  return {
    id: row.id,
    username: row.username,
    userCode: row.userCode,
    fullName: row.fullName,
    email: row.email,
    orgUnit: row.orgUnit,
    status: row.status,
    activeRoleCodes: collectActiveRoleCodes(row, today),
  };
}

export function toUserDetailDto(row: UserRow, today: Date): UserDetailDto {
  return {
    id: row.id,
    username: row.username,
    userCode: row.userCode,
    fullName: row.fullName,
    email: row.email,
    orgUnit: row.orgUnit,
    status: row.status,
    activeRoleCodes: collectActiveRoleCodes(row, today),
    mustChangePassword: row.mustChangePassword,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

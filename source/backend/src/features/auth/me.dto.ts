import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../../shared/auth/authenticated-user.js';
import { ScopeType } from '../../generated/prisma/client.js';
import {
  PERMISSION_CODES,
  type PermissionCode,
} from '../../shared/authz/permission-codes.js';
import type { AccessContext } from '../../shared/authz/access-context.js';
import { OrgUnitRefDto } from '../../shared/dtos/ref.dto.js';

export class MeRoleDto {
  @ApiProperty() roleCode: string;
  @ApiProperty() roleName: string;
  @ApiProperty({ enum: ScopeType }) scopeType: ScopeType;
  @ApiProperty({ type: OrgUnitRefDto, nullable: true })
  scopeUnit: OrgUnitRefDto | null;
  @ApiProperty() derived: boolean;
}

export class AvailableRoleDto {
  @ApiProperty() roleCode: string;
  @ApiProperty() roleName: string;
}

export class MeDto {
  @ApiProperty() id: string;
  @ApiProperty() username: string;
  @ApiProperty() userCode: string;
  @ApiProperty() fullName: string;
  @ApiProperty({ type: String, nullable: true }) email: string | null;
  @ApiProperty() mustChangePassword: boolean;
  @ApiPropertyOptional() isPublicDemo?: boolean;
  @ApiProperty({ type: OrgUnitRefDto, nullable: true })
  orgUnit: OrgUnitRefDto | null;
  @ApiProperty({ type: String, nullable: true })
  activeRoleCode: string | null;
  @ApiProperty({ type: [AvailableRoleDto] })
  availableRoles: AvailableRoleDto[];
  @ApiProperty({ type: [MeRoleDto] }) roles: MeRoleDto[];
  @ApiProperty({
    enum: PERMISSION_CODES,
    isArray: true,
    enumName: 'PermissionCode',
  })
  permissions: PermissionCode[];
  // "Chờ tôi duyệt" applies: an approver role (R1, or R3/R4 derived from assignments) or a usable delegation today.
  @ApiProperty() canApprove: boolean;
}

// Roles whose holders are named on approval steps (R4 level 1, R3 level 2) or act on pools (R2 level 3, R1 level 4).
export const APPROVER_ROLE_CODES: readonly string[] = ['R1', 'R2', 'R3', 'R4'];

export function toMeDto(
  user: AuthenticatedUser,
  orgUnit: OrgUnitRefDto | null,
  access: AccessContext,
  hasDelegatedApproval: boolean,
): MeDto {
  const allRoles = access.allRoles ?? [];
  const availableRoles: AvailableRoleDto[] =
    allRoles.length > 0
      ? allRoles.map((role) => ({
          roleCode: role.roleCode,
          roleName: role.roleName,
        }))
      : [
          ...new Map(
            access.assignments.map((a) => [a.roleCode, a.roleName]),
          ).entries(),
        ].map(([roleCode, roleName]) => ({ roleCode, roleName }));
  return {
    id: user.id,
    username: user.username,
    userCode: user.userCode,
    fullName: user.fullName,
    email: access.isPublicDemo ? null : user.email,
    ...(access.isPublicDemo && { isPublicDemo: true }),
    mustChangePassword: user.mustChangePassword,
    orgUnit,
    activeRoleCode: access.activeRoleCode ?? null,
    availableRoles,
    roles: access.assignments.map((assignment) => ({
      roleCode: assignment.roleCode,
      roleName: assignment.roleName,
      scopeType: assignment.scopeType,
      scopeUnit: assignment.scopeUnit,
      derived: assignment.assignmentId === null,
    })),
    permissions: access.heldPermissions(),
    canApprove:
      hasDelegatedApproval ||
      access.assignments.some((assignment) =>
        APPROVER_ROLE_CODES.includes(assignment.roleCode),
      ),
  };
}

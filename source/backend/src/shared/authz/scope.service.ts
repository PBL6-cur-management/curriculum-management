import { Injectable } from '@nestjs/common';
import {
  OrgUnitStatus,
  ScopeSource,
  ScopeType,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { maySelfApprove } from '../change-requests/self-approval.js';
import { todayDate } from '../time/today.js';
import { coversDay } from '../time/validity.js';
import {
  AccessContext,
  type ActiveAssignment,
  EMPTY_SCOPE_IDS,
  type PermissionGrant,
  type ResolvedScope,
  type RoleSummary,
  type ScopeTarget,
} from './access-context.js';
import { PERMISSIONS, type PermissionCode } from './permission-codes.js';
import { ScopeSourceReader } from './scope-source.reader.js';

const ROLE_ORDER: readonly string[] = ['R1', 'R2', 'R3', 'R4', 'R5', 'R6'];

// Keep the public R1–R5 walkthrough separate from student records, credentials,
// integrations and administrative grants, including grants derived from teaching.
const PRIVATE_PERMISSIONS = new Set<PermissionCode>([
  PERMISSIONS.USER_MANAGE,
  PERMISSIONS.PERMISSION_MANAGE,
  PERMISSIONS.DELEGATION_MANAGE,
  PERMISSIONS.DIRECTOR_ASSIGN,
  PERMISSIONS.CHANGE_REQUEST_CREATE_ORGANIZATIONAL,
  PERMISSIONS.INTEGRATION_CLIENT_MANAGE,
  PERMISSIONS.BACKUP_VIEW,
  PERMISSIONS.AUDIT_LOG_VIEW,
  PERMISSIONS.DATA_IMPORT_EXCEL,
]);

function publicDemoAssignment(assignment: ActiveAssignment): ActiveAssignment {
  const permissions = new Map(assignment.permissions);
  for (const code of PRIVATE_PERMISSIONS) permissions.delete(code);
  return { ...assignment, permissions };
}

function distinctRoles(
  assignments: readonly ActiveAssignment[],
): RoleSummary[] {
  const map = new Map<string, string>();
  for (const assignment of assignments) {
    if (!map.has(assignment.roleCode)) {
      map.set(assignment.roleCode, assignment.roleName);
    }
  }
  return [...map.entries()]
    .map(([roleCode, roleName]) => ({ roleCode, roleName }))
    .sort((a, b) => {
      const ai = ROLE_ORDER.indexOf(a.roleCode);
      const bi = ROLE_ORDER.indexOf(b.roleCode);
      if (ai !== -1 && bi !== -1) return ai - bi;
      if (ai !== -1) return -1;
      if (bi !== -1) return 1;
      return a.roleCode.localeCompare(b.roleCode, 'vi');
    });
}

const ROLE_WITH_PERMISSIONS = {
  id: true,
  roleCode: true,
  roleName: true,
  scopeSource: true,
  rolePermissions: {
    select: {
      mode: true,
      scope: true,
      permission: { select: { permissionCode: true } },
    },
  },
} as const;

@Injectable()
export class ScopeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sources: ScopeSourceReader,
  ) {}

  async loadAccess(
    userId: string,
    activeRoleCode?: string | null,
  ): Promise<AccessContext> {
    const today = todayDate();
    const [manual, derived, canSelfApprove] = await Promise.all([
      this.loadManualAssignments(userId, today),
      this.loadDerivedAssignments(userId, today),
      // Only prisma/demo-account.ts sets this flag, even for a custom username.
      maySelfApprove(this.prisma, userId),
    ]);
    // Set DEMO_FULL_ACCESS=true during live capstone demos to unlock admin screens
    // (roles, permissions, org units, subject groups) on the demo account while keeping canSelfApprove.
    const isPublicDemo =
      canSelfApprove && process.env.DEMO_FULL_ACCESS !== 'true';
    const assignments = [...manual, ...derived];
    const allAssignments = isPublicDemo
      ? assignments.map(publicDemoAssignment)
      : assignments;
    const allRoles = distinctRoles(allAssignments);
    if (activeRoleCode && allRoles.length > 0) {
      const effectiveRole = allRoles.some(
        (role) => role.roleCode === activeRoleCode,
      )
        ? activeRoleCode
        : allRoles[0]!.roleCode;
      const filtered = allAssignments.filter(
        (assignment) => assignment.roleCode === effectiveRole,
      );
      return new AccessContext(
        userId,
        filtered,
        effectiveRole,
        allRoles,
        isPublicDemo,
      );
    }
    const singleRole = allRoles.length === 1 ? allRoles[0]!.roleCode : null;
    return new AccessContext(
      userId,
      allAssignments,
      singleRole,
      allRoles,
      isPublicDemo,
    );
  }

  forCourseProposal(
    access: AccessContext,
    target: { courseId: string } | { requestId: string },
  ) {
    return this.sources.forCourseProposal(access, target);
  }

  private async loadManualAssignments(
    userId: string,
    today: Date,
  ): Promise<ActiveAssignment[]> {
    const rows = await this.prisma.roleAssignment.findMany({
      where: {
        userId,
        revokedAt: null,
        ...coversDay(today),
      },
      select: {
        id: true,
        scopeType: true,
        scopeUnit: { select: { id: true, unitCode: true, unitName: true } },
        role: { select: ROLE_WITH_PERMISSIONS },
      },
    });
    const needsTree = rows.some((row) => row.scopeType === ScopeType.UNIT);
    const children = needsTree
      ? await this.loadChildrenByParent()
      : new Map<string, string[]>();
    return rows.map((row) => ({
      assignmentId: row.id,
      roleId: row.role.id,
      roleCode: row.role.roleCode,
      roleName: row.role.roleName,
      scopeSource: row.role.scopeSource,
      scopeType: row.scopeType,
      scopeUnit: row.scopeUnit,
      scope:
        row.role.roleCode === 'R6'
          ? { ...EMPTY_SCOPE_IDS, all: false }
          : row.scopeType === ScopeType.SYSTEM
            ? { all: true }
            : unitScope(
                row.scopeUnit
                  ? descendantsAndSelf(row.scopeUnit.id, children)
                  : [],
              ),
      permissions: toGrantMap(row.role.rolePermissions),
    }));
  }

  private async loadDerivedAssignments(
    userId: string,
    today: Date,
  ): Promise<ActiveAssignment[]> {
    const roles = await this.prisma.role.findMany({
      where: { scopeSource: { not: ScopeSource.NONE } },
      select: ROLE_WITH_PERMISSIONS,
    });
    const assignments = await Promise.all(
      roles.map(async (role): Promise<ActiveAssignment | null> => {
        const target = await this.sources.activeTargets(
          role.scopeSource as Exclude<ScopeSource, 'NONE'>,
          userId,
          today,
        );
        const scope = targetScope(target);
        if (isEmpty(scope)) {
          return null;
        }
        return {
          assignmentId: null,
          roleId: role.id,
          roleCode: role.roleCode,
          roleName: role.roleName,
          scopeSource: role.scopeSource,
          scopeType: ScopeType.ASSIGNMENT,
          scopeUnit: null,
          scope,
          permissions: toGrantMap(role.rolePermissions),
        };
      }),
    );
    return assignments.filter((assignment) => assignment !== null);
  }

  private async loadChildrenByParent(): Promise<Map<string, string[]>> {
    const units = await this.prisma.orgUnit.findMany({
      where: { status: OrgUnitStatus.ACTIVE },
      select: { id: true, parentUnitId: true },
    });
    const children = new Map<string, string[]>();
    for (const unit of units) {
      if (unit.parentUnitId) {
        children.set(unit.parentUnitId, [
          ...(children.get(unit.parentUnitId) ?? []),
          unit.id,
        ]);
      }
    }
    return children;
  }
}

function descendantsAndSelf(
  rootId: string,
  children: Map<string, string[]>,
): string[] {
  const found = [rootId];
  for (let index = 0; index < found.length; index += 1) {
    found.push(...(children.get(found[index]) ?? []));
  }
  return found;
}

function unitScope(orgUnitIds: string[]): ResolvedScope {
  return { ...EMPTY_SCOPE_IDS, all: false, orgUnitIds: new Set(orgUnitIds) };
}

function targetScope(target: ScopeTarget): ResolvedScope {
  return {
    all: false,
    orgUnitIds: new Set(target.orgUnitIds),
    subjectGroupIds: new Set(target.subjectGroupIds),
    programIds: new Set(target.programIds),
    studentIds: new Set(target.studentIds),
  };
}

function isEmpty(scope: ResolvedScope): boolean {
  return (
    !scope.all &&
    scope.orgUnitIds.size +
      scope.subjectGroupIds.size +
      scope.programIds.size +
      scope.studentIds.size ===
      0
  );
}

function toGrantMap(
  rows: {
    mode: PermissionGrant['mode'];
    scope: PermissionGrant['scope'];
    permission: { permissionCode: string };
  }[],
): Map<PermissionCode, PermissionGrant> {
  return new Map(
    rows.map((row) => [
      row.permission.permissionCode as PermissionCode,
      { mode: row.mode, scope: row.scope },
    ]),
  );
}

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  OrgUnitStatus,
  PermissionMode,
  PermissionScope,
  ScopeSource,
  ScopeType,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PERMISSIONS } from './permission-codes.js';
import { ScopeService } from './scope.service.js';
import { ScopeSourceReader } from './scope-source.reader.js';
import type { ScopeTarget } from './access-context.js';

const permissionRows = [
  {
    mode: PermissionMode.DIRECT,
    scope: PermissionScope.SCOPED,
    permission: { permissionCode: 'course.view' },
  },
];

describe('ScopeService', () => {
  let roleAssignmentFindMany: ReturnType<typeof vi.fn>;
  let roleFindMany: ReturnType<typeof vi.fn>;
  let orgUnitFindMany: ReturnType<typeof vi.fn>;
  let service: ScopeService;
  let sourceReader: ScopeSourceReader;

  beforeEach(() => {
    roleAssignmentFindMany = vi.fn().mockResolvedValue([]);
    roleFindMany = vi.fn().mockResolvedValue([]);
    orgUnitFindMany = vi.fn().mockResolvedValue([]);
    const prisma = {
      roleAssignment: { findMany: roleAssignmentFindMany },
      role: { findMany: roleFindMany },
      orgUnit: { findMany: orgUnitFindMany },
      subjectGroupMember: { findMany: vi.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;
    sourceReader = new ScopeSourceReader(prisma);
    service = new ScopeService(prisma, sourceReader);
  });

  it('queries only active, unrevoked assignments', async () => {
    await service.loadAccess('user-1');

    expect(roleAssignmentFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userId: 'user-1',
          revokedAt: null,
          validFrom: { lte: expect.any(Date) },
          OR: [{ validTo: null }, { validTo: { gte: expect.any(Date) } }],
        }),
      }),
    );
  });

  it('uses only the first remaining role when the active role was revoked', async () => {
    roleAssignmentFindMany.mockResolvedValue(
      [
        { roleCode: 'R5', permissionCode: PERMISSIONS.COURSE_EDIT },
        { roleCode: 'R4', permissionCode: PERMISSIONS.COURSE_VIEW },
      ].map(({ roleCode, permissionCode }) => ({
        id: `assignment-${roleCode}`,
        scopeType: ScopeType.SYSTEM,
        scopeUnit: null,
        role: {
          id: `role-${roleCode}`,
          roleCode,
          roleName: roleCode,
          scopeSource: ScopeSource.NONE,
          rolePermissions: [
            { ...permissionRows[0], permission: { permissionCode } },
          ],
        },
      })),
    );

    const access = await service.loadAccess('user-1', 'R3');

    expect(access.activeRoleCode).toBe('R4');
    expect(access.allRoles.map(({ roleCode }) => roleCode)).toEqual([
      'R4',
      'R5',
    ]);
    expect(access.assignments.map(({ roleCode }) => roleCode)).toEqual(['R4']);
    expect(access.heldPermissions()).toEqual([PERMISSIONS.COURSE_VIEW]);
  });

  it('expands a UNIT assignment to active descendants and itself', async () => {
    roleAssignmentFindMany.mockResolvedValue([
      {
        id: 'assignment-1',
        scopeType: ScopeType.UNIT,
        scopeUnit: { id: 'faculty', unitCode: 'F', unitName: 'Faculty' },
        role: {
          id: 'role-1',
          roleCode: 'R2',
          roleName: 'R2',
          scopeSource: ScopeSource.NONE,
          rolePermissions: permissionRows,
        },
      },
    ]);
    orgUnitFindMany.mockResolvedValue([
      { id: 'faculty', parentUnitId: null },
      { id: 'department', parentUnitId: 'faculty' },
      { id: 'office', parentUnitId: 'department' },
    ]);
    const access = await service.loadAccess('user-1');

    expect(access.assignments[0].scope).toMatchObject({
      all: false,
      orgUnitIds: new Set(['faculty', 'department', 'office']),
    });
    expect(orgUnitFindMany).toHaveBeenCalledWith({
      where: { status: OrgUnitStatus.ACTIVE },
      select: { id: true, parentUnitId: true },
    });
  });

  it('resolves SYSTEM assignments to all scope', async () => {
    roleAssignmentFindMany.mockResolvedValue([
      {
        id: 'assignment-1',
        scopeType: ScopeType.SYSTEM,
        scopeUnit: null,
        role: {
          id: 'role-1',
          roleCode: 'R1',
          roleName: 'R1',
          scopeSource: ScopeSource.NONE,
          rolePermissions: permissionRows,
        },
      },
    ]);

    const access = await service.loadAccess('user-1');

    expect(access.assignments[0].scope).toEqual({ all: true });
    expect(orgUnitFindMany).not.toHaveBeenCalled();
  });

  it('omits derived roles when their sources return no targets', async () => {
    roleFindMany.mockResolvedValue([
      {
        id: 'role-derived',
        roleCode: 'R4',
        roleName: 'R4',
        scopeSource: ScopeSource.SUBJECT_GROUP_COORDINATOR,
        rolePermissions: permissionRows,
      },
    ]);

    const access = await service.loadAccess('user-1');

    expect(access.assignments).toHaveLength(0);
    expect(roleFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { scopeSource: { not: ScopeSource.NONE } },
      }),
    );
  });

  it('loads derived targets concurrently and preserves role order despite completion order', async () => {
    const roles = [
      { roleCode: 'R4', scopeSource: ScopeSource.SUBJECT_GROUP_COORDINATOR },
      { roleCode: 'R3', scopeSource: ScopeSource.PROGRAM_DIRECTOR },
      { roleCode: 'R6', scopeSource: ScopeSource.OWN_ENROLLMENT },
    ].map((role) => ({
      ...role,
      id: `role-${role.roleCode}`,
      roleName: role.roleCode,
      rolePermissions: permissionRows,
    }));
    roleFindMany.mockResolvedValue(roles);
    const resolvers: ((target: ScopeTarget) => void)[] = [];
    const targets = vi
      .spyOn(sourceReader, 'activeTargets')
      .mockImplementation(
        () => new Promise<ScopeTarget>((resolve) => resolvers.push(resolve)),
      );
    const pending = service.loadAccess('user-1');
    await vi.waitFor(() => expect(targets).toHaveBeenCalledTimes(3));
    expect(targets.mock.calls.map(([source]) => source)).toEqual(
      roles.map((r) => r.scopeSource),
    );
    resolvers[2]({});
    resolvers[1]({ programIds: ['program'] });
    resolvers[0]({ subjectGroupIds: ['group'] });

    const access = await pending;
    expect(access.assignments.map((a) => a.roleCode)).toEqual(['R4', 'R3']);
    expect(access.assignments[0]).toMatchObject({
      assignmentId: null,
      scopeType: ScopeType.ASSIGNMENT,
      scopeUnit: null,
      scope: { all: false, subjectGroupIds: new Set(['group']) },
      permissions: new Map([
        [PERMISSIONS.COURSE_VIEW, { mode: 'DIRECT', scope: 'SCOPED' }],
      ]),
    });
    expect(access.assignments[1].scope).toMatchObject({
      programIds: new Set(['program']),
    });
  });
});

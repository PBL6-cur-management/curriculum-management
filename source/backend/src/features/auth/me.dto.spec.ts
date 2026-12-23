import { describe, expect, it } from 'vitest';
import type { AuthenticatedUser } from '../../shared/auth/authenticated-user.js';
import type { AccessContext } from '../../shared/authz/access-context.js';
import { PERMISSIONS } from '../../shared/authz/permission-codes.js';
import type { ScopeSourceReader } from '../../shared/authz/scope-source.reader.js';
import { ScopeService } from '../../shared/authz/scope.service.js';
import type { PrismaService } from '../../shared/prisma/prisma.service.js';
import { toMeDto } from './me.dto.js';

const user = {
  id: 'u1',
  username: 'gv01',
  userCode: 'GV01',
  fullName: 'Giảng viên',
  email: null,
  mustChangePassword: false,
} as unknown as AuthenticatedUser;

function access(...roleCodes: string[]): AccessContext {
  return {
    assignments: roleCodes.map((roleCode) => ({
      assignmentId: null,
      roleCode,
      roleName: roleCode,
      scopeType: 'NONE',
      scopeUnit: null,
    })),
    heldPermissions: () => [],
  } as unknown as AccessContext;
}

describe('toMeDto canApprove', () => {
  it('identifies the public demo in the UI without including a contact address', () => {
    const demo = Object.assign(access('R1'), { isPublicDemo: true });
    expect(
      toMeDto({ ...user, email: 'private@example.test' }, null, demo, false),
    ).toMatchObject({ isPublicDemo: true, email: null, canApprove: true });
  });
  it('keeps the switcher choices but drops admin grants and approval on R1 to R5 switch', async () => {
    const assignments = [
      ['R1', PERMISSIONS.USER_MANAGE],
      ['R5', PERMISSIONS.COURSE_VIEW],
    ].map(([roleCode, permissionCode]) => ({
      id: roleCode,
      scopeType: 'SYSTEM',
      scopeUnit: null,
      role: {
        id: roleCode,
        roleCode,
        roleName: roleCode,
        scopeSource: 'NONE',
        rolePermissions: [
          { mode: 'DIRECT', scope: 'ALL', permission: { permissionCode } },
        ],
      },
    }));
    const scopes = new ScopeService(
      {
        user: { findUnique: async () => ({ canSelfApprove: false }) },
        roleAssignment: { findMany: async () => assignments },
        role: { findMany: async () => [] },
      } as unknown as PrismaService,
      {} as ScopeSourceReader,
    );
    const admin = toMeDto(
      user,
      null,
      await scopes.loadAccess(user.id, 'R1'),
      false,
    );
    const lecturer = toMeDto(
      user,
      null,
      await scopes.loadAccess(user.id, 'R5'),
      false,
    );
    expect(admin.canApprove).toBe(true);
    expect(admin.permissions).toEqual([PERMISSIONS.USER_MANAGE]);
    expect(lecturer.activeRoleCode).toBe('R5');
    expect(lecturer.availableRoles.map((role) => role.roleCode)).toEqual([
      'R1',
      'R5',
    ]);
    expect(lecturer.roles.map((role) => role.roleCode)).toEqual(['R5']);
    expect(lecturer.permissions).toEqual([PERMISSIONS.COURSE_VIEW]);
    expect(lecturer.canApprove).toBe(false);
  });

  it('is true for R1, R2, R3 and R4 holders', () => {
    for (const role of ['R1', 'R2', 'R3', 'R4'])
      expect(toMeDto(user, null, access('R5', role), false).canApprove).toBe(
        true,
      );
  });

  it('is false for a lecturer or a student without a delegation', () => {
    expect(toMeDto(user, null, access('R5'), false).canApprove).toBe(false);
    expect(toMeDto(user, null, access('R6'), false).canApprove).toBe(false);
    expect(toMeDto(user, null, access(), false).canApprove).toBe(false);
  });

  it('is true for a lecturer who holds a usable delegation today', () => {
    expect(toMeDto(user, null, access('R5'), true).canApprove).toBe(true);
  });
});

import {
  OrgUnitType,
  ProgramStatus,
  ProgramVersionStatus,
  type Prisma,
} from '../../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { AccessContext } from './access-context.js';

export type RoleResourceScope =
  | { kind: 'ALL' }
  | { kind: 'FACULTY'; facultyIds: string[] }
  | { kind: 'PROGRAMS'; programIds: string[] }
  | { kind: 'GROUPS'; groupIds: string[] }
  | { kind: 'LECTURER'; lecturerId: string }
  | { kind: 'EMPTY' };

const SCOPED_ROLES = new Set(['R2', 'R3', 'R4', 'R5']);

/**
 * Resolves strict per-role resource visibility ("người nào người nấy chỉ thấy tài nguyên của mình"):
 *  - R1 (or legacy unscoped context without activeRoleCode): ALL
 *  - R2 (Ban lãnh đạo khoa): own faculty (orgUnitIds from UNIT scope, or user.orgUnit if FACULTY)
 *  - R3 (Giám đốc CTĐT): only assigned programs (ProgramDirector)
 *  - R4 (Điều phối nhóm chuyên môn): only coordinated subject groups
 *  - R5 (Giảng viên): only courses assigned in CourseLecturer & programs/majors using those courses
 */
export async function resolveRoleResourceScope(
  prisma: PrismaService,
  access: AccessContext,
): Promise<RoleResourceScope> {
  const role = access.activeRoleCode;
  if (!role || role === 'R1' || !SCOPED_ROLES.has(role)) {
    return { kind: 'ALL' };
  }

  if (role === 'R2') {
    const unitIds = [
      ...new Set(
        access.assignments.flatMap((a) =>
          a.scope.all ? [] : [...a.scope.orgUnitIds],
        ),
      ),
    ];
    if (unitIds.length > 0) {
      return { kind: 'FACULTY', facultyIds: unitIds };
    }
    if (prisma.user?.findUnique) {
      const actor = await prisma.user.findUnique({
        where: { id: access.userId },
        select: { orgUnit: { select: { id: true, unitType: true } } },
      });
      if (actor?.orgUnit?.unitType === OrgUnitType.FACULTY) {
        return { kind: 'FACULTY', facultyIds: [actor.orgUnit.id] };
      }
    }
    if (access.assignments.some((a) => a.scope.all)) {
      return { kind: 'ALL' };
    }
    return { kind: 'EMPTY' };
  }

  if (role === 'R3') {
    const programIds = [
      ...new Set(
        access.assignments.flatMap((a) =>
          a.scope.all ? [] : [...a.scope.programIds],
        ),
      ),
    ];
    if (programIds.length > 0) {
      return { kind: 'PROGRAMS', programIds };
    }
    return { kind: 'EMPTY' };
  }

  if (role === 'R4') {
    const groupIds = [
      ...new Set(
        access.assignments.flatMap((a) =>
          a.scope.all ? [] : [...a.scope.subjectGroupIds],
        ),
      ),
    ];
    if (groupIds.length > 0) {
      return { kind: 'GROUPS', groupIds };
    }
    return { kind: 'EMPTY' };
  }

  return { kind: 'LECTURER', lecturerId: access.userId };
}

export function programScopeWhere(
  scope: RoleResourceScope,
): Prisma.ProgramWhereInput {
  switch (scope.kind) {
    case 'ALL':
      return {};
    case 'FACULTY':
      return { facultyId: { in: scope.facultyIds } };
    case 'PROGRAMS':
      return { id: { in: scope.programIds } };
    case 'GROUPS':
      return {
        versions: {
          some: {
            sourceRequestId: null,
            curriculumItems: {
              some: { course: { ownerGroupId: { in: scope.groupIds } } },
            },
          },
        },
      };
    case 'LECTURER':
      return {
        versions: {
          some: {
            sourceRequestId: null,
            curriculumItems: {
              some: {
                course: {
                  lecturers: { some: { lecturerId: scope.lecturerId } },
                },
              },
            },
          },
        },
      };
    case 'EMPTY':
      return { id: { in: [] } };
  }
}

export function majorScopeWhere(
  scope: RoleResourceScope,
): Prisma.MajorWhereInput {
  switch (scope.kind) {
    case 'ALL':
      return {};
    case 'FACULTY':
      return { facultyId: { in: scope.facultyIds } };
    case 'PROGRAMS':
      return { programs: { some: { id: { in: scope.programIds } } } };
    case 'GROUPS':
      return {
        programs: {
          some: programScopeWhere(scope),
        },
      };
    case 'LECTURER':
      return {
        programs: {
          some: programScopeWhere(scope),
        },
      };
    case 'EMPTY':
      return { id: { in: [] } };
  }
}

export function courseScopeWhere(
  scope: RoleResourceScope,
): Prisma.CourseWhereInput {
  switch (scope.kind) {
    case 'ALL':
      return {};
    case 'FACULTY':
      return { ownerFacultyId: { in: scope.facultyIds } };
    case 'PROGRAMS':
      return {
        curriculumItems: {
          some: {
            version: {
              sourceRequestId: null,
              programId: { in: scope.programIds },
            },
          },
        },
      };
    case 'GROUPS':
      return { ownerGroupId: { in: scope.groupIds } };
    case 'LECTURER':
      return { lecturers: { some: { lecturerId: scope.lecturerId } } };
    case 'EMPTY':
      return { id: { in: [] } };
  }
}

/** Faculty catalog reads stay ownership-only; detail also follows live faculty programs. */
export function courseDetailScopeWhere(
  scope: RoleResourceScope,
): Prisma.CourseWhereInput {
  if (scope.kind !== 'FACULTY') return courseScopeWhere(scope);
  return {
    OR: [
      courseScopeWhere(scope),
      {
        curriculumItems: {
          some: {
            version: {
              sourceRequestId: null,
              status: {
                in: [
                  ProgramVersionStatus.ACTIVE,
                  ProgramVersionStatus.PENDING,
                  ProgramVersionStatus.DRAFT,
                ],
              },
              program: {
                status: ProgramStatus.ACTIVE,
                facultyId: { in: scope.facultyIds },
              },
            },
          },
        },
      },
    ],
  };
}

export function changeRequestScopeWhere(
  scope: RoleResourceScope,
): Prisma.ChangeRequestWhereInput {
  if (scope.kind === 'ALL') return {};
  if (scope.kind === 'EMPTY') return { id: { in: [] } };
  return {
    OR: [
      { program: programScopeWhere(scope) },
      { course: courseScopeWhere(scope) },
      ...(scope.kind === 'FACULTY' || scope.kind === 'GROUPS'
        ? [{ subjectGroup: subjectGroupScopeWhere(scope) }]
        : []),
    ],
  };
}

export function subjectGroupScopeWhere(
  scope: RoleResourceScope,
): Prisma.SubjectGroupWhereInput {
  switch (scope.kind) {
    case 'ALL':
      return {};
    case 'FACULTY':
      return { facultyId: { in: scope.facultyIds } };
    case 'PROGRAMS':
      return {
        faculty: { programs: { some: { id: { in: scope.programIds } } } },
      };
    case 'GROUPS':
      return { id: { in: scope.groupIds } };
    case 'LECTURER':
      return {
        OR: [
          {
            members: {
              some: { lecturerId: scope.lecturerId, revokedAt: null },
            },
          },
          {
            ownedCourses: {
              some: { lecturers: { some: { lecturerId: scope.lecturerId } } },
            },
          },
        ],
      };
    case 'EMPTY':
      return { id: { in: [] } };
  }
}

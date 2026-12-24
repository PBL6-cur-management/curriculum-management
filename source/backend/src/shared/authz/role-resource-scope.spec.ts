import { describe, expect, it, vi } from 'vitest';
import {
  OrgUnitType,
  ScopeSource,
  ScopeType,
} from '../../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import {
  AccessContext,
  type ActiveAssignment,
  EMPTY_SCOPE_IDS,
  type ResolvedScope,
} from './access-context.js';
import {
  courseDetailScopeWhere,
  changeRequestScopeWhere,
  courseScopeWhere,
  majorScopeWhere,
  programScopeWhere,
  resolveRoleResourceScope,
  subjectGroupScopeWhere,
  type RoleResourceScope,
} from './role-resource-scope.js';

function makeAssignment(
  roleCode: string,
  scope: ResolvedScope,
  scopeType: ScopeType = ScopeType.ASSIGNMENT,
): ActiveAssignment {
  return {
    assignmentId: 'asg-1',
    roleId: `role-${roleCode}`,
    roleCode,
    roleName: roleCode,
    scopeSource: ScopeSource.NONE,
    scopeType,
    scopeUnit: null,
    scope,
    permissions: new Map(),
  };
}

function makePrisma(unitType: OrgUnitType | null = null, unitId = 'fac-cntt') {
  return {
    user: {
      findUnique: vi
        .fn()
        .mockResolvedValue(
          unitType ? { orgUnit: { id: unitId, unitType } } : { orgUnit: null },
        ),
    },
  } as unknown as PrismaService;
}

describe('resolveRoleResourceScope', () => {
  it('widens faculty course detail only to live versions of active faculty programs', () => {
    const scope: RoleResourceScope = {
      kind: 'FACULTY',
      facultyIds: ['DUT-106'],
    };
    expect(courseScopeWhere(scope)).toEqual({
      ownerFacultyId: { in: ['DUT-106'] },
    });
    expect(courseDetailScopeWhere(scope)).toEqual({
      OR: [
        { ownerFacultyId: { in: ['DUT-106'] } },
        {
          curriculumItems: {
            some: {
              version: {
                sourceRequestId: null,
                status: { in: ['ACTIVE', 'PENDING', 'DRAFT'] },
                program: { status: 'ACTIVE', facultyId: { in: ['DUT-106'] } },
              },
            },
          },
        },
      ],
    });
    expect(changeRequestScopeWhere(scope)).toEqual({
      OR: [
        { program: { facultyId: { in: ['DUT-106'] } } },
        { course: { ownerFacultyId: { in: ['DUT-106'] } } },
        { subjectGroup: { facultyId: { in: ['DUT-106'] } } },
      ],
    });
  });

  it.each<RoleResourceScope>([
    { kind: 'ALL' },
    { kind: 'EMPTY' },
    { kind: 'PROGRAMS', programIds: ['p1'] },
    { kind: 'GROUPS', groupIds: ['g1'] },
    { kind: 'LECTURER', lecturerId: 'u1' },
  ])('preserves course detail scoping for $kind', (scope) => {
    expect(courseDetailScopeWhere(scope)).toEqual(courseScopeWhere(scope));
  });

  it('does not widen statistics for empty assignments', () => {
    expect(changeRequestScopeWhere({ kind: 'EMPTY' })).toEqual({
      id: { in: [] },
    });
    expect(changeRequestScopeWhere({ kind: 'ALL' })).toEqual({});
  });
  it('returns ALL for R1 and legacy null activeRoleCode', async () => {
    const prisma = makePrisma();
    const r1 = new AccessContext(
      'u1',
      [makeAssignment('R1', { all: true })],
      'R1',
    );
    const legacy = new AccessContext(
      'u1',
      [makeAssignment('R2', { all: true })],
      null,
    );

    expect(await resolveRoleResourceScope(prisma, r1)).toEqual({ kind: 'ALL' });
    expect(await resolveRoleResourceScope(prisma, legacy)).toEqual({
      kind: 'ALL',
    });
  });

  it.each(['R6', 'unknown', 'R2'])(
    'fails closed for %s without an assigned resource',
    async (role) => {
      const access = new AccessContext(
        'u',
        [makeAssignment(role, { all: true })],
        role,
      );
      expect(await resolveRoleResourceScope(makePrisma(), access)).toEqual({
        kind: 'EMPTY',
      });
    },
  );

  it('scopes R2 strictly to assigned UNIT orgUnitIds', async () => {
    const prisma = makePrisma();
    const r2 = new AccessContext(
      'u2',
      [
        makeAssignment(
          'R2',
          {
            ...EMPTY_SCOPE_IDS,
            all: false,
            orgUnitIds: new Set(['fac-cntt']),
          },
          ScopeType.UNIT,
        ),
      ],
      'R2',
    );
    const scope = await resolveRoleResourceScope(prisma, r2);
    expect(scope).toEqual({ kind: 'FACULTY', facultyIds: ['fac-cntt'] });
    expect(programScopeWhere(scope)).toEqual({
      facultyId: { in: ['fac-cntt'] },
    });
    expect(majorScopeWhere(scope)).toEqual({ facultyId: { in: ['fac-cntt'] } });
    expect(courseScopeWhere(scope)).toEqual({
      ownerFacultyId: { in: ['fac-cntt'] },
    });
    expect(subjectGroupScopeWhere(scope)).toEqual({
      facultyId: { in: ['fac-cntt'] },
    });
  });

  it('falls back to user.orgUnit if R2 has FACULTY orgUnit', async () => {
    const prisma = makePrisma(OrgUnitType.FACULTY, 'fac-cntt');
    const r2 = new AccessContext(
      'u2',
      [makeAssignment('R2', { all: true })],
      'R2',
    );

    expect(await resolveRoleResourceScope(prisma, r2)).toEqual({
      kind: 'FACULTY',
      facultyIds: ['fac-cntt'],
    });
  });

  it('scopes R3 strictly to assigned programIds (or EMPTY if none)', async () => {
    const prisma = makePrisma();
    const r3 = new AccessContext(
      'u3',
      [
        makeAssignment('R3', {
          ...EMPTY_SCOPE_IDS,
          all: false,
          programIds: new Set(['prog-1', 'prog-2']),
        }),
      ],
      'R3',
    );
    const scope = await resolveRoleResourceScope(prisma, r3);
    expect(scope).toEqual({
      kind: 'PROGRAMS',
      programIds: ['prog-1', 'prog-2'],
    });
    expect(programScopeWhere(scope)).toEqual({
      id: { in: ['prog-1', 'prog-2'] },
    });
    expect(majorScopeWhere(scope)).toEqual({
      programs: { some: { id: { in: ['prog-1', 'prog-2'] } } },
    });

    const r3Empty = new AccessContext(
      'u3',
      [makeAssignment('R3', { all: true })],
      'R3',
    );
    expect(await resolveRoleResourceScope(prisma, r3Empty)).toEqual({
      kind: 'EMPTY',
    });
  });

  it('scopes R4 strictly to coordinated subjectGroupIds (or EMPTY if none)', async () => {
    const prisma = makePrisma();
    const r4 = new AccessContext(
      'u4',
      [
        makeAssignment('R4', {
          ...EMPTY_SCOPE_IDS,
          all: false,
          subjectGroupIds: new Set(['grp-cnpm']),
        }),
      ],
      'R4',
    );
    const scope = await resolveRoleResourceScope(prisma, r4);
    expect(scope).toEqual({ kind: 'GROUPS', groupIds: ['grp-cnpm'] });
    expect(courseScopeWhere(scope)).toEqual({
      ownerGroupId: { in: ['grp-cnpm'] },
    });
    expect(subjectGroupScopeWhere(scope)).toEqual({ id: { in: ['grp-cnpm'] } });
  });

  it('scopes R5 strictly to courses taught by lecturerId', async () => {
    const prisma = makePrisma();
    const r5 = new AccessContext(
      'u5',
      [makeAssignment('R5', { all: true })],
      'R5',
    );
    const scope = await resolveRoleResourceScope(prisma, r5);
    expect(scope).toEqual({ kind: 'LECTURER', lecturerId: 'u5' });
    expect(courseScopeWhere(scope)).toEqual({
      lecturers: { some: { lecturerId: 'u5' } },
    });
    expect(programScopeWhere(scope)).toEqual({
      versions: {
        some: {
          sourceRequestId: null,
          curriculumItems: {
            some: {
              course: {
                lecturers: { some: { lecturerId: 'u5' } },
              },
            },
          },
        },
      },
    });
  });
});

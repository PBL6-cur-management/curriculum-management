import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '../../generated/prisma/client.js';
import {
  AccessContext,
  EMPTY_SCOPE_IDS,
  type ActiveAssignment,
} from '../../shared/authz/access-context.js';
import { PERMISSIONS } from '../../shared/authz/permission-codes.js';
import type { PrismaService } from '../../shared/prisma/prisma.service.js';
import { ChangeRequestStatisticsService } from './change-request-statistics.service.js';
import { ReportSourceReader } from './report-source.reader.js';

function access(
  role: string | null,
  permissionScope: 'ALL' | 'SCOPED' = 'ALL',
) {
  const assignment: ActiveAssignment = {
    assignmentId: null,
    roleId: 'role',
    roleCode: role ?? 'R2',
    roleName: 'Role',
    scopeSource: 'NONE',
    scopeType: 'UNIT',
    scopeUnit: null,
    scope: {
      ...EMPTY_SCOPE_IDS,
      all: false,
      orgUnitIds: new Set(['DUT-106']),
      programIds: new Set(['p1']),
      subjectGroupIds: new Set(['g1']),
    },
    permissions: new Map([
      [
        PERMISSIONS.REPORT_EXPORT_ACCREDITATION,
        { mode: 'DIRECT', scope: permissionScope },
      ],
      [
        PERMISSIONS.CHANGE_REQUEST_STATISTICS,
        { mode: 'DIRECT', scope: permissionScope },
      ],
    ]),
  };
  return new AccessContext('user', [assignment], role);
}

const programFilters = [
  ['R2', { facultyId: { in: ['DUT-106'] } }],
  ['R3', { id: { in: ['p1'] } }],
  [
    'R4',
    {
      versions: {
        some: {
          sourceRequestId: null,
          curriculumItems: {
            some: { course: { ownerGroupId: { in: ['g1'] } } },
          },
        },
      },
    },
  ],
  [
    'R5',
    {
      versions: {
        some: {
          sourceRequestId: null,
          curriculumItems: {
            some: { course: { lecturers: { some: { lecturerId: 'user' } } } },
          },
        },
      },
    },
  ],
] as const;

describe('ReportSourceReader role scope', () => {
  it.each(programFilters)(
    'filters %s versions before reading their contents',
    async (role, program) => {
      const findFirst = vi.fn().mockResolvedValue(null);
      const reader = new ReportSourceReader({
        programVersion: { findFirst },
      } as unknown as PrismaService);
      await expect(
        reader.read(
          access(role),
          'outside',
          PERMISSIONS.REPORT_EXPORT_ACCREDITATION,
        ),
      ).rejects.toMatchObject({ code: 'REPORT_VERSION_NOT_FOUND' });
      expect(findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 'outside',
            sourceRequestId: null,
            NOT: { correctionOfId: { not: null }, status: 'DRAFT' },
            program,
          },
        }),
      );
    },
  );

  it.each(['R1', null, 'R2'])(
    'retains permission checks and issued-only rules for %s',
    async (role) => {
      const row = {
        id: 'v1',
        program: { id: 'p1', programCode: 'P1', facultyId: 'DUT-106' },
        status: 'DRAFT',
        totalCredits: new Prisma.Decimal(120),
        curriculumItems: [],
        electiveGroups: [],
        plos: [],
      };
      const findFirst = vi.fn().mockResolvedValue(row);
      const reader = new ReportSourceReader({
        programVersion: { findFirst },
      } as unknown as PrismaService);
      await expect(
        reader.read(
          access(role),
          'v1',
          PERMISSIONS.REPORT_EXPORT_ACCREDITATION,
        ),
      ).resolves.toMatchObject({ id: 'v1', programId: 'p1', items: [] });
      await expect(
        reader.read(
          access(role),
          'v1',
          PERMISSIONS.REPORT_EXPORT_ACCREDITATION,
          { issuedOnly: true },
        ),
      ).rejects.toMatchObject({ code: 'REPORT_VERSION_NOT_ISSUED' });
      row.program.facultyId = 'outside';
      row.program.id = 'outside';
      await expect(
        reader.read(
          access(role, 'SCOPED'),
          'v1',
          PERMISSIONS.REPORT_EXPORT_ACCREDITATION,
        ),
      ).rejects.toMatchObject({ code: 'REPORT_VERSION_NOT_FOUND' });
    },
  );
});

describe('ChangeRequestStatisticsService role scope', () => {
  const query = {
    from: '2026-01-01',
    to: '2026-12-01',
    programId: 'outside-program',
  };

  const requested = {
    OR: [
      { programId: 'outside-program' },
      {
        programId: null,
        course: {
          curriculumItems: {
            some: {
              version: {
                sourceRequestId: null,
                programId: { in: ['outside-program'] },
              },
            },
          },
        },
      },
    ],
  };
  it('intersects R2 faculty, permission, requested program and date filters', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const service = new ChangeRequestStatisticsService({
      changeRequest: { findMany },
    } as unknown as PrismaService);
    await expect(
      service.read(access('R2', 'SCOPED'), query),
    ).resolves.toMatchObject({ total: 0, scoped: true });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          createdAt: {
            gte: new Date('2025-12-31T17:00:00Z'),
            lt: new Date('2026-12-01T17:00:00Z'),
          },
          OR: [
            { programId: { in: ['p1'] } },
            { subjectGroupId: { in: ['g1'] } },
            { course: { ownerGroupId: { in: ['g1'] } } },
            { course: { ownerFacultyId: { in: ['DUT-106'] } } },
            {
              course: {
                curriculumItems: {
                  some: {
                    version: {
                      sourceRequestId: null,
                      programId: { in: ['p1'] },
                    },
                  },
                },
              },
            },
            { program: { facultyId: { in: ['DUT-106'] } } },
            { subjectGroup: { facultyId: { in: ['DUT-106'] } } },
          ],
          AND: [
            {
              OR: [
                { program: { facultyId: { in: ['DUT-106'] } } },
                { course: { ownerFacultyId: { in: ['DUT-106'] } } },
                { subjectGroup: { facultyId: { in: ['DUT-106'] } } },
              ],
            },
            requested,
          ],
        },
      }),
    );
  });

  it.each(programFilters)(
    'scopes %s even when the statistics grant covers ALL',
    async (role, program) => {
      const findMany = vi.fn().mockResolvedValue([]);
      const service = new ChangeRequestStatisticsService({
        changeRequest: { findMany },
      } as unknown as PrismaService);
      await expect(service.read(access(role), query)).resolves.toMatchObject({
        total: 0,
        scoped: true,
      });
      const where = findMany.mock.calls[0][0]
        .where as Prisma.ChangeRequestWhereInput;
      expect(where.AND).toEqual([
        expect.objectContaining({ OR: expect.arrayContaining([{ program }]) }),
        requested,
      ]);
      expect(where.OR).toBeUndefined();
    },
  );

  it.each(['R1', null])(
    'preserves unrestricted statistics for %s',
    async (role) => {
      const findMany = vi.fn().mockResolvedValue([]);
      const service = new ChangeRequestStatisticsService({
        changeRequest: { findMany },
      } as unknown as PrismaService);
      await expect(service.read(access(role), query)).resolves.toMatchObject({
        total: 0,
        scoped: false,
      });
      expect(findMany.mock.calls[0][0].where.AND).toEqual([requested]);
    },
  );
});

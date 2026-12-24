import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ProgramStatus,
  ScopeSource,
  SubjectGroupMemberRole,
  SubjectGroupStatus,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessContext, EMPTY_SCOPE_IDS } from './access-context.js';
import { PERMISSIONS } from './permission-codes.js';
import { courseTarget } from '../courses/course-target.js';
import { ScopeSourceReader } from './scope-source.reader.js';

const TODAY = new Date('2026-10-19T00:00:00.000Z');

describe('ScopeSourceReader', () => {
  let findMany: ReturnType<typeof vi.fn>;
  let reader: ScopeSourceReader;

  beforeEach(() => {
    findMany = vi
      .fn()
      .mockResolvedValue([
        { subjectGroupId: 'group-1' },
        { subjectGroupId: 'group-2' },
      ]);
    reader = new ScopeSourceReader({
      subjectGroupMember: { findMany },
    } as unknown as PrismaService);
  });

  it('limits coordinator scope to active coordinator rows in active groups', async () => {
    expect(
      await reader.activeTargets(
        ScopeSource.SUBJECT_GROUP_COORDINATOR,
        'lecturer',
        TODAY,
      ),
    ).toEqual({ subjectGroupIds: ['group-1', 'group-2'] });
    expect(findMany).toHaveBeenCalledWith({
      where: {
        lecturerId: 'lecturer',
        memberRole: SubjectGroupMemberRole.COORDINATOR,
        revokedAt: null,
        validFrom: { lte: TODAY },
        OR: [{ validTo: null }, { validTo: { gte: TODAY } }],
        subjectGroup: { status: SubjectGroupStatus.ACTIVE },
      },
      select: { subjectGroupId: true },
      distinct: ['subjectGroupId'],
    });
  });

  it('binds the R3 permission check to a specific course or own draft without adding group scope', async () => {
    const course = { ownerGroupId: 'g', ownerFacultyId: 'f' };
    const findItem = vi
      .fn()
      .mockResolvedValueOnce({ version: { programId: 'p' }, course })
      .mockResolvedValue(null);
    const source = new ScopeSourceReader({
      curriculumItem: { findFirst: findItem },
    } as unknown as PrismaService);
    const access = new AccessContext(
      'director',
      [
        {
          roleCode: 'R3',
          roleId: 'r3',
          scopeSource: 'PROGRAM_DIRECTOR',
          scopeType: 'ASSIGNMENT',
          scopeUnit: null,
          assignmentId: null,
          roleName: 'R3',
          scope: { ...EMPTY_SCOPE_IDS, all: false, programIds: new Set(['p']) },
          permissions: new Map([
            [
              PERMISSIONS.SYLLABUS_EDIT,
              { scope: 'SCOPED', mode: 'VIA_REQUEST' },
            ],
          ]),
        },
      ],
      'R3',
    );
    const bound = await source.forCourseProposal(access, { courseId: 'c1' });
    expect(findItem.mock.calls[0][0].where).toEqual({
      courseId: 'c1',
      version: { programId: { in: ['p'] }, sourceRequestId: null },
    });
    expect(bound.modeFor(PERMISSIONS.SYLLABUS_EDIT, courseTarget(course))).toBe(
      'VIA_REQUEST',
    );
    expect(
      bound.modeFor(PERMISSIONS.SYLLABUS_EDIT, { subjectGroupIds: ['g'] }),
    ).toBeNull();
    expect(
      access.modeFor(PERMISSIONS.SYLLABUS_EDIT, courseTarget(course)),
    ).toBeNull();
    expect(await source.forCourseProposal(access, { courseId: 'c2' })).toBe(
      access,
    );
    expect(await source.forCourseProposal(access, { requestId: 'cr' })).toBe(
      access,
    );
    expect(
      findItem.mock.calls[2][0].where.course.changeRequests.some,
    ).toMatchObject({ id: 'cr', createdById: 'director', status: 'DRAFT' });
  });

  it('counts either role for member scope', async () => {
    expect(
      await reader.activeTargets(
        ScopeSource.SUBJECT_GROUP_MEMBER,
        'lecturer',
        TODAY,
      ),
    ).toEqual({ subjectGroupIds: ['group-1', 'group-2'] });
    const where = findMany.mock.calls[0][0].where;
    expect(where).not.toHaveProperty('memberRole');
    expect(where).toMatchObject({
      lecturerId: 'lecturer',
      revokedAt: null,
      subjectGroup: { status: SubjectGroupStatus.ACTIVE },
    });
  });

  it('limits director scope to active, unrevoked rows in active programs', async () => {
    const directorFindMany = vi
      .fn()
      .mockResolvedValue([{ programId: 'p1' }, { programId: 'p2' }]);
    const directorReader = new ScopeSourceReader({
      programDirectorAssignment: { findMany: directorFindMany },
    } as unknown as PrismaService);
    expect(
      await directorReader.activeTargets(
        ScopeSource.PROGRAM_DIRECTOR,
        'director',
        TODAY,
      ),
    ).toEqual({ programIds: ['p1', 'p2'] });
    expect(directorFindMany).toHaveBeenCalledWith({
      where: {
        directorId: 'director',
        revokedAt: null,
        validFrom: { lte: TODAY },
        OR: [{ validTo: null }, { validTo: { gte: TODAY } }],
        program: { status: ProgramStatus.ACTIVE },
      },
      select: { programId: true },
      distinct: ['programId'],
    });
    expect(findMany).not.toHaveBeenCalled();
  });
});

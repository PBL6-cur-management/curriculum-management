import { describe, expect, it, vi } from 'vitest';
import { CourseStatus, UserStatus } from '../../generated/prisma/client.js';
import { AccessContext } from '../../shared/authz/access-context.js';
import {
  COURSE_LECTURER_ERRORS,
  CourseLecturersService,
} from './course-lecturers.service.js';

function makeAccess(
  userId: string,
  roles: string[],
  perms: string[] = [],
): AccessContext {
  return {
    userId,
    activeRoleCode: roles[0] ?? null,
    hasRole: (code: string) => roles.includes(code),
    has: (perm: string) => perms.includes(perm),
  } as unknown as AccessContext;
}

function createPrismaMock() {
  const prisma = {
    course: { findUnique: vi.fn() },
    user: { findUnique: vi.fn(), findMany: vi.fn().mockResolvedValue([]) },
    subjectGroupMember: { findFirst: vi.fn() },
    courseLecturer: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      updateMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      deleteMany: vi.fn(),
    },
    $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb(prisma),
    ),
  };
  return prisma;
}

describe('CourseLecturersService', () => {
  it.each(['search', 'add', 'update', 'remove'] as const)(
    'rejects %s on cancelled courses even for R1',
    async (operation) => {
      const prisma = createPrismaMock();
      prisma.course.findUnique.mockResolvedValue({
        id: 'c1',
        status: CourseStatus.CANCELLED,
      });
      const service = new CourseLecturersService(prisma as never);
      const access = makeAccess('office', ['R1']);
      const pending =
        operation === 'search'
          ? service.searchCandidates('c1', undefined, access)
          : operation === 'add'
            ? service.add('c1', { lecturerId: 'u2' }, access)
            : operation === 'update'
              ? service.update('c1', 'u2', { isPrimary: true }, access)
              : service.remove('c1', 'u2', access);
      await expect(pending).rejects.toMatchObject({ code: 'COURSE_CANCELLED' });
      expect(prisma.user.findMany).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.courseLecturer.deleteMany).not.toHaveBeenCalled();
    },
  );

  it('hides out-of-scope lecturer lists before reading assignments', async () => {
    const prisma = createPrismaMock();
    prisma.course.findUnique.mockResolvedValue(null);
    const service = new CourseLecturersService(prisma as never);
    await expect(
      service.list('c1', new AccessContext('u5', [], 'R5')),
    ).rejects.toMatchObject({ code: 'COURSE_NOT_FOUND' });
    expect(prisma.course.findUnique).toHaveBeenCalledWith({
      where: { id: 'c1', AND: [{ lecturers: { some: { lecturerId: 'u5' } } }] },
      select: { id: true, status: true },
    });
    expect(prisma.courseLecturer.findMany).not.toHaveBeenCalled();
  });

  it('allows faculty deans to read lecturers of cross-faculty program courses', async () => {
    const prisma = createPrismaMock();
    prisma.user.findUnique.mockResolvedValue({
      orgUnit: { id: 'DUT-106', unitType: 'FACULTY' },
    });
    prisma.course.findUnique.mockResolvedValue({ id: '0130011' });
    prisma.courseLecturer.findMany.mockResolvedValue([]);
    const service = new CourseLecturersService(prisma as never);
    await expect(
      service.list('0130011', new AccessContext('dean', [], 'R2')),
    ).resolves.toEqual([]);
    expect(prisma.course.findUnique).toHaveBeenCalledWith({
      where: {
        id: '0130011',
        AND: [
          {
            OR: [
              { ownerFacultyId: { in: ['DUT-106'] } },
              {
                curriculumItems: {
                  some: {
                    version: {
                      sourceRequestId: null,
                      status: { in: ['ACTIVE', 'PENDING', 'DRAFT'] },
                      program: {
                        status: 'ACTIVE',
                        facultyId: { in: ['DUT-106'] },
                      },
                    },
                  },
                },
              },
            ],
          },
        ],
      },
      select: { id: true, status: true },
    });
  });

  it.each([undefined, new AccessContext('legacy', [])])(
    'keeps optional legacy list access working (%s)',
    async (access) => {
      const prisma = createPrismaMock();
      prisma.course.findUnique.mockResolvedValue({ id: 'c1' });
      prisma.courseLecturer.findMany.mockResolvedValue([]);
      await expect(
        new CourseLecturersService(prisma as never).list('c1', access),
      ).resolves.toEqual([]);
      expect(prisma.course.findUnique).toHaveBeenCalledWith({
        where: { id: 'c1' },
        select: { id: true, status: true },
      });
    },
  );
  it('hides cancelled course assignments from viewers without course.edit', async () => {
    const prisma = createPrismaMock();
    prisma.course.findUnique.mockResolvedValue({
      id: 'c1',
      status: CourseStatus.CANCELLED,
    });
    const service = new CourseLecturersService(prisma as never);
    await expect(
      service.list('c1', makeAccess('reader', ['R6'])),
    ).rejects.toMatchObject({ code: 'COURSE_NOT_FOUND' });
    expect(prisma.courseLecturer.findMany).not.toHaveBeenCalled();
  });

  describe('searchCandidates', () => {
    it('keeps teaching names and staff codes without disclosing or matching demo contacts', async () => {
      const prisma = createPrismaMock();
      const lecturer = {
        id: 't1',
        userCode: 'GV1',
        fullName: 'Giảng viên',
        email: 'private@example.test',
        username: 'private',
        orgUnit: null,
      };
      prisma.course.findUnique.mockResolvedValue({
        id: 'c1',
        status: CourseStatus.ACTIVE,
      });
      prisma.user.findMany.mockResolvedValue([lecturer]);
      prisma.courseLecturer.findMany.mockResolvedValue([
        {
          id: 'a1',
          lecturerId: 't1',
          courseId: 'c1',
          isPrimary: true,
          lecturer,
        },
      ]);
      const service = new CourseLecturersService(prisma as never);
      const access = Object.assign(makeAccess('demo', ['R1']), {
        isPublicDemo: true,
      });
      const masked = {
        userCode: 'GV1',
        fullName: lecturer.fullName,
        email: null,
        username: 'GV1',
      };
      await expect(
        service.searchCandidates('c1', 'GV', access),
      ).resolves.toMatchObject([masked]);
      expect(prisma.user.findMany.mock.calls[0][0].where.OR).toEqual([
        { fullName: { contains: 'GV', mode: 'insensitive' } },
        { userCode: { contains: 'GV', mode: 'insensitive' } },
      ]);
      await expect(service.list('c1', access)).resolves.toMatchObject([
        { ...masked, isPrimary: true },
      ]);
      await expect(
        service.list('c1', makeAccess('staff', ['R1'])),
      ).resolves.toMatchObject([
        { email: lecturer.email, username: lecturer.username },
      ]);
    });
    it.each(['R1', 'R4'])(
      'allows %s to search active non-students using only public fields',
      async (role) => {
        const prisma = createPrismaMock();
        prisma.course.findUnique.mockResolvedValue({
          id: 'c1',
          ownerGroupId: 'g1',
        });
        prisma.subjectGroupMember.findFirst.mockResolvedValue({
          id: 'membership',
        });
        const candidates = [
          {
            id: 'u2',
            userCode: 'GV02',
            fullName: 'Nguyễn Văn A',
            username: 'nguyenvana',
            email: null,
            orgUnit: null,
          },
        ];
        prisma.user.findMany.mockResolvedValue(candidates);
        const service = new CourseLecturersService(prisma as never);

        await expect(
          service.searchCandidates(
            'c1',
            '  Nguyen  ',
            makeAccess('manager', [role]),
          ),
        ).resolves.toEqual(candidates);
        expect(prisma.user.findMany).toHaveBeenCalledWith({
          where: {
            status: UserStatus.ACTIVE,
            roleAssignments: {
              none: { revokedAt: null, role: { roleCode: 'R6' } },
            },
            courseTeachingAssignments: { none: { courseId: 'c1' } },
            OR: ['fullName', 'userCode', 'username', 'email'].map((field) => ({
              [field]: { contains: 'Nguyen', mode: 'insensitive' },
            })),
          },
          select: {
            id: true,
            userCode: true,
            fullName: true,
            username: true,
            email: true,
            orgUnit: { select: { id: true, unitCode: true, unitName: true } },
          },
          orderBy: { fullName: 'asc' },
          take: 30,
        });
        if (role === 'R4') {
          expect(prisma.subjectGroupMember.findFirst).toHaveBeenCalledWith(
            expect.objectContaining({
              where: expect.objectContaining({
                subjectGroupId: 'g1',
                lecturerId: 'manager',
                memberRole: 'COORDINATOR',
              }),
            }),
          );
        }
      },
    );

    it.each([undefined, '', '   '])(
      'omits search conditions for a blank query (%s)',
      async (q) => {
        const prisma = createPrismaMock();
        prisma.course.findUnique.mockResolvedValue({
          id: 'c1',
          ownerGroupId: null,
        });
        const service = new CourseLecturersService(prisma as never);
        await service.searchCandidates('c1', q, makeAccess('office', ['R1']));
        expect(prisma.user.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: {
              status: UserStatus.ACTIVE,
              roleAssignments: {
                none: { revokedAt: null, role: { roleCode: 'R6' } },
              },
              courseTeachingAssignments: { none: { courseId: 'c1' } },
            },
          }),
        );
      },
    );

    it('rejects a missing course before querying candidates', async () => {
      const prisma = createPrismaMock();
      prisma.course.findUnique.mockResolvedValue(null);
      const service = new CourseLecturersService(prisma as never);
      await expect(
        service.searchCandidates(
          'missing',
          undefined,
          makeAccess('office', ['R1']),
        ),
      ).rejects.toMatchObject({ code: 'COURSE_NOT_FOUND' });
      expect(prisma.user.findMany).not.toHaveBeenCalled();
    });

    it.each([
      ['R5', 'g1'],
      ['R4', 'g1'],
      ['R4', null],
    ])(
      'rejects an unauthorized %s for owner group %s',
      async (role, ownerGroupId) => {
        const prisma = createPrismaMock();
        prisma.course.findUnique.mockResolvedValue({ id: 'c1', ownerGroupId });
        prisma.subjectGroupMember.findFirst.mockResolvedValue(null);
        const service = new CourseLecturersService(prisma as never);
        await expect(
          service.searchCandidates(
            'c1',
            undefined,
            makeAccess('outsider', [role!]),
          ),
        ).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
        expect(prisma.user.findMany).not.toHaveBeenCalled();
      },
    );
  });

  it('demotes existing primary lecturer when adding a new primary lecturer', async () => {
    const prisma = createPrismaMock();
    prisma.course.findUnique.mockResolvedValue({
      id: 'c1',
      ownerGroupId: 'g1',
    });
    prisma.user.findUnique.mockResolvedValue({
      id: 'u2',
      status: UserStatus.ACTIVE,
      roleAssignments: [],
    });
    prisma.courseLecturer.findUnique.mockResolvedValue(null);
    prisma.courseLecturer.findMany.mockResolvedValue([
      {
        id: 'cl1',
        courseId: 'c1',
        lecturerId: 'u2',
        isPrimary: true,
        assignedAt: new Date('2026-12-09T00:00:00Z'),
        lecturer: {
          id: 'u2',
          userCode: '10201',
          fullName: 'TS. Nguyễn Văn A',
          email: 'a@dut.udn.vn',
          orgUnit: { id: 'ou1', unitCode: 'KHOA_CNTT', unitName: 'Khoa CNTT' },
        },
      },
    ]);

    const service = new CourseLecturersService(prisma as never);
    const result = await service.add(
      'c1',
      { lecturerId: 'u2', isPrimary: true },
      makeAccess('r1-user', ['R1']),
    );

    expect(prisma.courseLecturer.updateMany).toHaveBeenCalledWith({
      where: { courseId: 'c1', isPrimary: true },
      data: { isPrimary: false },
    });
    expect(prisma.courseLecturer.create).toHaveBeenCalledWith({
      data: {
        courseId: 'c1',
        lecturerId: 'u2',
        isPrimary: true,
        assignedById: 'r1-user',
      },
    });
    expect(result).toHaveLength(1);
    expect(result[0]?.isPrimary).toBe(true);
  });

  it('rejects an active student account before replacing the current primary', async () => {
    const prisma = createPrismaMock();
    prisma.course.findUnique.mockResolvedValue({ id: 'c1' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'u2',
      status: UserStatus.ACTIVE,
      roleAssignments: [{ id: 'ra-r6' }],
    });
    const service = new CourseLecturersService(prisma as never);
    await expect(
      service.add(
        'c1',
        { lecturerId: 'u2', isPrimary: true },
        makeAccess('office', ['R1']),
      ),
    ).rejects.toMatchObject({ code: 'LECTURER_NOT_FOUND' });
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'u2' },
      select: {
        id: true,
        status: true,
        roleAssignments: {
          where: { revokedAt: null, role: { roleCode: 'R6' } },
          select: { id: true },
          take: 1,
        },
      },
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    'sets an existing assignment primary=%s for the coordinator',
    async (isPrimary) => {
      const prisma = createPrismaMock();
      prisma.course.findUnique.mockResolvedValue({
        id: 'c1',
        ownerGroupId: 'g1',
      });
      prisma.subjectGroupMember.findFirst.mockResolvedValue({ id: 'm1' });
      prisma.courseLecturer.findUnique.mockResolvedValue({ id: 'cl2' });
      prisma.courseLecturer.findMany.mockResolvedValue([]);
      const service = new CourseLecturersService(prisma as never);
      await service.update(
        'c1',
        'u2',
        { isPrimary },
        makeAccess('coord', ['R4']),
      );
      expect(prisma.courseLecturer.findUnique).toHaveBeenCalledWith({
        where: { courseId_lecturerId: { courseId: 'c1', lecturerId: 'u2' } },
        select: { id: true },
      });
      if (isPrimary) {
        expect(prisma.courseLecturer.updateMany).toHaveBeenCalledWith({
          where: { courseId: 'c1', isPrimary: true },
          data: { isPrimary: false },
        });
        expect(prisma.courseLecturer.updateMany).toHaveBeenCalledBefore(
          prisma.courseLecturer.update,
        );
      } else {
        expect(prisma.courseLecturer.updateMany).not.toHaveBeenCalled();
      }
      expect(prisma.courseLecturer.update).toHaveBeenCalledWith({
        where: { id: 'cl2' },
        data: { isPrimary },
      });
    },
  );

  it('removes only the specified assignment and reports a missing one', async () => {
    const prisma = createPrismaMock();
    prisma.course.findUnique.mockResolvedValue({
      id: 'c1',
      ownerGroupId: 'g1',
    });
    prisma.courseLecturer.deleteMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });
    prisma.courseLecturer.findMany.mockResolvedValue([]);
    const service = new CourseLecturersService(prisma as never);
    const office = makeAccess('office', ['R1']);
    await expect(service.remove('c1', 'u2', office)).resolves.toEqual([]);
    expect(prisma.courseLecturer.deleteMany).toHaveBeenCalledWith({
      where: { courseId: 'c1', lecturerId: 'u2' },
    });
    await expect(service.remove('c1', 'u2', office)).rejects.toMatchObject({
      code: 'COURSE_LECTURER_NOT_FOUND',
    });
    expect(prisma.courseLecturer.findMany).toHaveBeenCalledOnce();
  });

  it('rejects R5 lecturer from assigning course lecturers', async () => {
    const prisma = createPrismaMock();
    prisma.course.findUnique.mockResolvedValue({
      id: 'c1',
      ownerGroupId: 'g1',
    });
    const service = new CourseLecturersService(prisma as never);
    await expect(
      service.add(
        'c1',
        { lecturerId: 'u2', isPrimary: false },
        makeAccess('r5-user', ['R5']),
      ),
    ).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
  });

  it('rejects duplicate lecturer assignment with ALREADY_ASSIGNED', async () => {
    const prisma = createPrismaMock();
    prisma.course.findUnique.mockResolvedValue({
      id: 'c1',
      ownerGroupId: 'g1',
    });
    prisma.user.findUnique.mockResolvedValue({
      id: 'u2',
      status: UserStatus.ACTIVE,
      roleAssignments: [],
    });
    prisma.courseLecturer.findUnique.mockResolvedValue({ id: 'cl-existing' });
    const service = new CourseLecturersService(prisma as never);
    await expect(
      service.add(
        'c1',
        { lecturerId: 'u2', isPrimary: false },
        makeAccess('r1-user', ['R1']),
      ),
    ).rejects.toMatchObject({
      code: COURSE_LECTURER_ERRORS.ALREADY_ASSIGNED.code,
    });
  });
});

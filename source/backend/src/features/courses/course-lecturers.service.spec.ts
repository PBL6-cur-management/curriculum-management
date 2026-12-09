import { describe, expect, it, vi } from 'vitest';
import { UserStatus } from '../../generated/prisma/client.js';
import type { AccessContext } from '../../shared/authz/access-context.js';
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
  describe('searchCandidates', () => {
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
            student: null,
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
            where: { status: UserStatus.ACTIVE, student: null },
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

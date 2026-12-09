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
    user: { findUnique: vi.fn() },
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

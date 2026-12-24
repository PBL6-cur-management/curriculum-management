import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AccessContext } from '../../shared/authz/access-context.js';
import { PERMISSIONS } from '../../shared/authz/permission-codes.js';
import { UserStatus } from '../../generated/prisma/client.js';
import { PasswordService } from '../../shared/password/password.service.js';
import { PrismaService } from '../../shared/prisma/prisma.service.js';
import { CreateUserDto } from './create-user.dto.js';
import { ListUsersQueryDto } from './list-users-query.dto.js';
import { UsersService } from './users.service.js';

function userRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'user-1',
    username: 'person',
    userCode: 'PERSON',
    fullName: 'Test Person',
    email: null,
    status: UserStatus.ACTIVE,
    mustChangePassword: false,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-02T00:00:00.000Z'),
    orgUnit: null,
    roleAssignments: [],
    ...overrides,
  };
}

describe('UsersService', () => {
  let prisma: Record<string, Record<string, ReturnType<typeof vi.fn>>>;
  let hash: ReturnType<typeof vi.fn>;
  let service: UsersService;

  beforeEach(() => {
    prisma = {
      session: { deleteMany: vi.fn() },
      user: {
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
        findUnique: vi.fn().mockResolvedValue(userRow()),
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi
          .fn()
          .mockImplementation(({ data }) =>
            Promise.resolve(userRow({ ...data, id: 'created-user' })),
          ),
        update: vi
          .fn()
          .mockImplementation(({ data }) =>
            Promise.resolve(userRow({ ...data })),
          ),
      },
      orgUnit: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ id: 'unit-1', unitCode: 'KHOA_CNTT' }),
      },
    };
    const prismaService = {
      ...prisma,
      $transaction: vi.fn(async (queries: Promise<unknown>[]) =>
        Promise.all(queries),
      ),
    } as unknown as PrismaService;
    hash = vi.fn().mockResolvedValue('hashed-password');
    service = new UsersService(prismaService, {
      hash,
    } as unknown as PasswordService);
  });

  it('reports duplicate username with a field error', async () => {
    prisma.user.findFirst.mockResolvedValue({ username: 'person' });
    await expect(
      service.create(
        {
          username: 'person',
          userCode: 'P1',
          fullName: 'Person',
        } as CreateUserDto,
        'actor',
      ),
    ).rejects.toMatchObject({
      code: 'USERNAME_TAKEN',
      details: [{ field: 'username' }],
    });
  });

  it('reports duplicate user code with a field error', async () => {
    prisma.user.findFirst.mockResolvedValue({
      username: 'other',
      userCode: 'P1',
    });
    await expect(
      service.create(
        {
          username: 'person',
          userCode: 'P1',
          fullName: 'Person',
        } as CreateUserDto,
        'actor',
      ),
    ).rejects.toMatchObject({
      code: 'USER_CODE_TAKEN',
      details: [{ field: 'userCode' }],
    });
  });

  it('rejects an unknown organization unit', async () => {
    prisma.orgUnit.findUnique.mockResolvedValue(null);
    await expect(
      service.create(
        {
          username: 'person',
          userCode: 'P1',
          fullName: 'Person',
          orgUnitId: 'bad',
        } as CreateUserDto,
        'actor',
      ),
    ).rejects.toMatchObject({ code: 'ORG_UNIT_NOT_FOUND' });
  });

  it('returns a temporary password but persists only its hash', async () => {
    const result = await service.create(
      {
        username: 'person',
        userCode: 'P1',
        fullName: 'Person',
      } as CreateUserDto,
      'actor',
    );

    expect(result.temporaryPassword).toHaveLength(12);
    expect(hash).toHaveBeenCalledWith(result.temporaryPassword);
    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          passwordHash: 'hashed-password',
          mustChangePassword: false,
        }),
      }),
    );
    expect(JSON.stringify(prisma.user.create.mock.calls[0])).not.toContain(
      result.temporaryPassword,
    );
  });

  it('auto-generates DUT faculty-prefixed username and userCode when omitted on create', async () => {
    prisma.user.count.mockResolvedValue(42);
    const cntt = await service.create(
      {
        fullName: 'Nguyễn Thành Thân',
        orgUnitId: 'unit-1',
      } as CreateUserDto,
      'actor',
    );
    expect(cntt.user.username).toBe('102ntt');
    expect(cntt.user.userCode).toBe('ND0043');

    prisma.orgUnit.findUnique.mockResolvedValueOnce({
      id: 'unit-106',
      unitCode: 'DUT-106',
    });
    const dt = await service.create(
      {
        fullName: 'Đinh Bá Khương',
        orgUnitId: 'unit-106',
      } as CreateUserDto,
      'actor',
    );
    expect(dt.user.username).toBe('106dbk');
  });

  it('refuses self-disable and keeps disable idempotent', async () => {
    await expect(service.disable('user-1', 'user-1')).rejects.toMatchObject({
      code: 'CANNOT_DISABLE_SELF',
    });
    prisma.user.findUnique.mockResolvedValue(
      userRow({ status: UserStatus.DISABLED }),
    );
    await expect(service.disable('user-1', 'admin')).resolves.toMatchObject({
      status: UserStatus.DISABLED,
    });
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  const admin = new AccessContext(
    'admin',
    [
      {
        assignmentId: 'a',
        roleId: 'r',
        roleCode: 'R1',
        roleName: 'Office',
        scopeType: 'SYSTEM',
        scopeSource: 'NONE',
        scopeUnit: null,
        scope: { all: true },
        permissions: new Map([
          [PERMISSIONS.USER_MANAGE, { mode: 'DIRECT', scope: 'SCOPED' }],
        ]),
      },
    ],
    'R1',
  );

  it('rejects scoped resets and protects R1 even against a custom global role', async () => {
    const scoped = new AccessContext(
      'other',
      [
        {
          ...admin.assignments[0],
          roleCode: 'custom',
          scopeType: 'UNIT',
          scope: {
            all: false,
            orgUnitIds: new Set(['unit']),
            programIds: new Set(),
            subjectGroupIds: new Set(),
            studentIds: new Set(),
          },
        },
      ],
      'custom',
    );
    await expect(service.resetPassword('user-1', scoped)).rejects.toMatchObject(
      { code: 'PERMISSION_DENIED' },
    );
    prisma.user.findUnique.mockResolvedValue(
      userRow({ roleAssignments: [{ role: { roleCode: 'R1' } }] }),
    );
    await expect(
      service.resetPassword(
        'user-1',
        new AccessContext('other', admin.assignments, 'custom'),
      ),
    ).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('forces password change and revokes existing sessions on reset', async () => {
    const result = await service.resetPassword('user-1', admin);
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({
      where: { sess: { path: ['userId'], equals: 'user-1' } },
    });

    expect(result.temporaryPassword).toHaveLength(12);
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          passwordHash: 'hashed-password',
          mustChangePassword: true,
        }),
      }),
    );
  });

  it('adds text search OR conditions only when q is provided', async () => {
    await service.list(
      Object.assign(new ListUsersQueryDto(), { page: 1, pageSize: 20 }),
    );
    expect(prisma.user.findMany.mock.calls[0][0].where.OR).toBeUndefined();

    await service.list(
      Object.assign(new ListUsersQueryDto(), {
        page: 1,
        pageSize: 20,
        q: 'query',
      }),
    );
    expect(prisma.user.findMany.mock.calls[1][0].where.OR).toHaveLength(3);
  });

  it('includes course-only lecturers in both R5 filtering and account badges', async () => {
    prisma.user.findMany.mockResolvedValue([
      userRow({ courseTeachingAssignments: [{ id: 'teaching' }] }),
    ]);
    const result = await service.list(
      Object.assign(new ListUsersQueryDto(), {
        page: 1,
        pageSize: 20,
        roleCode: 'R5',
      }),
    );
    expect(result.items[0].activeRoleCodes).toEqual(['R5']);
    const { where, select } = prisma.user.findMany.mock.calls[0][0];
    const teaching = { course: { ownerGroupId: { not: null } } };
    expect(select.courseTeachingAssignments.where).toEqual(teaching);
    expect(where.AND[0].OR).toContainEqual({
      courseTeachingAssignments: { some: teaching },
    });
  });

  it.each([
    ['R3', 'programDirectorships', 'program'],
    ['R4', 'subjectGroupMemberships', 'subjectGroup'],
    ['R5', 'subjectGroupMemberships', 'subjectGroup'],
  ])(
    'uses only active assignments for the %s badge and filter',
    async (roleCode, relation, parent) => {
      await service.list(
        Object.assign(new ListUsersQueryDto(), {
          page: 1,
          pageSize: 20,
          roleCode,
        }),
      );
      const { where, select } = prisma.user.findMany.mock.calls[0][0];
      const active = { revokedAt: null, [parent]: { status: 'ACTIVE' } };
      expect(select[relation].where).toMatchObject(active);
      expect(where.AND[0].OR).toContainEqual({
        [relation]: { some: expect.objectContaining(active) },
      });
    },
  );
});

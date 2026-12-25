import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  IntegrationClientStatus,
  ScopeSource,
  ScopeType,
} from '../../generated/prisma/client.js';
import { AccessContext } from '../../shared/authz/access-context.js';
import { PERMISSIONS } from '../../shared/authz/permission-codes.js';
import type { PrismaService } from '../../shared/prisma/prisma.service.js';
import { UpdateIntegrationClientDto } from './dto/integration-client.dto.js';
import { IntegrationClientsService } from './integration-clients.service.js';

function accessWith(
  mode: 'DIRECT' | 'VIA_REQUEST',
  scope: 'ALL' | 'SCOPED',
): AccessContext {
  return new AccessContext('u1', [
    {
      assignmentId: null,
      roleId: 'r1',
      roleCode: 'R_TEST',
      roleName: 'Test',
      scopeSource: ScopeSource.NONE,
      scopeType: ScopeType.SYSTEM,
      scopeUnit: null,
      scope: {
        all: scope === 'ALL',
        orgUnitIds: new Set(['unit-1']),
        subjectGroupIds: new Set(),
        programIds: new Set(),
        studentIds: new Set(),
      },
      permissions: new Map([
        [PERMISSIONS.INTEGRATION_CLIENT_MANAGE, { mode, scope }],
      ]),
    },
  ]);
}

describe('IntegrationClientsService RBAC & DTO validation (P0-04, P2-04)', () => {
  let prisma: {
    integrationClient: {
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    integrationCallLog: { groupBy: ReturnType<typeof vi.fn> };
    $transaction: ReturnType<typeof vi.fn>;
  };
  let service: IntegrationClientsService;

  beforeEach(() => {
    const row = {
      id: 'c1',
      clientName: 'dDUT',
      status: IntegrationClientStatus.ACTIVE,
      rateLimit: 60,
      createdAt: new Date('2026-10-01T00:00:00.000Z'),
      createdBy: { fullName: 'Admin' },
    };
    prisma = {
      integrationClient: {
        findMany: vi.fn().mockResolvedValue([row]),
        count: vi.fn().mockResolvedValue(1),
        findUnique: vi.fn().mockResolvedValue(row),
        create: vi.fn().mockResolvedValue(row),
        update: vi.fn().mockResolvedValue(row),
      },
      integrationCallLog: { groupBy: vi.fn().mockResolvedValue([]) },
      $transaction: vi.fn((arg: unknown) =>
        Array.isArray(arg) ? Promise.all(arg) : arg,
      ),
    };
    service = new IntegrationClientsService(prisma as unknown as PrismaService);
  });

  it.each([
    ['SCOPED', accessWith('DIRECT', 'SCOPED')],
    ['VIA_REQUEST', accessWith('VIA_REQUEST', 'ALL')],
  ] as const)(
    'rejects %s integrationClient.manage across all 5 endpoints',
    async (_label, access) => {
      for (const call of [
        () => service.list(access, { page: 1, pageSize: 20 }),
        () => service.create(access, { clientName: 'Partner' }),
        () => service.update(access, 'c1', { rateLimit: 30 }),
        () =>
          service.setStatus(access, 'c1', IntegrationClientStatus.LOCKED),
        () =>
          service.setStatus(access, 'c1', IntegrationClientStatus.ACTIVE),
      ]) {
        await expect(call()).rejects.toMatchObject({
          code: 'PERMISSION_DENIED',
        });
      }
      expect(prisma.integrationClient.create).not.toHaveBeenCalled();
      expect(prisma.integrationClient.update).not.toHaveBeenCalled();
    },
  );

  it('allows school-wide DIRECT integrationClient.manage', async () => {
    const directAll = accessWith('DIRECT', 'ALL');
    const page = await service.list(directAll, { page: 1, pageSize: 20 });
    expect(page.total).toBe(1);
    const issued = await service.create(directAll, { clientName: 'Partner' });
    expect(issued.apiKey).toMatch(/^ddut_/);
    await service.update(directAll, 'c1', { rateLimit: 120 });
    await service.setStatus(directAll, 'c1', IntegrationClientStatus.LOCKED);
    expect(prisma.integrationClient.update).toHaveBeenCalledTimes(2);
  });

  it('rejects explicit null clientName or rateLimit in UpdateIntegrationClientDto (P2-04)', async () => {
    const nullName = plainToInstance(UpdateIntegrationClientDto, {
      clientName: null,
    });
    expect((await validate(nullName)).length).toBeGreaterThan(0);

    const nullRate = plainToInstance(UpdateIntegrationClientDto, {
      rateLimit: null,
    });
    expect((await validate(nullRate)).length).toBeGreaterThan(0);

    const empty = plainToInstance(UpdateIntegrationClientDto, {});
    expect(await validate(empty)).toHaveLength(0);
  });
});

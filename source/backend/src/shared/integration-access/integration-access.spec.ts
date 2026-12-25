import { Readable } from 'node:stream';
import { StreamableFile, type ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { firstValueFrom, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { INTEGRATION_RESOURCES } from './integration.constants.js';
import { IntegrationInterceptor } from './integration.interceptor.js';
import {
  generateIntegrationKey,
  hashIntegrationKey,
} from './integration-key.js';

describe('integration access (F-21)', () => {
  it('issues random prefixed keys and stores only their SHA-256', () => {
    const first = generateIntegrationKey();
    const second = generateIntegrationKey();
    expect(first.key).toMatch(/^ddut_/);
    expect(first.key).not.toBe(second.key);
    expect(first.keyHash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashIntegrationKey(first.key)).toBe(first.keyHash);
  });

  it('exposes only the four curriculum integration resources', () => {
    expect([...INTEGRATION_RESOURCES]).toEqual([
      'PROGRAM_VERSION',
      'SYLLABUS',
      'COURSE_CATALOG',
      'COURSE_DETAIL',
    ]);
  });

  it('destroys StreamableFile stream if call log insert fails and locks client FOR SHARE (P0-05, P1-07)', async () => {
    const { key } = generateIntegrationKey();
    const queryRaw = vi
      .fn()
      .mockResolvedValueOnce([
        {
          status: 'ACTIVE',
          rateLimit: 60,
          windowStart: new Date('2026-10-01T00:00:00.000Z'),
          retryAfterSeconds: 30,
        },
      ])
      .mockResolvedValueOnce([{ used: 1 }]);
    const logCreate = vi
      .fn()
      .mockRejectedValueOnce(new Error('DB log down'))
      .mockResolvedValue({});
    const prisma = {
      integrationClient: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ id: 'client-1', status: 'ACTIVE' }),
      },
      integrationCallLog: { create: logCreate },
      $transaction: vi.fn((fn: (tx: unknown) => unknown) =>
        fn({ $queryRaw: queryRaw }),
      ),
    } as unknown as PrismaService;
    const reflector = {
      get: vi.fn().mockReturnValue('SYLLABUS'),
    } as unknown as Reflector;
    const interceptor = new IntegrationInterceptor(reflector, prisma);

    const request = {
      headers: { 'x-api-key': key },
      originalUrl: '/api/v1/hoc-phan/IT1010/de-cuong/tep/a.pdf',
    };
    const response = {
      statusCode: 200,
      setHeader: vi.fn(),
    };
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => response,
      }),
      getHandler: () => ({}),
    } as unknown as ExecutionContext;

    const stream = Readable.from(['bytes']);
    const destroySpy = vi.spyOn(stream, 'destroy');
    const obs = await interceptor.intercept(ctx, {
      handle: () => of(new StreamableFile(stream)),
    });

    await expect(firstValueFrom(obs)).rejects.toThrow('DB log down');
    expect(destroySpy).toHaveBeenCalledTimes(1);
    const lockSql = (queryRaw.mock.calls[0][0] as TemplateStringsArray).join(
      '',
    );
    expect(lockSql).toContain('FOR SHARE');
    expect(lockSql).toContain('now()');
  });

  it('rejects a client locked concurrently before quota upsert (P1-07)', async () => {
    const { key } = generateIntegrationKey();
    const queryRaw = vi.fn().mockResolvedValueOnce([
      {
        status: 'LOCKED',
        rateLimit: 60,
        windowStart: new Date('2026-10-01T00:00:00.000Z'),
        retryAfterSeconds: 30,
      },
    ]);
    const prisma = {
      integrationClient: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ id: 'client-1', status: 'ACTIVE' }),
      },
      integrationCallLog: { create: vi.fn().mockResolvedValue({}) },
      $transaction: vi.fn((fn: (tx: unknown) => unknown) =>
        fn({ $queryRaw: queryRaw }),
      ),
    } as unknown as PrismaService;
    const reflector = {
      get: vi.fn().mockReturnValue('PROGRAM_VERSION'),
    } as unknown as Reflector;
    const interceptor = new IntegrationInterceptor(reflector, prisma);

    const ctx = {
      switchToHttp: () => ({
        getRequest: () => ({
          headers: { 'x-api-key': key },
          originalUrl: '/api/v1/chuong-trinh',
        }),
        getResponse: () => ({ statusCode: 200, setHeader: vi.fn() }),
      }),
      getHandler: () => ({}),
    } as unknown as ExecutionContext;

    await expect(
      interceptor.intercept(ctx, { handle: () => of({}) }),
    ).rejects.toMatchObject({ code: 'API_KEY_INVALID' });
    expect(queryRaw).toHaveBeenCalledTimes(1);
  });
});

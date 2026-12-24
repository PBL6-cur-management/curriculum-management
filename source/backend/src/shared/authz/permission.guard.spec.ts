import { Controller, Post } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AccessContext } from './access-context.js';
import { ALLOW_DELEGATE_KEY } from './allow-delegate.decorator.js';
import { ANY_AUTHENTICATED_KEY } from './any-authenticated.decorator.js';
import { EXCLUDE_PUBLIC_DEMO_KEY } from './exclude-public-demo.decorator.js';
import { IS_PUBLIC_KEY } from '../auth/public.decorator.js';
import { PERMISSIONS } from './permission-codes.js';
import { PermissionGuard } from './permission.guard.js';
import { REQUIRED_PERMISSIONS_KEY } from './require-permission.decorator.js';
import { ScopeService } from './scope.service.js';

function executionContext(request: Record<string, unknown>) {
  const handler = () => undefined;
  class Controller {}
  const context = {
    getHandler: () => handler,
    getClass: () => Controller,
    switchToHttp: () => ({ getRequest: () => request }),
  };
  return { context, handler, Controller };
}

describe('PermissionGuard', () => {
  let loadAccess: ReturnType<typeof vi.fn>;
  let metadata: Record<string, unknown>;
  let guard: PermissionGuard;

  beforeEach(() => {
    metadata = {};
    loadAccess = vi.fn().mockResolvedValue(new AccessContext('user-1', []));
    const reflector = {
      getAllAndOverride: vi.fn((key: string) => metadata[key]),
    };
    guard = new PermissionGuard(
      reflector as unknown as Reflector,
      { loadAccess } as unknown as ScopeService,
    );
  });

  it('binds the course id only for a director creating a course request', async () => {
    @Controller('change-requests')
    class Requests {
      @Post()
      create(this: void) {}
    }
    const actor = new AccessContext(
      'director',
      [
        {
          roleCode: 'R3',
          permissions: new Map([
            [PERMISSIONS.CHANGE_REQUEST_CREATE, {}],
            [PERMISSIONS.CHANGE_REQUEST_VIEW, {}],
          ]),
        } as never,
      ],
      'R3',
    );
    const forCourseProposal = vi.fn().mockResolvedValue(actor);
    const reflector = new Reflector();
    vi.spyOn(reflector, 'getAllAndOverride').mockImplementation((key) =>
      key === REQUIRED_PERMISSIONS_KEY
        ? [PERMISSIONS.CHANGE_REQUEST_VIEW]
        : undefined,
    );
    const localGuard = new PermissionGuard(reflector, {
      loadAccess: vi.fn().mockResolvedValue(actor),
      forCourseProposal,
    } as unknown as ScopeService);
    const { context } = executionContext({
      user: { id: 'director' },
      body: { targetType: 'COURSE', targetId: 'c1' },
      method: 'POST',
    });
    await localGuard.canActivate({
      ...context,
      getClass: () => Requests,
      getHandler: () => Requests.prototype.create,
    } as never);
    expect(forCourseProposal).toHaveBeenCalledWith(actor, { courseId: 'c1' });
  });

  it('prevents demo approval of an existing organization request', async () => {
    metadata[ALLOW_DELEGATE_KEY] = true;
    metadata[REQUIRED_PERMISSIONS_KEY] = [PERMISSIONS.CHANGE_REQUEST_VIEW];
    loadAccess.mockResolvedValue(
      new AccessContext(
        'demo',
        [
          {
            roleCode: 'R1',
            permissions: new Map([[PERMISSIONS.CHANGE_REQUEST_VIEW, {}]]),
          } as never,
        ],
        'R1',
        [],
        true,
      ),
    );
    const findFirst = vi.fn().mockResolvedValue({ id: 'cr' });
    const demoGuard = new PermissionGuard(
      {
        getAllAndOverride: (key: string) => metadata[key],
      } as unknown as Reflector,
      { loadAccess } as unknown as ScopeService,
      { changeRequest: { findFirst } } as never,
    );
    const { context } = executionContext({
      user: { id: 'demo' },
      method: 'POST',
      params: { id: 'cr' },
    });
    await expect(demoGuard.canActivate(context as never)).rejects.toMatchObject(
      { code: 'PERMISSION_DENIED' },
    );
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: 'cr', requestType: 'ORGANIZATION' },
      select: { id: true },
    });
  });

  it('allows public routes without loading access', async () => {
    metadata[IS_PUBLIC_KEY] = true;
    const { context } = executionContext({});

    await expect(guard.canActivate(context as never)).resolves.toBe(true);
    expect(loadAccess).not.toHaveBeenCalled();
  });

  it('attaches access and allows a held required code', async () => {
    metadata[REQUIRED_PERMISSIONS_KEY] = [PERMISSIONS.USER_MANAGE];
    const access = new AccessContext('user-1', [
      {
        assignmentId: 'assignment',
        roleId: 'role',
        roleCode: 'R1',
        roleName: 'Admin',
        scopeSource: 'NONE',
        scopeType: 'SYSTEM',
        scopeUnit: null,
        scope: { all: true },
        permissions: new Map([
          [PERMISSIONS.USER_MANAGE, { mode: 'DIRECT', scope: 'ALL' }],
        ]),
      },
    ]);
    loadAccess.mockResolvedValue(access);
    const request: Record<string, unknown> = { user: { id: 'user-1' } };
    const { context } = executionContext(request);

    await expect(guard.canActivate(context as never)).resolves.toBe(true);
    expect(request.access).toBe(access);
  });

  it('rejects a read-only active role before resolving a delegated decision', async () => {
    metadata[ALLOW_DELEGATE_KEY] = true;
    metadata[REQUIRED_PERMISSIONS_KEY] = [PERMISSIONS.CHANGE_REQUEST_VIEW];
    loadAccess.mockResolvedValue(
      new AccessContext(
        'student',
        [
          {
            roleCode: 'R6',
            permissions: new Map([
              [
                PERMISSIONS.CHANGE_REQUEST_VIEW,
                { mode: 'DIRECT', scope: 'ALL' },
              ],
            ]),
          } as never,
        ],
        'R6',
      ),
    );
    const { context } = executionContext({
      user: { id: 'student' },
      method: 'POST',
    });
    await expect(guard.canActivate(context as never)).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
  });

  it('denies when required codes are not held', async () => {
    metadata[REQUIRED_PERMISSIONS_KEY] = [PERMISSIONS.USER_MANAGE];
    const { context } = executionContext({ user: { id: 'user-1' } });

    await expect(guard.canActivate(context as never)).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
  });

  it('allows any-of metadata when one permission is held', async () => {
    metadata[REQUIRED_PERMISSIONS_KEY] = [
      PERMISSIONS.USER_MANAGE,
      PERMISSIONS.PERMISSION_VIEW,
    ];
    loadAccess.mockResolvedValue(
      new AccessContext('user-1', [
        {
          assignmentId: 'assignment',
          roleId: 'role',
          roleCode: 'R1',
          roleName: 'Admin',
          scopeSource: 'NONE',
          scopeType: 'SYSTEM',
          scopeUnit: null,
          scope: { all: true },
          permissions: new Map([
            [PERMISSIONS.PERMISSION_VIEW, { mode: 'DIRECT', scope: 'ALL' }],
          ]),
        },
      ]),
    );
    const { context } = executionContext({ user: { id: 'user-1' } });

    await expect(guard.canActivate(context as never)).resolves.toBe(true);
  });

  it('allows explicitly any authenticated routes', async () => {
    metadata[ANY_AUTHENTICATED_KEY] = true;
    const { context } = executionContext({ user: { id: 'user-1' } });

    await expect(guard.canActivate(context as never)).resolves.toBe(true);
    expect(loadAccess).toHaveBeenCalledWith('user-1', null);
  });

  it('denies routes with neither marker', async () => {
    const { context } = executionContext({ user: { id: 'user-1' } });

    await expect(guard.canActivate(context as never)).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
  });

  it('refuses private operations even on otherwise authenticated demo routes', async () => {
    metadata[ANY_AUTHENTICATED_KEY] = true;
    metadata[EXCLUDE_PUBLIC_DEMO_KEY] = true;
    const { context } = executionContext({ user: { id: 'demo-user' } });
    loadAccess.mockResolvedValueOnce(
      new AccessContext('demo-user', [], 'R1', [], true),
    );
    await expect(guard.canActivate(context as never)).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    await expect(guard.canActivate(context as never)).resolves.toBe(true);
  });
});

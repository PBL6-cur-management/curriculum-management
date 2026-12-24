import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  Optional,
} from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants.js';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { IS_PUBLIC_KEY } from '../auth/public.decorator.js';
import { AppException } from '../exception/app.exception.js';
import { COMMON_ERRORS } from '../exception/error-codes.js';
import { usableGrants } from '../change-requests/delegation-authority.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { todayDate } from '../time/today.js';
import type { AccessContext } from './access-context.js';
import { canActAsDelegate } from './delegate-eligibility.js';
import { ALLOW_DELEGATE_KEY } from './allow-delegate.decorator.js';
import { ANY_AUTHENTICATED_KEY } from './any-authenticated.decorator.js';
import { EXCLUDE_PUBLIC_DEMO_KEY } from './exclude-public-demo.decorator.js';
import { PERMISSIONS, type PermissionCode } from './permission-codes.js';
import { REQUIRED_PERMISSIONS_KEY } from './require-permission.decorator.js';
import { ScopeService } from './scope.service.js';

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly scopes: ScopeService,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) {
      return true;
    }
    const request = context.switchToHttp().getRequest<Request>();
    const access = await this.scopes.loadAccess(
      request.user!.id,
      request.session?.activeRoleCode ?? null,
    );
    request.access = access;
    if (
      access.isPublicDemo &&
      this.reflector.getAllAndOverride<boolean>(
        EXCLUDE_PUBLIC_DEMO_KEY,
        targets,
      )
    ) {
      throw new AppException(COMMON_ERRORS.PERMISSION_DENIED);
    }
    const required = this.reflector.getAllAndOverride<PermissionCode[]>(
      REQUIRED_PERMISSIONS_KEY,
      targets,
    );
    if (required) {
      const delegateRoute = this.reflector.getAllAndOverride<boolean>(
        ALLOW_DELEGATE_KEY,
        targets,
      );
      // A normal view grant must not bypass the role check on approval endpoints.
      if (delegateRoute && !canActAsDelegate(access)) {
        throw new AppException(COMMON_ERRORS.PERMISSION_DENIED);
      }
      // Also cover organizational requests submitted before demo grants were restricted.
      if (delegateRoute && access.isPublicDemo && request.method === 'POST') {
        const id = request.params.id;
        if (
          !this.prisma ||
          typeof id !== 'string' ||
          (await this.prisma.changeRequest.findFirst({
            where: { id, requestType: 'ORGANIZATION' },
            select: { id: true },
          }))
        )
          throw new AppException(COMMON_ERRORS.PERMISSION_DENIED);
      }
      if (required.some((code) => access.has(code))) {
        if (
          access.activeRoleCode === 'R3' &&
          access.has(PERMISSIONS.CHANGE_REQUEST_CREATE)
        ) {
          request.access = await this.proposalAccess(context, request, access);
        }
        return true;
      }
      if (
        this.prisma &&
        delegateRoute &&
        (await usableGrants(this.prisma, access.userId, todayDate())).length > 0
      ) {
        return true;
      }
      throw new AppException(COMMON_ERRORS.PERMISSION_DENIED);
    }
    if (
      this.reflector.getAllAndOverride<boolean>(ANY_AUTHENTICATED_KEY, targets)
    ) {
      return true;
    }
    throw new AppException(COMMON_ERRORS.PERMISSION_DENIED);
  }

  // Only these single-target commands use the course proposal context.
  private async proposalAccess(
    context: ExecutionContext,
    request: Request,
    access: AccessContext,
  ): Promise<AccessContext> {
    if (
      this.reflector.get<string>(PATH_METADATA, context.getClass()) !==
      'change-requests'
    )
      return access;
    const route = this.reflector.get<string>(
      PATH_METADATA,
      context.getHandler(),
    );
    if (request.method === 'POST' && route === '/') {
      const body = request.body as
        { targetType?: unknown; targetId?: unknown } | undefined;
      if (
        body?.targetType === 'COURSE' &&
        typeof body.targetId === 'string' &&
        body.targetId
      ) {
        return this.scopes.forCourseProposal(access, {
          courseId: body.targetId,
        });
      }
    }
    if (
      [':id/rebase', ':id/submit', ':id/submit-preview'].includes(route) &&
      typeof request.params.id === 'string'
    ) {
      return this.scopes.forCourseProposal(access, {
        requestId: request.params.id,
      });
    }
    return access;
  }
}

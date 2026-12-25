import { randomUUID } from 'node:crypto';
import {
  createParamDecorator,
  Injectable,
  Logger,
  SetMetadata,
  StreamableFile,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { catchError, from, mergeMap, throwError, type Observable } from 'rxjs';
import { AppException } from '../exception/app.exception.js';
import { FILE_ERRORS } from '../files/file.errors.js';
import { toErrorBody } from '../filter/all-exceptions.filter.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  INTEGRATION,
  type IntegrationResource,
} from './integration.constants.js';
import { INTEGRATION_ERRORS } from './integration.errors.js';
import { hashIntegrationKey } from './integration-key.js';

const RESOURCE_KEY = 'integrationResource';
export const IntegrationResourceOf = (resource: IntegrationResource) =>
  SetMetadata(RESOURCE_KEY, resource);

interface IntegrationRequest extends Request {
  integrationClientId?: string;
}

export const IntegrationClientId = createParamDecorator(
  (_: unknown, context: ExecutionContext): string => {
    const id = context
      .switchToHttp()
      .getRequest<IntegrationRequest>().integrationClientId;
    if (!id) throw new AppException(INTEGRATION_ERRORS.KEY_INVALID);
    return id;
  },
);

// Authenticates the partner key, spends one unit of its per-minute quota, and records every call.
// A successful body is released only after its call record is committed (durability before disclosure).
@Injectable()
export class IntegrationInterceptor implements NestInterceptor {
  private readonly logger = new Logger(IntegrationInterceptor.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    const started = Date.now();
    const http = context.switchToHttp();
    const request = http.getRequest<IntegrationRequest>();
    const response = http.getResponse<Response>();
    const resource = this.reflector.get<IntegrationResource>(
      RESOURCE_KEY,
      context.getHandler(),
    );
    const requestId = randomUUID();
    response.setHeader('X-Request-Id', requestId);
    response.setHeader('Cache-Control', 'no-store');
    const call = {
      requestId,
      resource,
      started,
      clientId: null as string | null,
    };
    try {
      const client = await this.authenticate(request);
      // A locked key is still attributed to its client, so a refused call stays accountable.
      call.clientId = client?.id ?? null;
      if (!client || client.status !== 'ACTIVE')
        throw new AppException(INTEGRATION_ERRORS.KEY_INVALID);
      await this.admit(client.id, response);
      request.integrationClientId = client.id;
    } catch (error) {
      await this.recordFailure(call, error, request);
      throw error;
    }
    return next.handle().pipe(
      mergeMap(async (body: unknown) => {
        try {
          if (body instanceof StreamableFile) {
            const stream = body.getStream();
            if (stream.errored || stream.destroyed) {
              throw new AppException(FILE_ERRORS.FILE_READ_FAILED);
            }
          }
          await this.record(call, response.statusCode, null);
          return body;
        } catch (error) {
          if (body instanceof StreamableFile) {
            body.getStream().destroy();
          }
          throw error;
        }
      }),
      catchError((error: unknown) =>
        from(this.recordFailure(call, error, request)).pipe(
          mergeMap(() => throwError(() => error)),
        ),
      ),
    );
  }

  private async authenticate(request: Request) {
    const header = request.headers[INTEGRATION.HEADER];
    const key = Array.isArray(header) ? undefined : header;
    if (!key || !key.startsWith(INTEGRATION.KEY_PREFIX) || key.length > 200)
      return null;
    return this.prisma.integrationClient.findUnique({
      where: { keyHash: hashIntegrationKey(key) },
      select: { id: true, status: true },
    });
  }

  // Short transaction: re-check ACTIVE under FOR SHARE and upsert quota using PostgreSQL NOW().
  private async admit(clientId: string, response: Response): Promise<void> {
    const windowSeconds = INTEGRATION.WINDOW_SECONDS;
    const outcome = await this.prisma.$transaction(async (tx) => {
      const clients = await tx.$queryRaw<
        {
          status: string;
          rateLimit: number;
          windowStart: Date;
          retryAfterSeconds: number;
        }[]
      >`
        SELECT
          c."status"::text AS "status",
          c."rateLimit" AS "rateLimit",
          to_timestamp(
            floor(extract(epoch FROM now())::double precision / ${windowSeconds}) * ${windowSeconds}
          ) AS "windowStart",
          GREATEST(
            1,
            CEIL(
              ((floor(extract(epoch FROM now())::double precision / ${windowSeconds}) + 1) * ${windowSeconds})
              - extract(epoch FROM now())::double precision
            )
          )::int AS "retryAfterSeconds"
        FROM "IntegrationClient" c
        WHERE c."id" = ${clientId}
        FOR SHARE`;

      const lockedClient = clients[0];
      if (!lockedClient || lockedClient.status !== 'ACTIVE') {
        return { kind: 'INVALID' as const };
      }

      const admitted = await tx.$queryRaw<{ used: number }[]>`
        INSERT INTO "IntegrationRateWindow" ("clientId", "windowStart", "used")
        SELECT ${clientId}, ${lockedClient.windowStart}, 1
        WHERE ${lockedClient.rateLimit} >= 1
        ON CONFLICT ("clientId", "windowStart") DO UPDATE
          SET "used" = "IntegrationRateWindow"."used" + 1
          WHERE "IntegrationRateWindow"."used" < ${lockedClient.rateLimit}
        RETURNING "used"`;

      if (admitted.length > 0) {
        return { kind: 'ADMITTED' as const };
      }
      return {
        kind: 'RATE_LIMITED' as const,
        retryAfterSeconds: Math.max(
          1,
          Number(lockedClient.retryAfterSeconds) || 1,
        ),
      };
    });

    if (outcome.kind === 'INVALID') {
      throw new AppException(INTEGRATION_ERRORS.KEY_INVALID);
    }
    if (outcome.kind === 'RATE_LIMITED') {
      response.setHeader('Retry-After', String(outcome.retryAfterSeconds));
      throw new AppException(INTEGRATION_ERRORS.RATE_LIMITED);
    }
  }

  private record(
    call: {
      requestId: string;
      resource: IntegrationResource;
      started: number;
      clientId: string | null;
    },
    httpStatus: number,
    errorCode: string | null,
  ) {
    return this.prisma.integrationCallLog.create({
      data: {
        requestId: call.requestId,
        clientId: call.clientId,
        resource: call.resource,
        httpStatus,
        errorCode,
        durationMs: Math.max(0, Date.now() - call.started),
      },
    });
  }

  // A failed call is still recorded; if that record cannot be written, the original error is what the caller sees.
  private async recordFailure(
    call: Parameters<IntegrationInterceptor['record']>[0],
    error: unknown,
    request: Request,
  ): Promise<void> {
    const body = toErrorBody(error, request.originalUrl);
    try {
      await this.record(call, body.statusCode, body.code);
    } catch (logError) {
      this.logger.error(logError);
    }
  }
}

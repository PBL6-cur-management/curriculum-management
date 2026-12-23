import type { NestExpressApplication } from '@nestjs/platform-express';
import type { TestPostgres, TestRedis } from './containers.js';
import request from 'supertest';
import { ScopeType } from '../src/generated/prisma/client.js';
import { PERMISSIONS } from '../src/shared/authz/permission-codes.js';
import { PrismaService } from '../src/shared/prisma/prisma.service.js';
import { seedAccessControl } from '../prisma/seed-data/seed-access-control.js';
import {
  createAccount,
  loginAgent,
  type TestAccount,
} from './fixtures/accounts.js';
import { startPostgres, startRedis } from './containers.js';
import { setAppEnv } from './test-env.js';
import { createTestApp } from './test-app.js';
import { PERMISSION_TABLE } from './permission-table.js';
import { todayDate } from '../src/shared/time/today.js';

const CSRF = { 'X-Requested-With': 'XMLHttpRequest' };

// These operations are exercised below with a single grant on a custom role.
const CUSTOM_ROLE_ROUTES = {
  [PERMISSIONS.PERMISSION_MANAGE]: [
    ['post', '/api/roles'],
    ['patch', '/api/roles/:roleCode'],
    ['delete', '/api/roles/:roleCode'],
  ],
  [PERMISSIONS.ORG_UNIT_MANAGE]: [
    ['post', '/api/org-units/:unitId/members'],
    ['patch', '/api/org-units/:unitId/members/:userId'],
    ['delete', '/api/org-units/:unitId/members/:userId'],
    ['post', '/api/org-units/:unitId/leaders'],
    ['patch', '/api/org-units/:unitId/leaders/:assignmentId'],
    ['delete', '/api/org-units/:unitId/leaders/:assignmentId'],
    ['post', '/api/subject-groups/:groupId/coordinators/:lecturerId/promote'],
    ['post', '/api/subject-groups/:groupId/coordinators/:lecturerId/demote'],
    ['post', '/api/knowledge-blocks'],
    ['get', '/api/knowledge-blocks/director-routing/courses'],
    ['patch', '/api/knowledge-blocks/director-routing/courses/:courseId'],
    ['patch', '/api/knowledge-blocks/:id'],
    ['delete', '/api/knowledge-blocks/:id'],
    ['patch', '/api/knowledge-blocks/:id/director-routing'],
  ],
  [PERMISSIONS.COURSE_VIEW]: [
    ['get', '/api/courses/:courseId/history'],
    ['get', '/api/courses/:courseId/lecturers'],
    ['get', '/api/reports/courses-summary/export'],
  ],
  [PERMISSIONS.PROGRAM_VIEW]: [
    ['get', '/api/majors'],
    ['get', '/api/majors/:majorId/overview'],
    ['get', '/api/majors/:majorId'],
    ['get', '/api/program-versions/:versionId/tracks'],
  ],
  [PERMISSIONS.MAJOR_MANAGE]: [
    ['post', '/api/majors'],
    ['patch', '/api/majors/:majorId'],
    ['patch', '/api/majors/:majorId/status'],
  ],
  [PERMISSIONS.CURRICULUM_EDIT]: [
    ['post', '/api/program-versions/:versionId/tracks'],
    ['post', '/api/program-versions/:versionId/tracks/bulk-assign'],
    ['patch', '/api/program-tracks/:trackId'],
    ['delete', '/api/program-tracks/:trackId'],
  ],
  [PERMISSIONS.SYLLABUS_VIEW]: [
    ['get', '/api/courses/:courseId/syllabi/history'],
    ['get', '/api/courses/:courseId/syllabi/:syllabusId'],
  ],
  [PERMISSIONS.VERSION_ASSIGN_COHORT]: [
    ['get', '/api/cohorts/:id/active-programs'],
    ['post', '/api/cohorts/:id/bulk-assign'],
    ['post', '/api/students/enrollments/bulk-transfer'],
    ['patch', '/api/students/:studentId/enrollments/:enrollmentId/track'],
  ],
  [PERMISSIONS.STUDENT_VIEW_PROGRESS]: [
    ['get', '/api/students/enrollments/transfers/export'],
  ],
} as const;

function isoDayOffset(dayOffset: number): string {
  const date = todayDate();
  date.setUTCDate(date.getUTCDate() + dayOffset);
  return date.toISOString().slice(0, 10);
}

describe('user account management', () => {
  let postgres: TestPostgres;
  let redis: TestRedis;
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let admin: TestAccount;
  let adminAgent: ReturnType<typeof request.agent>;

  beforeAll(async () => {
    [postgres, redis] = await Promise.all([
      startPostgres({ vietnameseCollation: true }),
      startRedis(),
    ]);
    setAppEnv(postgres, redis);
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await seedAccessControl(prisma);
    admin = await createAccount(app, 'accountadmin', 'R1');
    adminAgent = await loginAgent(app, admin);
  });

  afterAll(async () => {
    await app?.close();
    await Promise.all([postgres?.stop(), redis?.stop()]);
  });

  it('issues a temporary password on creation without forcing a change at login', async () => {
    const response = await adminAgent
      .post('/api/users')
      .set(CSRF)
      .send({
        username: 'newuser',
        userCode: 'NEWUSER',
        fullName: 'Người dùng mới',
      })
      .expect(201);
    expect(response.body.temporaryPassword).toHaveLength(12);
    expect(response.body.user.mustChangePassword).toBe(false);
    const login = await request
      .agent(app.getHttpServer())
      .post('/api/auth/login')
      .set(CSRF)
      .send({ username: 'newuser', password: response.body.temporaryPassword })
      .expect(200);
    expect(login.body).toMatchObject({
      id: response.body.user.id,
      mustChangePassword: false,
    });
    expect(login.body).not.toHaveProperty('temporaryPassword');
    expect(login.body).not.toHaveProperty('passwordHash');
  });

  it('returns a field-level duplicate username conflict', async () => {
    await adminAgent
      .post('/api/users')
      .set(CSRF)
      .send({ username: 'newuser', userCode: 'OTHER', fullName: 'Khác' })
      .expect(409)
      .expect(({ body }) => {
        expect(body.code).toBe('USERNAME_TAKEN');
        expect(body.details[0].field).toBe('username');
      });
  });

  it('does not expose a delete endpoint', async () => {
    await adminAgent
      .delete('/api/users/nonexistent')
      .set(CSRF)
      .expect(404)
      .expect(({ body }) => expect(body.code).toBe('NOT_FOUND'));
  });

  it('invalidates a disabled user session on its next request', async () => {
    const target = await createAccount(app, 'disableduser');
    const targetAgent = await loginAgent(app, target);

    await adminAgent
      .post(`/api/users/${target.id}/disable`)
      .set(CSRF)
      .expect(200);
    await targetAgent
      .get('/api/auth/me')
      .expect(401)
      .expect(({ body }) => expect(body.code).toBe('SESSION_REQUIRED'));
  });

  it('refuses self-disable', async () => {
    await adminAgent
      .post(`/api/users/${admin.id}/disable`)
      .set(CSRF)
      .expect(400)
      .expect(({ body }) => expect(body.code).toBe('CANNOT_DISABLE_SELF'));
  });

  describe('custom role permissions in an existing session', () => {
    const roleCode = 'ROUTE_TEST';
    let agent: typeof adminAgent;

    beforeAll(async () => {
      await adminAgent
        .post('/api/roles')
        .set(CSRF)
        .send({ roleCode, roleName: 'Kiểm tra phân quyền' })
        .expect(201);
      agent = await loginAgent(
        app,
        await createAccount(app, 'routeuser', roleCode),
      );
    });

    it.each(Object.entries(CUSTOM_ROLE_ROUTES))(
      'enforces the grant and revocation of %s',
      async (permission, routes) => {
        const cell = `/api/roles/${roleCode}/permissions/${permission}`;
        await adminAgent
          .put(cell)
          .set(CSRF)
          .send({ mode: 'DIRECT', scope: 'ALL' })
          .expect(200);
        try {
          const me = await agent.get('/api/auth/me').expect(200);
          expect(me.body.permissions).toEqual([permission]);
          // Exercise guards without mutating resources. After authorization the
          // DTO rejects unknown fields and resource lookups reject absent IDs.
          for (const [method, path] of routes) {
            const url = path.replace(/:[^/]+/g, 'missing-id');
            const call = agent[method](url).set(CSRF);
            if (method === 'post' || method === 'patch') {
              const response = await call.send({ unknownField: true });
              expect(response.status, path).toBe(400);
              expect(response.body.code, path).toBe('VALIDATION_FAILED');
            } else if (permission === PERMISSIONS.STUDENT_VIEW_PROGRESS) {
              // The guard admits this grant, but transfer exports also require
              // an office or director assignment in staffStudentScope.
              await call.query({ unknownField: true }).expect(400);
              await agent
                .get(url)
                .expect(403)
                .expect(({ body }) => {
                  expect(body.code).toBe('PERMISSION_DENIED');
                });
              await adminAgent
                .get(url)
                .expect('Content-Type', /spreadsheetml\.sheet/)
                .expect(200);
            } else {
              const response = await call;
              expect(response.status, path).toBe(url === path ? 200 : 404);
            }
          }
        } finally {
          await adminAgent.delete(cell).set(CSRF).expect(204);
        }
        for (const [method, path] of routes) {
          const url = path.replace(/:[^/]+/g, 'missing-id');
          const call = agent[method](url).set(CSRF);
          if (method === 'post' || method === 'patch') {
            call.send({ unknownField: true });
          } else if (permission === PERMISSIONS.STUDENT_VIEW_PROGRESS) {
            call.query({ unknownField: true });
          }
          const denied = await call;
          expect(denied.status, path).toBe(403);
          expect(denied.body.code, path).toBe('PERMISSION_DENIED');
        }
      },
    );
  });

  it('documents every route as public, permission-checked, or explicitly authenticated', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);
    const paths = response.body.paths as Record<
      string,
      Record<string, unknown>
    >;
    const publicRoutes = new Set([
      'GET /api/health',
      'POST /api/auth/login',
      'POST /api/auth/logout',
      // dDUT API (F-21): authenticated by integration key, not by session.
      'GET /api/v1/hoc-phan',
      'GET /api/v1/hoc-phan/:maHP',
      'GET /api/v1/sinh-vien/:mssv/chuong-trinh',
      'GET /api/v1/chuong-trinh/:maCT/phien-ban/:soPB',
      'GET /api/v1/hoc-phan/:maHP/de-cuong',
      'GET /api/v1/sinh-vien/:mssv/tien-do',
      'GET /api/v1/sinh-vien/:mssv/hoc-phan-du-dieu-kien',
      'GET /api/v1/sinh-vien/:mssv/xet-tot-nghiep',
    ]);
    const authenticatedRoutes = new Set([
      'GET /api/auth/me',
      'POST /api/auth/active-role',
      'POST /api/auth/change-password',
      'GET /api/org-units',
      'GET /api/org-units/:unitId/personnel',
      'GET /api/knowledge-blocks',
      'GET /api/notifications',
      'GET /api/notifications/unread-count',
      'GET /api/notifications/preferences',
      'PATCH /api/notifications/preferences',
      'GET /api/approval-delegations',
      'GET /api/approval-delegations/access',
      'POST /api/notifications/read-all',
      'POST /api/notifications/:id/read',
      'GET /api/semesters',
      'GET /api/semesters/:id/detail',
      'GET /api/cohorts',
      'GET /api/cohorts/:id/detail',
      // CourseLecturersService checks management scope. GET /lecturers requires COURSE_VIEW.
      'GET /api/courses/:courseId/lecturer-candidates',
      'POST /api/courses/:courseId/lecturers',
      'PATCH /api/courses/:courseId/lecturers/:lecturerId',
      'DELETE /api/courses/:courseId/lecturers/:lecturerId',
    ]);
    const customRoleRoutes = new Set(
      Object.values(CUSTOM_ROLE_ROUTES)
        .flat()
        .map(([method, path]) => `${method.toUpperCase()} ${path}`),
    );
    for (const [path, operations] of Object.entries(paths)) {
      const normalizedPath = path.replace(
        /\{[^}]+\}/g,
        (parameter) => `:${parameter.slice(1, -1)}`,
      );
      const routeSegments = normalizedPath.split('/');
      for (const method of Object.keys(operations)) {
        if (method === 'parameters') continue;
        const route = `${method.toUpperCase()} ${normalizedPath}`;
        expect(
          publicRoutes.has(route) ||
            authenticatedRoutes.has(route) ||
            customRoleRoutes.has(route) ||
            PERMISSION_TABLE.some((entry) => {
              const entrySegments = entry.path.split('?')[0].split('/');
              return (
                entry.method === method &&
                entrySegments.length === routeSegments.length &&
                routeSegments.every((segment, index) =>
                  segment.startsWith(':')
                    ? entrySegments[index].length > 0
                    : entrySegments[index] === segment,
                )
              );
            }),
          `${method.toUpperCase()} ${path} has no authorization coverage`,
        ).toBe(true);
      }
    }
  });

  it('exposes only active roles and denies expired or scheduled permissions', async () => {
    const expired = await createAccount(app, 'expireduser');
    const scheduled = await createAccount(app, 'scheduleduser');
    const r1 = await prisma.role.findUniqueOrThrow({
      where: { roleCode: 'R1' },
    });
    await prisma.roleAssignment.createMany({
      data: [
        {
          userId: expired.id,
          roleId: r1.id,
          scopeType: ScopeType.SYSTEM,
          validFrom: new Date(`${isoDayOffset(-30)}T00:00:00.000Z`),
          validTo: new Date(`${isoDayOffset(-1)}T00:00:00.000Z`),
        },
        {
          userId: scheduled.id,
          roleId: r1.id,
          scopeType: ScopeType.SYSTEM,
          validFrom: new Date(`${isoDayOffset(1)}T00:00:00.000Z`),
        },
      ],
    });
    const expiredAgent = await loginAgent(app, expired);
    const scheduledAgent = await loginAgent(app, scheduled);

    for (const agent of [expiredAgent, scheduledAgent]) {
      const me = await agent.get('/api/auth/me').expect(200);
      expect(me.body.permissions).not.toContain('user.manage');
      await agent.get('/api/users').expect(403);
    }
  });

  it('keeps only a currently active role when another role ended yesterday', async () => {
    const target = await createAccount(app, 'mixedroles', 'R2', {
      unitCode: 'KHOA_CNTT',
    });
    const r1 = await prisma.role.findUniqueOrThrow({
      where: { roleCode: 'R1' },
    });
    await prisma.roleAssignment.create({
      data: {
        userId: target.id,
        roleId: r1.id,
        scopeType: ScopeType.SYSTEM,
        validFrom: new Date(`${isoDayOffset(-30)}T00:00:00.000Z`),
        validTo: new Date(`${isoDayOffset(-1)}T00:00:00.000Z`),
      },
    });
    const agent = await loginAgent(app, target);
    const me = await agent.get('/api/auth/me').expect(200);

    expect(
      me.body.roles.map((role: { roleCode: string }) => role.roleCode),
    ).toEqual(['R2']);
    await agent.get('/api/users').expect(403);
  });

  it('re-evaluates revoked grants immediately for an existing session', async () => {
    const target = await createAccount(app, 'revokeduser', 'R1');
    const targetAgent = await loginAgent(app, target);
    const assignment = await prisma.roleAssignment.findFirstOrThrow({
      where: { userId: target.id, revokedAt: null },
    });
    await prisma.roleAssignment.update({
      where: { id: assignment.id },
      data: { revokedAt: new Date(), revokedById: admin.id },
    });

    await targetAgent
      .get('/api/users')
      .expect(403)
      .expect(({ body }) => expect(body.code).toBe('PERMISSION_DENIED'));
  });

  it('switches permissions in the same session and rejects unavailable roles without switching', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/active-role')
      .set(CSRF)
      .send({ roleCode: 'R1' })
      .expect(401)
      .expect(({ body }) => expect(body.code).toBe('SESSION_REQUIRED'));
    const target = await createAccount(app, 'switchuser', 'R1');
    const lecturer = await prisma.role.findUniqueOrThrow({
      where: { roleCode: 'R5' },
    });
    await adminAgent
      .post(`/api/users/${target.id}/role-assignments`)
      .set(CSRF)
      .send({
        roleId: lecturer.id,
        scopeType: 'SYSTEM',
        validFrom: isoDayOffset(0),
      })
      .expect(201);
    const agent = await loginAgent(app, target);
    await agent
      .post('/api/auth/active-role')
      .send({ roleCode: 'R5' })
      .expect(403)
      .expect(({ body }) => expect(body.code).toBe('CSRF_HEADER_MISSING'));
    await agent.get('/api/permissions/matrix').expect(200);
    const switched = await agent
      .post('/api/auth/active-role')
      .set(CSRF)
      .send({ roleCode: 'R5' })
      .expect(200);
    expect(switched.body).toMatchObject({
      activeRoleCode: 'R5',
      availableRoles: [{ roleCode: 'R1' }, { roleCode: 'R5' }],
      roles: [{ roleCode: 'R5' }],
      canApprove: false,
    });
    expect(switched.body.permissions).not.toContain('user.manage');
    await agent.get('/api/users').expect(403);
    await agent.get('/api/permissions/matrix').expect(403);
    await agent
      .post('/api/auth/active-role')
      .set(CSRF)
      .send({ roleCode: 'R2' })
      .expect(403)
      .expect(({ body }) => expect(body.code).toBe('PERMISSION_DENIED'));
    const current = await agent.get('/api/auth/me').expect(200);
    expect(current.body).toEqual(switched.body);
    await agent
      .post('/api/auth/active-role')
      .set(CSRF)
      .send({ roleCode: 'R1' })
      .expect(200);
    await agent.get('/api/permissions/matrix').expect(200);
  });

  it.each([
    ['KHOA_CNTT', 'R2'],
    ['PDT', 'R1'],
  ])(
    'reappoints a %s leader the same day and retains the revoked assignment',
    async (unitCode, roleCode) => {
      const target = await createAccount(
        app,
        `leader${roleCode.toLowerCase()}`,
      );
      const unit = await prisma.orgUnit.findUniqueOrThrow({
        where: { unitCode },
      });
      await prisma.user.update({
        where: { id: target.id },
        data: { orgUnitId: unit.id },
      });
      const path = `/api/org-units/${unit.id}/leaders`;
      const validFrom = isoDayOffset(0);
      const appoint = () =>
        adminAgent.post(path).set(CSRF).send({ userId: target.id, validFrom });
      const first = await appoint().expect(201);
      expect(first.body).toMatchObject({ roleCode, validFrom });
      await adminAgent
        .delete(`${path}/${first.body.assignmentId}`)
        .set(CSRF)
        .expect(204);
      const second = await appoint().expect(201);
      expect(second.body).toMatchObject({ roleCode, validFrom });
      expect(second.body.assignmentId).not.toBe(first.body.assignmentId);
      const history = await adminAgent
        .get(`/api/users/${target.id}/role-assignments`)
        .expect(200);
      expect(history.body).toMatchObject([
        {
          id: second.body.assignmentId,
          state: 'ACTIVE',
          assignedBy: { id: admin.id },
        },
        {
          id: first.body.assignmentId,
          state: 'REVOKED',
          revokedBy: { id: admin.id },
        },
      ]);
    },
  );

  it('keeps assignment history and records grantor and revoker', async () => {
    const target = await createAccount(app, 'historyuser', 'R2', {
      unitCode: 'KHOA_CNTT',
    });
    const r1 = await prisma.role.findUniqueOrThrow({
      where: { roleCode: 'R1' },
    });
    // Leadership appointments go through the unit. Only R5 and custom roles are granted here.
    await adminAgent
      .post(`/api/users/${target.id}/role-assignments`)
      .set(CSRF)
      .send({ roleId: r1.id, scopeType: 'SYSTEM', validFrom: isoDayOffset(0) })
      .expect(400)
      .expect(({ body }) => expect(body.code).toBe('ROLE_NOT_ASSIGNABLE'));
    const r5 = await prisma.role.findUniqueOrThrow({
      where: { roleCode: 'R5' },
    });
    const assigned = await adminAgent
      .post(`/api/users/${target.id}/role-assignments`)
      .set(CSRF)
      .send({
        roleId: r5.id,
        scopeType: 'SYSTEM',
        validFrom: isoDayOffset(0),
      })
      .expect(201);
    await adminAgent
      .post(
        `/api/users/${target.id}/role-assignments/${assigned.body.id}/revoke`,
      )
      .set(CSRF)
      .expect(200);
    await adminAgent
      .post(`/api/users/${target.id}/role-assignments`)
      .set(CSRF)
      .send({
        roleId: r5.id,
        scopeType: 'SYSTEM',
        validFrom: isoDayOffset(1),
      })
      .expect(201);

    const history = await adminAgent
      .get(`/api/users/${target.id}/role-assignments`)
      .expect(200);
    expect(history.body).toHaveLength(3);
    expect(history.body.map((row: { state: string }) => row.state)).toContain(
      'REVOKED',
    );
    expect(history.body[0].assignedBy.fullName).toBe('accountadmin');
    expect(history.body[1].revokedBy.fullName).toBe('accountadmin');
    expect(history.body[2].assignedBy).toBeNull();
  });

  it('allows matrix edits but protects the two locked cells', async () => {
    const r2 = await prisma.role.findUniqueOrThrow({
      where: { roleCode: 'R2' },
    });
    await adminAgent
      .delete('/api/roles/R2/permissions/course.view')
      .set(CSRF)
      .expect(204);
    await expect(
      prisma.rolePermission.findUnique({
        where: {
          roleId_permissionId: {
            roleId: r2.id,
            permissionId: (
              await prisma.permission.findUniqueOrThrow({
                where: { permissionCode: 'course.view' },
              })
            ).id,
          },
        },
      }),
    ).resolves.toBeNull();
    await adminAgent
      .delete('/api/roles/R1/permissions/user.manage')
      .set(CSRF)
      .expect(409)
      .expect(({ body }) => expect(body.code).toBe('MATRIX_CELL_LOCKED'));
  });
});

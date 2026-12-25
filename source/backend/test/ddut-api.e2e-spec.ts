import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { createDdutDocument } from '../src/app.setup.js';
import { createAccount, loginAgent } from './fixtures/accounts.js';
import {
  releasedProgramHarness,
  seedReleasedProgramFixture,
  type ReleasedProgramHarness,
} from './fixtures/released-program.js';

const CSRF = { 'X-Requested-With': 'XMLHttpRequest' };
const CONTRACT = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../openapi/ddut-v1.json',
);

let clients = 0;
async function issueKey(harness: ReleasedProgramHarness, rateLimit?: number) {
  clients += 1;
  const created = await harness.office
    .post('/api/integration-clients')
    .set(CSRF)
    .send({ clientName: `dDUT thử ${clients}`, rateLimit })
    .expect(201);
  return created.body as {
    client: { id: string; status: string; rateLimit: number };
    apiKey: string;
  };
}

describe('dDUT read API (F-21)', () => {
  const harness = releasedProgramHarness();
  const v1 = (path: string, key?: string) => {
    const call = request(harness.app.getHttpServer()).get(`/api/v1${path}`);
    return key ? call.set('X-Api-Key', key) : call;
  };

  it('issues a key once, stores only its hash, and keeps management to R1 (US-098 AC1..3)', async () => {
    const issued = await issueKey(harness);
    expect(issued.apiKey).toMatch(/^ddut_[A-Za-z0-9_-]{40,}$/);
    expect(issued.client).toMatchObject({ status: 'ACTIVE', rateLimit: 60 });
    const stored = await harness.prisma.integrationClient.findUniqueOrThrow({
      where: { id: issued.client.id },
    });
    expect(stored.keyHash).toMatch(/^[0-9a-f]{64}$/);
    expect(stored.keyHash).not.toContain(issued.apiKey);
    const page = await harness.office
      .get('/api/integration-clients')
      .expect(200);
    expect(JSON.stringify(page.body)).not.toContain(issued.apiKey);
    expect(JSON.stringify(page.body)).not.toContain(stored.keyHash);

    const director = await loginAgent(
      harness.app,
      await createAccount(harness.app, 'ddutdirector', 'R3'),
    );
    await director.get('/api/integration-clients').expect(403);
    await director
      .post('/api/integration-clients')
      .set(CSRF)
      .send({ clientName: 'không được' })
      .expect(403);
    await harness.office
      .post('/api/integration-clients')
      .set(CSRF)
      .send({ clientName: `dDUT thử ${clients}` })
      .expect(409);
  });

  it('answers a missing, wrong or locked key with the same 401 and never uses a session (API-03, US-098 AC4)', async () => {
    const fixture = await seedReleasedProgramFixture(
      harness.app,
      harness.office,
    );
    const issued = await issueKey(harness);
    const path = `/chuong-trinh/${fixture.programCode}/phien-ban/${fixture.versionNumber}`;
    const missing = await v1(path).expect(401);
    const wrong = await v1(path, 'ddut_wrong').expect(401);
    const cookieOnly = await harness.office.get(`/api/v1${path}`).expect(401);
    await harness.office
      .post(`/api/integration-clients/${issued.client.id}/lock`)
      .set(CSRF)
      .expect(200);
    const locked = await v1(path, issued.apiKey).expect(401);
    const refused = await harness.prisma.integrationCallLog.findFirst({
      where: { clientId: issued.client.id, httpStatus: 401 },
    });
    expect(refused?.errorCode).toBe('API_KEY_INVALID');
    for (const response of [missing, wrong, cookieOnly, locked]) {
      expect(response.body.code).toBe('API_KEY_INVALID');
      expect(response.headers['set-cookie']).toBeUndefined();
    }
    await harness.office
      .post(`/api/integration-clients/${issued.client.id}/unlock`)
      .set(CSRF)
      .expect(200);
    await v1(path, issued.apiKey).expect((response) => {
      expect(response.status).not.toBe(401);
      expect(response.headers['set-cookie']).toBeUndefined();
    });
  });

  it('serves natural-code curriculum endpoints without internal CUIDs', async () => {
    const fixture = await seedReleasedProgramFixture(
      harness.app,
      harness.office,
    );
    const { apiKey } = await issueKey(harness);

    const catalog = await v1('/hoc-phan', apiKey)
      .query({ search: fixture.courseCode })
      .expect(200);
    expect(catalog.body.items).toMatchObject([
      { courseCode: fixture.courseCode, credits: '3' },
    ]);
    const detail = await v1(`/hoc-phan/${fixture.courseCode}`, apiKey).expect(
      200,
    );
    expect(detail.body).toMatchObject({
      courseCode: fixture.courseCode,
      credits: '3',
    });

    const version = await v1(
      `/chuong-trinh/${fixture.programCode}/phien-ban/${fixture.versionNumber}`,
      apiKey,
    ).expect(200);
    expect(version.headers['cache-control']).toContain('no-store');
    expect(version.headers['x-request-id']).toBeTruthy();
    expect(
      version.body.semesters.flatMap(
        (term: { items: unknown[] }) => term.items,
      ),
    ).toHaveLength(4);

    const syllabus = await v1(
      `/hoc-phan/${fixture.courseCode}/de-cuong`,
      apiKey,
    )
      .query({
        program: fixture.programCode,
        programVersion: fixture.versionNumber,
      })
      .expect(200);
    expect(syllabus.body.context).toEqual({
      programCode: fixture.programCode,
      versionNumber: fixture.versionNumber,
    });

    for (const response of [catalog, detail, version, syllabus]) {
      expect(JSON.stringify(response.body)).not.toMatch(/"(?:id|\w+Id)":/);
    }

    await v1(`/hoc-phan/${fixture.courseCode}/de-cuong`, apiKey).expect(400);
    await v1('/chuong-trinh/KHONGCO/phien-ban/1.0', apiKey).expect(404);
    await v1('/chuong-trinh/KHONGCO/phien-ban/abc', apiKey).expect(404);
  });

  it('enforces the per-minute quota with Retry-After and records every call append-only (API-04, US-098 AC5)', async () => {
    const fixture = await seedReleasedProgramFixture(
      harness.app,
      harness.office,
    );
    const { apiKey, client } = await issueKey(harness, 2);
    const path = `/chuong-trinh/${fixture.programCode}/phien-ban/${fixture.versionNumber}`;
    await v1(path, apiKey).expect(200);
    await v1(path, apiKey).expect(200);
    const limited = await v1(path, apiKey).expect(429);
    expect(limited.body.code).toBe('API_RATE_LIMITED');
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    const calls = await harness.prisma.integrationCallLog.findMany({
      where: { clientId: client.id },
      orderBy: { occurredAt: 'asc' },
    });
    expect(calls.map((call) => call.httpStatus)).toEqual([200, 200, 429]);
    expect(calls[2]!.errorCode).toBe('API_RATE_LIMITED');
    await expect(
      harness.prisma.integrationCallLog.update({
        where: { id: calls[0]!.id },
        data: { httpStatus: 500 },
      }),
    ).rejects.toThrow();
    await expect(
      harness.prisma.integrationCallLog.delete({ where: { id: calls[0]!.id } }),
    ).rejects.toThrow();
    const listed = await harness.office
      .get('/api/integration-clients')
      .expect(200);
    expect(
      listed.body.items.find((item: { id: string }) => item.id === client.id)
        .lastCalledAt,
    ).toBeTruthy();
  });

  it('publishes a separate v1 OpenAPI contract identical to the committed one (US-101 AC1..3)', async () => {
    const docs = await request(harness.app.getHttpServer())
      .get('/api/v1/docs-json')
      .expect(200);
    expect(Object.keys(docs.body.paths)).toEqual([
      '/api/v1/hoc-ky',
      '/api/v1/khoa',
      '/api/v1/chuong-trinh',
      '/api/v1/hoc-phan',
      '/api/v1/hoc-phan/{maHP}',
      '/api/v1/chuong-trinh/{maCT}/phien-ban/{soPB}',
      '/api/v1/hoc-phan/{maHP}/de-cuong',
      '/api/v1/hoc-phan/{maHP}/de-cuong/tep/{tenTep}',
    ]);
    const generated = `${JSON.stringify(createDdutDocument(harness.app), null, 2)}\n`;
    if (process.env.UPDATE_DDUT_OPENAPI === '1' || !existsSync(CONTRACT)) {
      mkdirSync(dirname(CONTRACT), { recursive: true });
      writeFileSync(CONTRACT, generated);
    }
    expect(generated).toBe(readFileSync(CONTRACT, 'utf8'));
  });
});

import type { NestExpressApplication } from '@nestjs/platform-express';
import { vi } from 'vitest';
import { seedAccessControl } from '../prisma/seed-data/seed-access-control.js';
import type { ProgramVersion } from '../src/generated/prisma/client.js';
import { APPROVAL_ERRORS } from '../src/shared/change-requests/approval.errors.js';
import { RequestNotifier } from '../src/shared/change-requests/request-notifier.js';
import { AppException } from '../src/shared/exception/app.exception.js';
import { PrismaService } from '../src/shared/prisma/prisma.service.js';
import { versionCopyFields } from '../src/shared/programs/version-fields.js';
import {
  startPostgres,
  startRedis,
  type TestPostgres,
  type TestRedis,
} from './containers.js';
import { createAccount, loginAgent } from './fixtures/accounts.js';
import {
  assignCohorts,
  readCohortVersions,
} from './fixtures/cohort-versions.js';
import { createProgram } from './fixtures/programs.js';
import {
  createCohort,
  createSemester,
  isoDay,
  releaseViaApi,
} from './fixtures/releases.js';
import { createTestApp } from './test-app.js';
import { setAppEnv } from './test-env.js';

const CSRF = { 'X-Requested-With': 'XMLHttpRequest' };
type Agent = Awaited<ReturnType<typeof loginAgent>>;

describe('semester start changes for pending releases', () => {
  let postgres: TestPostgres;
  let redis: TestRedis;
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let admin: Agent;
  let otherAdmin: Agent;
  let otherAdminId: string;

  beforeAll(async () => {
    [postgres, redis] = await Promise.all([
      startPostgres({ vietnameseCollation: true }),
      startRedis(),
    ]);
    setAppEnv(postgres, redis);
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await seedAccessControl(prisma);
    admin = await loginAgent(app, await createAccount(app, 'termfirst', 'R1'));
    const other = await createAccount(app, 'termsecond', 'R1');
    otherAdminId = other.id;
    otherAdmin = await loginAgent(app, other);
  });

  afterAll(async () => {
    await app?.close();
    await Promise.all([postgres?.stop(), redis?.stop()]);
  });

  const patch = (id: string, startDate: string | null, agent = admin) =>
    agent.patch(`/api/semesters/${id}`).set(CSRF).send({ startDate });
  const readTerm = (id: string) =>
    prisma.semester.findUniqueOrThrow({ where: { id } });
  const readVersion = (id: string) =>
    prisma.programVersion.findUniqueOrThrow({ where: { id } });

  async function firstRelease(programCode: string, semesterId: string) {
    const program = await createProgram(app, { programCode });
    const issued = await releaseViaApi(app, admin, {
      programId: program.id,
      versionId: program.versions[0].id,
      semesterId,
    });
    expect(issued.cohorts).toEqual([]);
    return readVersion(issued.id);
  }

  // Model the explicit predecessor recorded on promotion of an approved copy.
  function successor(
    base: ProgramVersion,
    semesterId: string,
    versionNumber = '1.1',
  ) {
    return prisma.programVersion.create({
      data: {
        ...versionCopyFields(base),
        programId: base.programId,
        previousVersionId: base.id,
        effectiveSemesterId: semesterId,
        status: 'PENDING',
        versionNumber,
        decisionNumber: 'QD-NEXT',
        publishedAt: new Date(),
      },
    });
  }

  it('refuses null and blank dates without updating metadata, then activates a valid unassigned release', async () => {
    const term = await createSemester(app, 60);
    const version = await firstRelease('TERMNULL', term.id);
    expect(version.status).toBe('PENDING');
    const before = await prisma.semester.update({
      where: { id: term.id },
      data: { startDateEstimated: true },
    });
    for (const startDate of [null, '   ']) {
      const response = await admin
        .patch(`/api/semesters/${term.id}`)
        .set(CSRF)
        .send({ startDate, semesterCode: 'REJECTED' })
        .expect(409);
      expect(response.body.code).toBe('SEMESTER_IN_USE');
      expect(await readTerm(term.id)).toEqual(before);
      expect(await readVersion(version.id)).toEqual(version);
    }

    await patch(term.id, isoDay(90)).expect(200);
    expect(await readTerm(term.id)).toMatchObject({
      startDate: new Date(isoDay(90)),
      startDateEstimated: false,
    });
    expect(await readVersion(version.id)).toEqual(version);
    await patch(term.id, isoDay(0)).expect(200);
    expect((await readVersion(version.id)).status).toBe('ACTIVE');
    expect((await patch(term.id, isoDay(1)).expect(409)).body.code).toBe(
      'SEMESTER_IN_USE',
    );
  });

  it('allows repairing an undated pending release without bypassing its predecessor', async () => {
    const earlier = await createSemester(app, 15);
    const later = await createSemester(app, 30);
    const base = await firstRelease('TERMREPAIR', earlier.id);
    const child = await successor(base, later.id);
    // Simulate an old date cleared before the semester guard was introduced.
    const undated = await prisma.semester.update({
      where: { id: later.id },
      data: { startDate: null },
    });
    const rejected = await patch(later.id, isoDay(14)).expect(409);
    expect(rejected.body.code).toBe('EFFECTIVE_BEFORE_BASE');
    expect(rejected.body.message).toContain(isoDay(15));
    expect(await readTerm(later.id)).toEqual(undated);
    await patch(later.id, isoDay(20)).expect(200);
    expect((await readTerm(later.id)).startDate).toEqual(new Date(isoDay(20)));
    expect(await readVersion(child.id)).toEqual(child);
  });

  it('checks both ends, keeps equal dates legal and rolls back the whole semester across programs', async () => {
    const earlier = await createSemester(app, 30);
    const later = await createSemester(app, 60);
    const independent = await firstRelease('TERMINDEPENDENT', later.id);
    const base = await firstRelease('TERMORDER', earlier.id);
    const child = await successor(base, later.id);
    for (const [term, offset] of [
      [earlier, 61],
      [later, -1],
    ] as const) {
      const rejected = await patch(term.id, isoDay(offset)).expect(409);
      expect(rejected.body.code).toBe('EFFECTIVE_BEFORE_BASE');
      expect(rejected.body.message).toContain(
        isoDay(term.id === earlier.id ? 60 : 30),
      );
      expect(await readTerm(term.id)).toEqual(term);
    }
    for (const version of [independent, base, child]) {
      expect(await readVersion(version.id)).toEqual(version);
    }
    await patch(later.id, isoDay(30)).expect(200);
    await patch(earlier.id, isoDay(20)).expect(200);
    expect((await readTerm(later.id)).startDate).toEqual(new Date(isoDay(30)));
    expect((await readTerm(earlier.id)).startDate).toEqual(
      new Date(isoDay(20)),
    );
  });

  it('keeps the active predecessor as a lower bound when several pending versions share a semester', async () => {
    const activeTerm = await createSemester(app, -20);
    const pendingTerm = await createSemester(app, 30);
    const active = await firstRelease('TERMSHARED', activeTerm.id);
    const first = await successor(active, pendingTerm.id);
    const second = await successor(first, pendingTerm.id, '1.2');
    const rejected = await patch(pendingTerm.id, isoDay(-21)).expect(409);
    expect(rejected.body.code).toBe('EFFECTIVE_BEFORE_BASE');
    expect(await readTerm(pendingTerm.id)).toEqual(pendingTerm);
    expect(await readVersion(active.id)).toEqual(active);

    await patch(pendingTerm.id, isoDay(90)).expect(200);
    await patch(pendingTerm.id, isoDay(0)).expect(200);
    expect((await readVersion(active.id)).status).toBe('HISTORICAL');
    expect((await readVersion(first.id)).status).toBe('HISTORICAL');
    expect((await readVersion(second.id)).status).toBe('ACTIVE');
  });

  it('honors actual lineage when a correction of an earlier edition receives a higher minor number', async () => {
    const earlier = await createSemester(app, 30);
    const later = await createSemester(app, 60);
    const base = await firstRelease('TERMCORRECTION', earlier.id);
    const child = await successor(base, later.id);
    const endpoint = `/api/programs/${base.programId}/versions/${base.id}/corrections`;
    const draft = await admin.post(endpoint).set(CSRF).expect(201);
    const corrected = await admin
      .post(`${endpoint}/${draft.body.id}/issue`)
      .set(CSRF)
      .send({ reason: 'Đính chính phiên bản trước khi có hiệu lực.' })
      .expect(201);
    expect(corrected.body).toMatchObject({
      versionNumber: '1.2',
      status: 'PENDING',
      correctionOf: { id: base.id },
    });
    expect((await readVersion(base.id)).status).toBe('HISTORICAL');
    await patch(later.id, isoDay(45)).expect(200);
    expect(await readVersion(child.id)).toEqual(child);
    expect((await patch(later.id, isoDay(29)).expect(409)).body.code).toBe(
      'EFFECTIVE_BEFORE_BASE',
    );
    // Because base was corrected before it ever took effect, moving earlier's future start date is allowed.
    await patch(earlier.id, isoDay(31)).expect(200);
  });

  it('serializes individually valid edits that together would invert the dependency', async () => {
    const earlier = await createSemester(app, 30);
    const later = await createSemester(app, 60);
    const base = await firstRelease('TERMRACE', earlier.id);
    await successor(base, later.id);
    const responses = await Promise.all([
      patch(earlier.id, isoDay(55)),
      patch(later.id, isoDay(35), otherAdmin),
    ]);
    expect(responses.map((row) => row.status).sort((a, b) => a - b)).toEqual([
      200, 409,
    ]);
    expect(responses.find((row) => row.status === 409)?.body.code).toBe(
      'EFFECTIVE_BEFORE_BASE',
    );
    const result = await Promise.all([
      readTerm(earlier.id),
      readTerm(later.id),
    ]);
    expect(result.map((row) => row.startDate)).toEqual(
      responses[0].status === 200
        ? [new Date(isoDay(55)), later.startDate]
        : [earlier.startDate, new Date(isoDay(35))],
    );
  });

  it('serializes edits to the effective semester and the separate cohort start', async () => {
    const effective = await createSemester(app, 20);
    const from = await createSemester(app, 60);
    const version = await firstRelease('TERMLINKRACE', effective.id);
    const cohort = await createCohort(app, 'K-TERM-RACE');
    const schedule = () => readCohortVersions(admin, version.programId);
    const created = await assignCohorts(admin, version.programId, {
      cohortIds: [cohort.id],
      programVersionId: version.id,
      fromSemesterId: from.id,
      expectedRevision: (await schedule()).revision,
    });

    const results = await Promise.all([
      patch(effective.id, isoDay(50)),
      patch(from.id, isoDay(30), otherAdmin),
    ]);
    expect(
      results.map((result) => result.status).sort((a, b) => a - b),
    ).toEqual([200, 409]);
    expect(results.find((result) => result.status === 409)?.body.code).toBe(
      'ASSIGNMENT_BEFORE_VERSION',
    );
    const after = await schedule();
    expect(after.revision).not.toBe(created.revision);
    expect(after.assignments[0]).toMatchObject({
      id: created.assignments[0].id,
      fromSemester: {
        id: from.id,
        startDate: isoDay(results[1].status === 200 ? 30 : 60),
      },
      version: {
        effectiveSemester: {
          id: effective.id,
          startDate: isoDay(results[0].status === 200 ? 50 : 20),
        },
      },
    });
  });

  it('rolls back activation, approval and notification together on a late conflict, then succeeds once', async () => {
    const current = await createSemester(app, -30);
    const future = await createSemester(app, 30);
    const active = await firstRelease('TERMROLLBACK', current.id);
    const request = await prisma.changeRequest.create({
      data: {
        requestCode: 'DX-TERM-ROLLBACK',
        requestType: 'CURRICULUM',
        targetType: 'PROGRAM',
        targetCode: 'TERMROLLBACK',
        programId: active.programId,
        createdById: otherAdminId,
        title: 'Điều chỉnh khung chương trình',
        reason: 'Kiểm thử kích hoạt khi đổi ngày học kỳ.',
        status: 'APPROVED',
        origin: 'FACULTY',
        effectiveSemesterId: future.id,
      },
    });
    const next = await successor(active, future.id, '2.0');
    const pending = await prisma.programVersion.update({
      where: { id: next.id },
      data: {
        originRequestId: request.id,
        publishedById: active.publishedById,
      },
    });
    const readRequest = () =>
      prisma.changeRequest.findUniqueOrThrow({ where: { id: request.id } });
    const notices = () =>
      prisma.notification.count({
        where: {
          changeRequestId: request.id,
          notificationType: 'REQUEST_EFFECTIVE',
        },
      });

    // Inject a failure after the real writes, while still in the PATCH transaction.
    const notifier = app.get(RequestNotifier);
    const notify = notifier.effective.bind(notifier);
    const conflict = vi
      .spyOn(notifier, 'effective')
      .mockImplementationOnce(async (...args) => {
        await notify(...args);
        throw new AppException(APPROVAL_ERRORS.REQUEST_STATE_CHANGED);
      });
    try {
      const rejected = await patch(future.id, isoDay(0)).expect(409);
      expect(rejected.body.code).toBe('REQUEST_STATE_CHANGED');
      expect(conflict).toHaveBeenCalledOnce();
    } finally {
      conflict.mockRestore();
    }
    expect(await readTerm(future.id)).toEqual(future);
    expect(await readVersion(active.id)).toEqual(active);
    expect(await readVersion(pending.id)).toEqual(pending);
    expect(await readRequest()).toEqual(request);
    expect(await notices()).toBe(0);

    await patch(future.id, isoDay(0)).expect(200);
    await patch(future.id, isoDay(0)).expect(200);
    expect((await readVersion(active.id)).status).toBe('HISTORICAL');
    expect((await readVersion(pending.id)).status).toBe('ACTIVE');
    expect((await readRequest()).status).toBe('EFFECTIVE');
    expect(await notices()).toBe(1);
  });

  it('keeps disabled assignments readable and restorable while only enabled rows reserve a date', async () => {
    const effective = await createSemester(app, 20);
    const first = await createSemester(app, 40);
    const second = await createSemester(app, 60);
    const base = await firstRelease('TERMDISABLED', effective.id);
    const child = await successor(base, effective.id);
    const cohort = await createCohort(app, 'K-TERM-DISABLED');
    const schedule = () => readCohortVersions(admin, base.programId);
    const assign = async (programVersionId: string, fromSemesterId: string) =>
      assignCohorts(admin, base.programId, {
        cohortIds: [cohort.id],
        programVersionId,
        fromSemesterId,
        expectedRevision: (await schedule()).revision,
      });
    const row = (await assign(base.id, first.id)).assignments[0];
    await assign(child.id, second.id);
    const status = async (disabled: boolean, expected: number) => {
      const { revision } = await schedule();
      return admin
        .patch(
          `/api/programs/${base.programId}/cohort-versions/${row.id}/status`,
        )
        .set(CSRF)
        .send({ disabled, expectedRevision: revision })
        .expect(expected);
    };

    expect((await patch(second.id, isoDay(40)).expect(409)).body.code).toBe(
      'ASSIGNMENT_START_CONFLICT',
    );
    await status(true, 200);
    const disabled = await schedule();
    expect((await patch(first.id, null).expect(409)).body.code).toBe(
      'SEMESTER_IN_USE',
    );
    expect((await patch(first.id, isoDay(19)).expect(409)).body.code).toBe(
      'ASSIGNMENT_BEFORE_VERSION',
    );
    expect((await patch(effective.id, isoDay(41)).expect(409)).body.code).toBe(
      'ASSIGNMENT_BEFORE_VERSION',
    );
    expect(await schedule()).toEqual(disabled);
    await patch(second.id, isoDay(40)).expect(200);
    expect((await status(false, 409)).body.code).toBe(
      'ASSIGNMENT_START_CONFLICT',
    );
    await patch(second.id, isoDay(60)).expect(200);
    await status(false, 200);
    expect((await schedule()).assignments).toContainEqual(row);
    expect(
      await prisma.cohortVersionEvent.count({
        where: { assignmentId: row.id },
      }),
    ).toBe(2);
  });
});

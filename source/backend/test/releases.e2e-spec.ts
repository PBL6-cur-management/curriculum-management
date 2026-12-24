import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { seedAccessControl } from '../prisma/seed-data/seed-access-control.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { PrismaService } from '../src/shared/prisma/prisma.service.js';
import { createAccount, loginAgent } from './fixtures/accounts.js';
import { releaseAnotherVersion } from './fixtures/change-requests.js';
import { createCourse } from './fixtures/courses.js';
import { addCurriculumItem, readCurriculum } from './fixtures/curriculum.js';
import { createPlo, setPloWeight } from './fixtures/outcomes.js';
import { createProgram } from './fixtures/programs.js';
import {
  createCohort,
  createSemester,
  isoDay,
  makeSyllabusReady,
  postRelease,
  releaseViaApi,
  type ReleasedVersion,
} from './fixtures/releases.js';
import { createSyllabusDraft } from './fixtures/syllabi.js';
import { startPostgres, startRedis } from './containers.js';
import type { TestPostgres, TestRedis } from './containers.js';
import { createTestApp } from './test-app.js';
import { setAppEnv } from './test-env.js';

const CSRF = { 'X-Requested-With': 'XMLHttpRequest' };

type Agent = ReturnType<typeof request.agent>;

describe('semesters, cohorts and the first release (F-15)', () => {
  let postgres: TestPostgres;
  let redis: TestRedis;
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let admin: Agent;
  let director: Agent;
  let viewer: Agent;
  let student: Agent;
  let counter = 0;

  beforeAll(async () => {
    [postgres, redis] = await Promise.all([
      startPostgres({ vietnameseCollation: true }),
      startRedis(),
    ]);
    setAppEnv(postgres, redis);
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await seedAccessControl(prisma);
    admin = await loginAgent(app, await createAccount(app, 'reladmin', 'R1'));
    director = await loginAgent(app, await createAccount(app, 'reldir', 'R3'));
    viewer = await loginAgent(
      app,
      await createAccount(app, 'relviewer', 'R2', { unitCode: 'KHOA_CNTT' }),
    );
    student = await loginAgent(
      app,
      await createAccount(app, 'relstudent', 'R6', { unitCode: 'PDT' }),
    );
  });

  afterAll(async () => {
    await app?.close();
    await Promise.all([postgres?.stop(), redis?.stop()]);
  });

  // A Draft program with `count` courses of 3 credits, each with a Draft syllabus (complete unless told otherwise).
  async function draft(count = 2, options: { ready?: boolean } = {}) {
    counter += 1;
    const program = await createProgram(app, { programCode: `REL${counter}` });
    const versionId = program.versions[0].id;
    const courses = [];
    for (let index = 0; index < count; index += 1) {
      const course = await createCourse(app, {
        courseCode: `REL${counter}_C${index}`,
      });
      const item = await addCurriculumItem(admin, versionId, {
        courseId: course.id,
        plannedSemester: 1,
      });
      if (options.ready !== false) await makeSyllabusReady(admin, course.id);
      courses.push({ ...course, itemId: item.id });
    }
    return { programId: program.id, versionId, courses };
  }

  const detail = async (
    agent: Agent,
    programId: string,
    versionId: string,
    status = 200,
  ) =>
    (
      await agent
        .get(`/api/programs/${programId}/versions/${versionId}`)
        .expect(status)
    ).body;

  describe('semesters and cohorts (MH-10)', () => {
    it('lets R1 define them and everyone signed in read them; R3 cannot write', async () => {
      const created = await admin
        .post('/api/semesters')
        .set(CSRF)
        .send({
          semesterCode: 'HK1-2027',
          academicYear: '2027-2028',
          termInYear: 1,
          startDate: '2027-09-06',
        })
        .expect(201);
      expect(created.body).toMatchObject({
        semesterCode: 'HK1-2027',
        termInYear: 1,
        startDate: '2027-09-06',
      });
      const noDate = await admin
        .post('/api/semesters')
        .set(CSRF)
        .send({
          semesterCode: 'HK2-2027',
          academicYear: '2027-2028',
          termInYear: 2,
        })
        .expect(201);
      expect(noDate.body.startDate).toBeNull();

      await director
        .post('/api/semesters')
        .set(CSRF)
        .send({ semesterCode: 'X', academicYear: '2030-2031', termInYear: 1 })
        .expect(403);
      const listed = await student.get('/api/semesters').expect(200);
      expect(
        listed.body.map((row: { semesterCode: string }) => row.semesterCode),
      ).toEqual(expect.arrayContaining(['HK1-2027', 'HK2-2027']));

      const cohort = await admin
        .post('/api/cohorts')
        .set(CSRF)
        .send({ cohortCode: 'K2027', intakeYear: 2027 })
        .expect(201);
      expect(cohort.body).toMatchObject({
        cohortCode: 'K2027',
        intakeYear: 2027,
      });
      const cohorts = await viewer.get('/api/cohorts').expect(200);
      expect(cohorts.body).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ cohortCode: 'K2027' }),
        ]),
      );
    });

    it('refuses a repeated code, year-term or cohort code', async () => {
      const twin = await admin
        .post('/api/semesters')
        .set(CSRF)
        .send({
          semesterCode: 'HK1-2027',
          academicYear: '2031-2032',
          termInYear: 1,
        })
        .expect(409);
      expect(twin.body.code).toBe('SEMESTER_EXISTS');
      const sameTerm = await admin
        .post('/api/semesters')
        .set(CSRF)
        .send({
          semesterCode: 'OTHER',
          academicYear: '2027-2028',
          termInYear: 1,
        })
        .expect(409);
      expect(sameTerm.body.code).toBe('SEMESTER_EXISTS');
      const cohort = await admin
        .post('/api/cohorts')
        .set(CSRF)
        .send({ cohortCode: 'K2027', intakeYear: 2027 })
        .expect(409);
      expect(cohort.body.code).toBe('COHORT_EXISTS');
    });

    it('moves the start date of a semester only Pending versions wait on, but not one a released version stands on (US-071 AC2)', async () => {
      const waiting = await createSemester(app, 120);
      const { programId, versionId } = await draft(1);
      await releaseViaApi(app, admin, {
        programId,
        versionId,
        semesterId: waiting.id,
      });

      const moved = await admin
        .patch(`/api/semesters/${waiting.id}`)
        .set(CSRF)
        .send({ startDate: isoDay(150) })
        .expect(200);
      expect(moved.body.startDate).toBe(isoDay(150));

      // The semester reaches today: the Pending version is activated by the edit, and the date is then frozen.
      await admin
        .patch(`/api/semesters/${waiting.id}`)
        .set(CSRF)
        .send({ startDate: isoDay(-1) })
        .expect(200);
      expect((await detail(admin, programId, versionId)).status).toBe('ACTIVE');
      const frozen = await admin
        .patch(`/api/semesters/${waiting.id}`)
        .set(CSRF)
        .send({ startDate: isoDay(30) })
        .expect(409);
      expect(frozen.body.code).toBe('SEMESTER_IN_USE');
      await admin
        .patch(`/api/semesters/${waiting.id}`)
        .set(CSRF)
        .send({ academicYear: '2090-2091' })
        .expect(200);
    });
  });

  describe('the initial release (MH-45, KB-037..039)', () => {
    // These fixtures put all courses in semester 1 of an eight-semester, 120-credit program.
    const creditAndSemesterWarnings = [
      { code: 'CREDIT_MISMATCH', severity: 'HIGH' },
      ...[2, 3, 4, 5, 6, 7, 8].map((semester) => ({
        code: 'EMPTY_SEMESTER',
        severity: 'INFO',
        semester,
      })),
    ];

    async function draftWithFirstSyllabus(count: number) {
      const frame = await draft(count, { ready: false });
      const readyId = await makeSyllabusReady(admin, frame.courses[0].id);
      expect(readyId).not.toBeNull();
      return { frame, readyId, semester: await createSemester(app, -5) };
    }

    async function expectAdvisoryRelease(
      { programId, versionId, courses }: Awaited<ReturnType<typeof draft>>,
      semesterId: string,
      pins: (string | null)[],
    ) {
      // The normal release fixture fills gaps. Preserve the exact drafts checked by R1 here.
      const revisions = () =>
        prisma.syllabus.findMany({
          where: { courseId: { in: courses.map((course) => course.id) } },
          orderBy: { course: { courseCode: 'asc' } },
          select: {
            id: true,
            courseId: true,
            revisionNumber: true,
            status: true,
            publishedAt: true,
            courseDescription: true,
            objectives: true,
            assessmentComponents: { select: { id: true, weight: true } },
          },
        });
      const before = await revisions();
      expect(before).toMatchObject(
        courses
          .map((course, index) => ({
            id: pins[index],
            courseId: course.id,
            status: 'DRAFT',
            revisionNumber: 1,
            publishedAt: null,
          }))
          .filter((row) => row.id !== null),
      );
      const released = await releaseViaApi(app, admin, {
        programId,
        versionId,
        semesterId,
        prepareSyllabi: false,
      });
      const stored = await prisma.programVersion.findUniqueOrThrow({
        where: { id: versionId },
        include: { curriculumItems: { orderBy: { sortOrder: 'asc' } } },
      });
      expect(stored).toMatchObject({
        status: 'ACTIVE',
        publishedAt: expect.any(Date),
        curriculumItems: courses.map((course, index) => ({
          id: course.itemId,
          courseId: course.id,
          courseNameSnapshot: course.courseName,
          creditsSnapshot: course.credits,
          syllabusId: pins[index],
        })),
      });
      expect(await revisions()).toEqual(
        before.map((row) => ({
          ...row,
          status: 'PUBLISHED',
          publishedAt: stored.publishedAt,
        })),
      );
      expect(released).toMatchObject({
        id: versionId,
        status: 'ACTIVE',
        versionNumber: '1.0',
        effectiveSemester: { id: semesterId },
        rows: stored.curriculumItems.map((item) => ({
          itemId: item.id,
          courseId: item.courseId,
          syllabus: item.syllabusId
            ? { id: item.syllabusId, revisionNumber: 1, status: 'PUBLISHED' }
            : null,
        })),
      });
    }

    it('freezes the first version: number, decision, semester, cohorts, names, credits and published syllabi (NT-B4-01)', async () => {
      const semester = await createSemester(app, 90);
      const cohort = await createCohort(app, 'K-REL-1');
      const { programId, versionId, courses } = await draft(2);

      const check = await admin
        .get(`/api/programs/${programId}/versions/${versionId}/release-check`)
        .expect(200);
      expect(check.body).toMatchObject({
        versionId,
        canRelease: true,
        syllabusIssues: [],
      });

      const released: ReleasedVersion = await releaseViaApi(app, admin, {
        programId,
        versionId,
        semesterId: semester.id,
        cohortIds: [cohort.id],
        decisionNumber: 'QD-100/2026',
        signedDate: '2026-10-01',
        prepareSyllabi: false,
      });

      expect(released).toMatchObject({
        id: versionId,
        versionNumber: '1.0',
        status: 'PENDING',
        decisionNumber: 'QD-100/2026',
        signedDate: '2026-10-01',
        effectiveSemester: { id: semester.id },
        cohorts: [{ cohortCode: 'K-REL-1' }],
        originRequest: null,
      });
      const stored = await prisma.programVersion.findUniqueOrThrow({
        where: { id: versionId },
        include: { curriculumItems: true },
      });
      expect(stored.publishedAt).not.toBeNull();
      expect(stored.publishedById).not.toBeNull();
      expect(stored.sourceRequestId).toBeNull();
      expect(
        stored.curriculumItems.every(
          (item) =>
            item.syllabusId !== null &&
            item.courseNameSnapshot !== null &&
            item.creditsSnapshot !== null,
        ),
      ).toBe(true);
      const published = await prisma.syllabus.findMany({
        where: { courseId: { in: courses.map((course) => course.id) } },
      });
      expect(published.map((row) => row.status)).toEqual([
        'PUBLISHED',
        'PUBLISHED',
      ]);
      expect(published.every((row) => row.publishedAt !== null)).toBe(true);
      expect(
        await prisma.cohortVersion.count({
          where: { programVersionId: versionId },
        }),
      ).toBe(1);

      // A later catalog edit does not reach the released version (US-074 AC1, DC: frozen rows).
      await prisma.course.update({
        where: { id: courses[0].id },
        data: {
          courseName: 'Tên đã đổi sau ban hành',
          credits: new Prisma.Decimal('5'),
        },
      });
      const after = await detail(admin, programId, versionId);
      expect(after.rows[0]).toMatchObject({
        courseName: `Học phần ${courses[0].courseCode}`,
        credits: '3',
        syllabus: { revisionNumber: 1, status: 'PUBLISHED' },
      });
      const curriculum = await readCurriculum(admin, versionId);
      expect(curriculum.items[0].course).toMatchObject({
        courseName: `Học phần ${courses[0].courseCode}`,
        credits: '3',
      });
      expect(curriculum.programCredits.computed.total).toBe('6');
    });

    it('is Active at once when the semester has already begun, and replaces nothing before it (PB-04, KB-038)', async () => {
      const { programId, versionId } = await draft(1);
      await createCohort(app, `K-UNSELECTED-${counter}`);
      const mappingsBefore = await prisma.cohortVersion.findMany({
        orderBy: { id: 'asc' },
      });

      const released = await releaseViaApi(app, admin, {
        programId,
        versionId,
        semesterId: (await createSemester(app, -200)).id,
      });

      expect(released.status).toBe('ACTIVE');
      expect(
        await prisma.cohortVersion.findMany({ orderBy: { id: 'asc' } }),
      ).toEqual(mappingsBefore);
      const program = await admin.get(`/api/programs/${programId}`).expect(200);
      expect(program.body.currentVersion).toMatchObject({
        versionNumber: '1.0',
        status: 'ACTIVE',
      });
    });

    it('lets R1 type the number and refuses a malformed one', async () => {
      const { programId, versionId } = await draft(1);
      const semester = await createSemester(app, -5);
      const bad = await postRelease(app, admin, {
        programId,
        versionId,
        semesterId: semester.id,
        versionNumber: '1',
      }).expect(400);
      expect(bad.body.code).toBe('VALIDATION_FAILED');

      const released = await releaseViaApi(app, admin, {
        programId,
        versionId,
        semesterId: semester.id,
        versionNumber: '3.2',
        prepareSyllabi: false,
      });

      expect(released.versionNumber).toBe('3.2');
    });

    it('reports a missing syllabus in both checks and publishes only the available revision (KB-039)', async () => {
      const { frame, readyId, semester } = await draftWithFirstSyllabus(2);
      const { programId, versionId, courses } = frame;

      const check = await admin
        .get(`/api/programs/${programId}/versions/${versionId}/release-check`)
        .expect(200);
      expect(check.body).toMatchObject({
        versionId,
        canRelease: false,
        consistencyIssues: [
          {
            code: 'MISSING_SYLLABUS',
            severity: 'ERROR',
            itemId: courses[1].itemId,
            semester: 1,
            message: expect.stringContaining(courses[1].courseCode),
          },
          ...creditAndSemesterWarnings,
        ],
        syllabusIssues: [
          {
            courseId: courses[1].id,
            courseCode: courses[1].courseCode,
            code: 'MISSING_SYLLABUS',
            details: [],
          },
        ],
      });

      const blocked = await admin
        .post(`/api/programs/${programId}/versions/${versionId}/release`)
        .set(CSRF)
        .send({
          decisionNumber: 'QD-BLOCKED',
          signedDate: '2026-10-01',
          effectiveSemesterId: semester.id,
          cohortIds: [],
        })
        .expect(409);
      expect(['CONSISTENCY_FAILED', 'SYLLABUS_INCOMPLETE']).toContain(
        blocked.body.code,
      );
    });

    it('names every incomplete syllabus and publishes all three drafts unchanged (DC-03)', async () => {
      const { frame, readyId, semester } = await draftWithFirstSyllabus(3);
      const { programId, versionId, courses } = frame;
      const empty = await createSyllabusDraft(admin, courses[1].id);
      const half = await createSyllabusDraft(admin, courses[2].id);
      await admin
        .patch(`/api/syllabi/${half.id}`)
        .set(CSRF)
        .send({ objectives: '<p>Có mục tiêu</p>' })
        .expect(200);
      const check = (
        await admin
          .get(`/api/programs/${programId}/versions/${versionId}/release-check`)
          .expect(200)
      ).body;
      expect(check).toMatchObject({
        versionId,
        canRelease: false,
        consistencyIssues: creditAndSemesterWarnings,
      });
      expect(check.syllabusIssues).toEqual([
        {
          courseId: courses[1].id,
          courseCode: courses[1].courseCode,
          code: 'SYLLABUS_INCOMPLETE',
          details: [
            'COURSE_DESCRIPTION_EMPTY',
            'OBJECTIVES_EMPTY',
            'ASSESSMENT_FORMULA_EMPTY',
          ],
        },
        {
          courseId: courses[2].id,
          courseCode: courses[2].courseCode,
          code: 'SYLLABUS_INCOMPLETE',
          details: ['COURSE_DESCRIPTION_EMPTY', 'ASSESSMENT_FORMULA_EMPTY'],
        },
      ]);

      const blocked = await admin
        .post(`/api/programs/${programId}/versions/${versionId}/release`)
        .set(CSRF)
        .send({
          decisionNumber: 'QD-INC',
          signedDate: '2026-10-01',
          effectiveSemesterId: semester.id,
          cohortIds: [],
        })
        .expect(409);
      expect(blocked.body.code).toBe('SYLLABUS_INCOMPLETE');
      expect(
        (await prisma.syllabus.findUniqueOrThrow({ where: { id: empty.id } }))
          .status,
      ).toBe('DRAFT');
      expect(
        (await prisma.syllabus.findUniqueOrThrow({ where: { id: half.id } }))
          .status,
      ).toBe('DRAFT');
    });

    it('reports an unreachable elective minimum as an Error and freezes the group on release', async () => {
      const { frame, readyId, semester } = await draftWithFirstSyllabus(1);
      const { programId, versionId } = frame;
      const group = await admin
        .post(`/api/program-versions/${versionId}/elective-groups`)
        .set(CSRF)
        .send({ groupCode: 'TC9', groupName: 'Không đạt nổi', minCourses: 4 })
        .expect(201);
      const check = await admin
        .get(`/api/programs/${programId}/versions/${versionId}/release-check`)
        .expect(200);
      expect(check.body).toMatchObject({
        versionId,
        canRelease: false,
        consistencyIssues: [
          {
            code: 'GROUP_MINIMUM_UNREACHABLE',
            severity: 'ERROR',
            groupId: group.body.id,
            message: expect.stringContaining('TC9'),
          },
          ...creditAndSemesterWarnings,
        ],
        syllabusIssues: [],
      });

      const blocked = await admin
        .post(`/api/programs/${programId}/versions/${versionId}/release`)
        .set(CSRF)
        .send({
          decisionNumber: 'QD-GRP',
          signedDate: '2026-10-01',
          effectiveSemesterId: semester.id,
          cohortIds: [],
        })
        .expect(409);
      expect(blocked.body.code).toBe('CONSISTENCY_FAILED');
      await admin
        .delete(`/api/elective-groups/${group.body.id}`)
        .set(CSRF)
        .expect(204);
      await expectAdvisoryRelease(frame, semester.id, [readyId]);
    });

    it('refuses a missing start date, unknown semester or cohort, R3, and a second release', async () => {
      const { programId, versionId, courses } = await draft(1);
      const semester = await createSemester(app, -5);
      const undated = await createSemester(app, null);
      const noStart = await postRelease(app, admin, {
        programId,
        versionId,
        semesterId: undated.id,
      }).expect(409);
      expect(noStart.body.code).toBe('SEMESTER_START_UNKNOWN');
      const unknown = await postRelease(app, admin, {
        programId,
        versionId,
        semesterId: 'no-such-semester',
      }).expect(404);
      expect(unknown.body.code).toBe('SEMESTER_NOT_FOUND');
      const noCohort = await postRelease(app, admin, {
        programId,
        versionId,
        semesterId: semester.id,
        cohortIds: ['no-such-cohort'],
      }).expect(404);
      expect(noCohort.body.code).toBe('COHORT_NOT_FOUND');
      await postRelease(app, director, {
        programId,
        versionId,
        semesterId: semester.id,
      }).expect(403);

      await releaseViaApi(app, admin, {
        programId,
        versionId,
        semesterId: semester.id,
        prepareSyllabi: false,
      });
      const again = await postRelease(app, admin, {
        programId,
        versionId,
        semesterId: semester.id,
      }).expect(409);
      expect(again.body.code).toBe('ALREADY_RELEASED');
      expect(courses).toHaveLength(1);
    });

    it('lets exactly one of two parallel releases win', async () => {
      const { programId, versionId } = await draft(1);
      const semester = await createSemester(app, -5);

      const results = await Promise.all([
        postRelease(app, admin, {
          programId,
          versionId,
          semesterId: semester.id,
        }),
        postRelease(app, admin, {
          programId,
          versionId,
          semesterId: semester.id,
        }),
      ]);

      expect(
        results.map((result) => result.status).sort((a, b) => a - b),
      ).toEqual([201, 409]);
      expect(
        await prisma.programVersion.count({
          where: { programId, status: 'ACTIVE' },
        }),
      ).toBe(1);
    });

    it('keeps the pin of a row on the revision it was released with when a new revision is published later', async () => {
      const { programId, versionId, courses } = await draft(1);
      await releaseViaApi(app, admin, {
        programId,
        versionId,
        prepareSyllabi: false,
      });
      const first = await prisma.syllabus.findFirstOrThrow({
        where: { courseId: courses[0].id },
      });
      // A later revision for the course: older one becomes Historical, but the row still reads revision 1.
      await prisma.syllabus.update({
        where: { id: first.id },
        data: { status: 'HISTORICAL' },
      });
      const second = await prisma.syllabus.create({
        data: {
          courseId: courses[0].id,
          revisionNumber: 2,
          status: 'PUBLISHED',
          publishedAt: new Date(),
          objectives: '<p>Bản 2</p>',
          previousVersionId: first.id,
        },
      });

      const pinned = await detail(admin, programId, versionId);
      expect(pinned.rows[0].syllabus).toMatchObject({
        id: first.id,
        revisionNumber: 1,
        status: 'HISTORICAL',
      });
      const view = await admin
        .get(`/api/courses/${courses[0].id}/syllabus?versionId=${versionId}`)
        .expect(200);
      expect(view.body.published).toMatchObject({
        id: first.id,
        status: 'HISTORICAL',
      });
      expect(view.body.version).toMatchObject({
        id: versionId,
        versionNumber: '1.0',
      });
      const current = await admin
        .get(`/api/courses/${courses[0].id}/syllabus`)
        .expect(200);
      expect(current.body.published.id).toBe(second.id);
      await admin
        .get(`/api/courses/${courses[0].id}/syllabus?versionId=nope`)
        .expect(404);
    });

    it('keeps CLO links on the published revision the row maps (never a Draft CLO)', async () => {
      const { programId, versionId, courses } = await draft(1);
      const plo = await createPlo(admin, versionId, 'PLO1');
      const item = (await readCurriculum(admin, versionId)).items[0];
      await setPloWeight(admin, item.id, plo.id, '1');
      const syllabus = await admin
        .get(`/api/courses/${courses[0].id}/syllabus`)
        .expect(200);
      const clo = await admin
        .post(`/api/syllabi/${syllabus.body.draft.id}/clos`)
        .set(CSRF)
        .send({ cloCode: 'CLO1', description: 'Mô tả' })
        .expect(201);
      await admin
        .put(`/api/curriculum-items/${item.id}/clo-plo-links`)
        .set(CSRF)
        .send({ links: [{ cloId: clo.body.id, ploId: plo.id }] })
        .expect(200);
      await makeSyllabusReady(admin, courses[0].id);

      await releaseViaApi(app, admin, {
        programId,
        versionId,
        prepareSyllabi: false,
      });

      const link = await prisma.cLOPLOMapping.findFirstOrThrow({
        where: { curriculumItemId: item.id },
        include: { clo: { include: { syllabus: true } } },
      });
      expect(link.clo.syllabus.status).toBe('PUBLISHED');
      const matrix = await admin
        .get(`/api/curriculum-items/${item.id}/clo-plo-matrix`)
        .expect(200);
      expect(matrix.body.links).toEqual([
        { cloId: clo.body.id, ploId: plo.id },
      ]);
    });
  });

  describe('a released version is read-only whatever its status (D17, US-074 AC1)', () => {
    it('refuses every writer on a Pending and on an Active version', async () => {
      for (const start of [90, -5]) {
        const { programId, versionId, courses } = await draft(1);
        const plo = await createPlo(admin, versionId, 'PLO1');
        const item = (await readCurriculum(admin, versionId)).items[0];
        const released = await releaseViaApi(app, admin, {
          programId,
          versionId,
          semesterId: (await createSemester(app, start)).id,
        });
        expect(released.status).toBe(start > 0 ? 'PENDING' : 'ACTIVE');
        const other = await createCourse(app, {
          courseCode: `REL_X${start}${counter}`,
        });

        const codes: [string, number, string][] = [];
        const expectRefused = async (
          label: string,
          call: Promise<request.Response>,
        ) => {
          const response = await call;
          codes.push([label, response.status, response.body.code]);
        };
        await expectRefused(
          'add row',
          admin
            .post(`/api/program-versions/${versionId}/curriculum-items`)
            .set(CSRF)
            .send({
              courseId: other.id,
              plannedSemester: 1,
              isElective: false,
            }),
        );
        await expectRefused(
          'delete row',
          admin.delete(`/api/curriculum-items/${item.id}`).set(CSRF),
        );
        await expectRefused(
          'add PLO',
          admin
            .post(`/api/program-versions/${versionId}/plos`)
            .set(CSRF)
            .send({ ploCode: 'PLO2', description: 'x' }),
        );
        await expectRefused(
          'weight',
          admin
            .put(`/api/curriculum-items/${item.id}/plo-weights/${plo.id}`)
            .set(CSRF)
            .send({ weight: '0.5' }),
        );
        await expectRefused(
          'accept mismatch',
          admin
            .put(
              `/api/program-versions/${versionId}/credit-mismatch-acceptance`,
            )
            .set(CSRF)
            .send({ reason: 'x', compulsoryGap: '0', electiveGap: '0' }),
        );
        await expectRefused(
          'version info',
          admin
            .patch(`/api/program-versions/${versionId}/info`)
            .set(CSRF)
            .send({ programName: 'Đổi tên' }),
        );
        await expectRefused(
          'program info',
          admin
            .patch(`/api/programs/${programId}`)
            .set(CSRF)
            .send({ programName: 'Đổi' }),
        );
        const syllabus = (
          await admin.get(`/api/courses/${courses[0].id}/syllabus`).expect(200)
        ).body;
        await expectRefused(
          'syllabus body',
          admin
            .patch(`/api/syllabi/${syllabus.published.id}`)
            .set(CSRF)
            .send({ objectives: '<p>Sửa</p>' }),
        );
        await expectRefused(
          'CLO',
          admin
            .post(`/api/syllabi/${syllabus.published.id}/clos`)
            .set(CSRF)
            .send({ cloCode: 'CLO9', description: 'x' }),
        );

        expect(
          codes.map(([label, status]) => [
            label,
            status >= 400 && status < 500,
          ]),
        ).toEqual(codes.map(([label]) => [label, true]));
        expect(codes.map(([, , code]) => code)).toEqual([
          'VERSION_NOT_EDITABLE',
          'VERSION_NOT_EDITABLE',
          'VERSION_NOT_EDITABLE',
          'VERSION_NOT_EDITABLE',
          'VERSION_NOT_EDITABLE',
          'PROGRAM_VERSION_NOT_EDITABLE',
          'CHANGE_REQUEST_REQUIRED',
          'CHANGE_REQUEST_REQUIRED',
          'CHANGE_REQUEST_REQUIRED',
        ]);
      }
    });

    it('sends a released course through a request and refuses to cancel it (F-04)', async () => {
      const { programId, versionId, courses } = await draft(1);
      await releaseViaApi(app, admin, { programId, versionId });

      const edit = await admin
        .patch(`/api/courses/${courses[0].id}`)
        .set(CSRF)
        .send({ courseName: 'Tên sau ban hành' })
        .expect(409);
      expect(edit.body.code).toBe('CHANGE_REQUEST_REQUIRED');
      const cancel = await admin
        .post(`/api/courses/${courses[0].id}/cancel`)
        .set(CSRF)
        .expect(409);
      expect(cancel.body.code).toBe('COURSE_IN_USE');
    });
  });

  describe('history and the read-only detail (MH-46, MH-47)', () => {
    it('lists the issued versions for R1 and the scoped R2 (the Draft too, before release) and refuses a student of another unit', async () => {
      const { programId, versionId } = await draft(1);
      const listBefore = await viewer
        .get(`/api/programs/${programId}/versions`)
        .expect(200);
      expect(
        listBefore.body.versions.map((row: { status: string }) => row.status),
      ).toEqual(['DRAFT']);
      // A student scoped to another unit has no program.view over this program.
      await student.get(`/api/programs/${programId}/versions`).expect(403);

      await releaseViaApi(app, admin, { programId, versionId });
      for (const agent of [admin, viewer]) {
        const list = await agent
          .get(`/api/programs/${programId}/versions`)
          .expect(200);
        expect(list.body.versions).toEqual([
          expect.objectContaining({
            id: versionId,
            versionNumber: '1.0',
            status: 'ACTIVE',
          }),
        ]);
      }
      const read = await detail(viewer, programId, versionId);
      expect(read).toMatchObject({
        programCode: `REL${counter}`,
        canCorrect: false,
        isCorrectionDraft: false,
        publishedBy: { fullName: 'reladmin' },
      });
      expect((await detail(admin, programId, versionId)).canCorrect).toBe(true);
    });

    it("hides a plain Draft from the detail and answers 404 for another program's version", async () => {
      const a = await draft(1);
      const b = await draft(1);

      await detail(admin, a.programId, a.versionId, 404);
      await detail(admin, a.programId, b.versionId, 404);
      await detail(admin, 'no-such-program', a.versionId, 404);
    });

    it('is closed to someone without program.view over the program', async () => {
      const { programId, versionId } = await draft(1);
      await releaseViaApi(app, admin, { programId, versionId });
      const outsider = await loginAgent(
        app,
        await createAccount(app, 'reloutsider'),
      );

      await outsider.get(`/api/programs/${programId}/versions`).expect(403);
      await outsider
        .get(`/api/programs/${programId}/versions/${versionId}`)
        .expect(403);
    });
  });

  it('keeps an existing cohort timeline when an earlier bulk preview is submitted, still allowing explicit assignment', async () => {
    const cohort = await createCohort(app, 'K-REL-STALE');
    const first = await createSemester(app, -100);
    const later = await createSemester(app, -20);
    const { programId, versionId } = await draft(1);
    await releaseViaApi(app, admin, {
      programId,
      versionId,
      semesterId: first.id,
    });
    const base = `/api/cohorts/${cohort.id}`;
    const preview = () => admin.get(`${base}/active-programs`).expect(200);
    expect((await preview()).body).toContainEqual(
      expect.objectContaining({
        programId,
        activeVersionId: versionId,
        alreadyAssigned: false,
      }),
    );
    const old = await prisma.programVersion.create({
      data: {
        programId,
        programName: 'Historical program',
        majorCode: 'REL',
        majorName: 'REL',
        semesterCount: 8,
        totalCredits: 3,
        compulsoryCredits: 3,
        electiveCredits: 0,
        status: 'HISTORICAL',
        versionNumber: '0.9',
        effectiveSemesterId: first.id,
        publishedAt: new Date(),
      },
    });
    await prisma.cohortVersion.create({
      data: {
        cohortId: cohort.id,
        programVersionId: old.id,
        fromSemesterId: first.id,
      },
    });
    expect((await preview()).body).toContainEqual(
      expect.objectContaining({
        programId,
        alreadyAssigned: true,
        assignedVersionNumber: '0.9',
      }),
    );
    const result = await admin
      .post(`${base}/bulk-assign`)
      .set(CSRF)
      .send({ versionIds: [versionId], fromSemesterId: later.id })
      .expect(201);
    expect(result.body).toEqual({ assigned: 0, skipped: 1 });
    const schedule = `/api/programs/${programId}/cohort-versions`;
    const before = await admin.get(schedule).expect(200);
    expect(before.body.assignments).toHaveLength(1);
    const manual = await admin
      .post(schedule)
      .set(CSRF)
      .send({
        cohortIds: [cohort.id],
        programVersionId: versionId,
        fromSemesterId: later.id,
        expectedRevision: before.body.revision,
      })
      .expect(201);
    expect(manual.body.assignments).toHaveLength(2);
  });

  it('keeps a disabled pair and its audit trail intact across bulk submissions until explicitly restored', async () => {
    const cohort = await createCohort(app, 'K-REL-DISABLED');
    const first = await createSemester(app, -100);
    const later = await createSemester(app, -20);
    const { programId, versionId } = await draft(1);
    await releaseViaApi(app, admin, {
      programId,
      versionId,
      semesterId: first.id,
      cohortIds: [cohort.id],
    });
    const other = await draft(1);
    await releaseViaApi(app, admin, {
      programId: other.programId,
      versionId: other.versionId,
      semesterId: first.id,
    });
    const schedule = `/api/programs/${programId}/cohort-versions`;
    const original = (await admin.get(schedule).expect(200)).body;
    expect(original.assignments).toHaveLength(1);
    const id = original.assignments[0].id;
    const changeStatus = (disabled: boolean, expectedRevision: string) =>
      admin
        .patch(`${schedule}/${id}/status`)
        .set(CSRF)
        .send({ disabled, expectedRevision })
        .expect(200);
    const disabled = (await changeStatus(true, original.revision)).body;
    const readAssignment = () =>
      prisma.cohortVersion.findUniqueOrThrow({
        where: { id },
        include: { events: true },
      });
    const before = await readAssignment();
    expect(before).toMatchObject({
      disabledAt: expect.any(Date),
      statusRevision: 1,
      events: [{ action: 'DISABLE', revision: 1 }],
    });

    const base = `/api/cohorts/${cohort.id}`;
    const preview = await admin.get(`${base}/active-programs`).expect(200);
    expect(preview.body).toContainEqual(
      expect.objectContaining({
        programId,
        activeVersionId: versionId,
        alreadyAssigned: false,
        assignmentDisabled: true,
        assignedVersionNumber: null,
        appliedIntakeYears: [],
      }),
    );
    const submit = (fromSemesterId: string, versionIds: string[]) =>
      admin
        .post(`${base}/bulk-assign`)
        .set(CSRF)
        .send({ fromSemesterId, versionIds })
        .expect(201);
    expect((await submit(first.id, [versionId, other.versionId])).body).toEqual(
      {
        assigned: 1,
        skipped: 1,
      },
    );
    expect(await readAssignment()).toEqual(before);
    expect((await submit(later.id, [versionId])).body).toEqual({
      assigned: 0,
      skipped: 1,
    });
    expect(await readAssignment()).toEqual(before);
    expect((await admin.get(schedule).expect(200)).body).toEqual(disabled);

    const restored = await changeStatus(false, disabled.revision);
    expect(restored.body.assignments).toEqual(original.assignments);
    expect((await readAssignment()).statusRevision).toBe(2);
  });

  it('rejects a school-wide 824-row selection and accepts exactly 300 programs atomically', async () => {
    const cohort = await createCohort(app, 'K-REL-LARGE');
    const semester = await createSemester(app, -30);
    const faculty = await prisma.orgUnit.findUniqueOrThrow({
      where: { unitCode: 'KHOA_CNTT' },
    });
    const programs = await prisma.program.createManyAndReturn({
      data: Array.from({ length: 300 }, (_, index) => ({
        programCode: `BULK-${index}`,
        facultyId: faculty.id,
        degreeLevel: 'BACHELOR' as const,
      })),
      select: { id: true },
    });
    const versions = await prisma.programVersion.createManyAndReturn({
      data: programs.map(({ id }) => ({
        programId: id,
        programName: 'Bulk program',
        majorCode: 'REL',
        majorName: 'REL',
        semesterCount: 8,
        totalCredits: 3,
        compulsoryCredits: 3,
        electiveCredits: 0,
        status: 'ACTIVE' as const,
        versionNumber: '1.0',
        effectiveSemesterId: semester.id,
        publishedAt: new Date(),
      })),
      select: { id: true },
    });
    const ids = versions.map(({ id }) => id);
    const send = (versionIds: string[]) =>
      admin
        .post(`/api/cohorts/${cohort.id}/bulk-assign`)
        .set(CSRF)
        .send({ fromSemesterId: semester.id, versionIds });
    for (const size of [301, 824]) {
      const rejected = await send([
        ...ids,
        ...Array.from({ length: size - 300 }, (_, i) => `extra-${i}`),
      ]).expect(400);
      expect(rejected.body.code).toBe('VALIDATION_FAILED');
    }
    const count = () =>
      prisma.cohortVersion.count({ where: { cohortId: cohort.id } });
    expect(await count()).toBe(0);
    expect((await send(ids).expect(201)).body).toEqual({
      assigned: 300,
      skipped: 0,
    });
    expect((await send(ids).expect(201)).body).toEqual({
      assigned: 0,
      skipped: 300,
    });
    expect(await count()).toBe(300);
  });

  it('keeps the program list and its current version unaffected by a release in another program', async () => {
    const a = await draft(1);
    const b = await draft(1);
    await releaseViaApi(app, admin, {
      programId: a.programId,
      versionId: a.versionId,
    });

    const other = await admin.get(`/api/programs/${b.programId}`).expect(200);
    expect(other.body.currentVersion).toMatchObject({
      status: 'DRAFT',
      versionNumber: null,
    });
    expect(isoDay(0)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

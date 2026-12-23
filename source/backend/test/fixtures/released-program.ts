import type { NestExpressApplication } from '@nestjs/platform-express';
import type request from 'supertest';
import { seedAccessControl } from '../../prisma/seed-data/seed-access-control.js';
import { PrismaService } from '../../src/shared/prisma/prisma.service.js';
import {
  startPostgres,
  startRedis,
  type TestPostgres,
  type TestRedis,
} from '../containers.js';
import { createTestApp } from '../test-app.js';
import { setAppEnv } from '../test-env.js';
import { createAccount, loginAgent } from './accounts.js';
import { createCourse } from './courses.js';
import { addCurriculumItem } from './curriculum.js';
import { createProgram } from './programs.js';
import {
  createCohort,
  createSemester,
  makeSyllabusReady,
  releaseViaApi,
} from './releases.js';

const CSRF = { 'X-Requested-With': 'XMLHttpRequest' };
type Agent = ReturnType<typeof request.agent>;

export interface ReleasedProgramHarness {
  readonly app: NestExpressApplication;
  readonly prisma: PrismaService;
  readonly office: Agent;
}

export function releasedProgramHarness(): ReleasedProgramHarness {
  let postgres: TestPostgres;
  let redis: TestRedis;
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let office: Agent;

  beforeAll(async () => {
    [postgres, redis] = await Promise.all([
      startPostgres({ vietnameseCollation: true }),
      startRedis(),
    ]);
    setAppEnv(postgres, redis);
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await seedAccessControl(prisma);
    office = await loginAgent(app, await createAccount(app, 'r1office', 'R1'));
  });

  afterAll(async () => {
    await app?.close();
    await Promise.all([postgres?.stop(), redis?.stop()]);
  });

  return {
    get app() {
      return app;
    },
    get prisma() {
      return prisma;
    },
    get office() {
      return office;
    },
  };
}

let seq = 0;

export interface ReleasedProgramFixture {
  programId: string;
  programCode: string;
  versionId: string;
  versionNumber: string;
  semesterId: string;
  cohortId: string;
  courseCode: string;
  courseIds: {
    mandatory: string;
    conditional: string;
    electiveA: string;
    electiveB: string;
  };
}

export async function seedReleasedProgramFixture(
  app: NestExpressApplication,
  office: Agent,
  electiveRule: { minCredits?: string | null; minCourses?: number | null } = {
    minCredits: '6',
    minCourses: null,
  },
): Promise<ReleasedProgramFixture> {
  seq += 1;
  const tag = `RP${seq}`;
  const prisma = app.get(PrismaService);
  const program = await createProgram(app, {
    programCode: `${tag}-CTDT`,
  });
  const versionId = program.versions[0].id;
  await prisma.programVersion.update({
    where: { id: versionId },
    data: {
      programName: `Chương trình mẫu ${tag}`,
      totalCredits: '9',
      compulsoryCredits: '3',
      electiveCredits: '6',
    },
  });
  const mandatory = await createCourse(app, {
    courseCode: `${tag}-BB1`,
    credits: '3',
  });
  const conditional = await createCourse(app, {
    courseCode: `${tag}-DK1`,
    credits: '0',
    courseType: 'CONDITIONAL',
  });
  const electiveA = await createCourse(app, {
    courseCode: `${tag}-TC1`,
    credits: '3',
  });
  const electiveB = await createCourse(app, {
    courseCode: `${tag}-TC2`,
    credits: '3',
  });

  const groupRes = await office
    .post(`/api/program-versions/${versionId}/elective-groups`)
    .set(CSRF)
    .send({
      groupCode: 'TC',
      groupName: 'Nhóm tự chọn',
      minCredits: electiveRule.minCredits ?? null,
      minCourses: electiveRule.minCourses ?? null,
    })
    .expect(201);
  const groupId = groupRes.body.id as string;

  await addCurriculumItem(office, versionId, {
    courseId: mandatory.id,
    plannedSemester: 1,
    isElective: false,
  });
  await addCurriculumItem(office, versionId, {
    courseId: conditional.id,
    plannedSemester: 1,
    isElective: false,
  });
  const itemA = await addCurriculumItem(office, versionId, {
    courseId: electiveA.id,
    plannedSemester: 1,
    isElective: true,
  });
  const itemB = await addCurriculumItem(office, versionId, {
    courseId: electiveB.id,
    plannedSemester: 1,
    isElective: true,
  });
  await prisma.curriculumItem.updateMany({
    where: { id: { in: [itemA.id, itemB.id] } },
    data: { electiveGroupId: groupId },
  });

  await makeSyllabusReady(office, mandatory.id);

  const semester = await createSemester(app, -30, `${tag}-HK`);
  const cohort = await createCohort(app, `K-${tag}`);
  const released = await releaseViaApi(app, office, {
    programId: program.id,
    versionId,
    semesterId: semester.id,
    cohortIds: [cohort.id],
  });

  return {
    programId: program.id,
    programCode: program.programCode,
    versionId: released.id,
    versionNumber: released.versionNumber!,
    semesterId: semester.id,
    cohortId: cohort.id,
    courseCode: mandatory.courseCode,
    courseIds: {
      mandatory: mandatory.id,
      conditional: conditional.id,
      electiveA: electiveA.id,
      electiveB: electiveB.id,
    },
  };
}

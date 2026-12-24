import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { seedApprovalLevels } from '../prisma/seed-data/approval-levels.js';
import { seedAccessControl } from '../prisma/seed-data/seed-access-control.js';
import { SubjectGroupMemberRole } from '../src/generated/prisma/client.js';
import { PrismaService } from '../src/shared/prisma/prisma.service.js';
import { createAccount, loginAgent } from './fixtures/accounts.js';
import {
  decide,
  openRequest,
  publishedCourse,
  submitRequest,
} from './fixtures/change-requests.js';
import { addCurriculumItem } from './fixtures/curriculum.js';
import { assignDirector, createProgram } from './fixtures/programs.js';
import {
  createCohort,
  createSemester,
  isoDay,
  makeSyllabusReady,
  releaseViaApi,
} from './fixtures/releases.js';
import {
  addMembership,
  createSubjectGroup,
} from './fixtures/subject-groups.js';
import { startPostgres, startRedis } from './containers.js';
import type { TestPostgres, TestRedis } from './containers.js';
import { createTestApp } from './test-app.js';
import { setAppEnv } from './test-env.js';

const CSRF = { 'X-Requested-With': 'XMLHttpRequest' };

type Agent = ReturnType<typeof request.agent>;

describe('reschedule, emergency apply, BR-16 enforcement, smart restore & RBAC hardening', () => {
  let postgres: TestPostgres;
  let redis: TestRedis;
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let admin: Agent;
  let faculty: Agent;
  let memberA: Agent;
  let memberId: string;
  let coordA: Agent;
  let directorA: Agent;
  let directorAId: string;
  let r6User: Agent;
  let r6Id: string;
  let groupId: string;
  let counter = 0;
  const code = (prefix: string) => `${prefix}${(counter += 1)}`;

  beforeAll(async () => {
    [postgres, redis] = await Promise.all([
      startPostgres({ vietnameseCollation: true }),
      startRedis(),
    ]);
    setAppEnv(postgres, redis);
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await seedAccessControl(prisma);
    await seedApprovalLevels(prisma);

    groupId = (await createSubjectGroup(app, 'RS_G')).id;
    admin = await loginAgent(app, await createAccount(app, 'rsadmin', 'R1'));
    faculty = await loginAgent(
      app,
      await createAccount(app, 'rsfac', 'R2', { unitCode: 'KHOA_CNTT' }),
    );
    const memberAccount = await createAccount(app, 'rsmem');
    memberId = memberAccount.id;
    await addMembership(app, { groupId, userId: memberId });
    memberA = await loginAgent(app, memberAccount);

    const coordAccount = await createAccount(app, 'rscoord');
    for (const memberRole of [
      SubjectGroupMemberRole.MEMBER,
      SubjectGroupMemberRole.COORDINATOR,
    ]) {
      await addMembership(app, {
        groupId,
        userId: coordAccount.id,
        memberRole,
      });
    }
    coordA = await loginAgent(app, coordAccount);

    const directorAccount = await createAccount(app, 'rsdir');
    directorAId = directorAccount.id;
    directorA = await loginAgent(app, directorAccount);

    const r6Account = await createAccount(app, 'rsr6', 'R6');
    r6Id = r6Account.id;
    r6User = await loginAgent(app, r6Account);
  });

  afterAll(async () => {
    await app?.close();
    await Promise.all([postgres?.stop(), redis?.stop()]);
  });

  it('reschedules an APPROVED multi-program CR and activates urgently when pulled to a started semester', async () => {
    const cohort = await createCohort(app, code('K-RS-'));
    const pastTerm = await createSemester(app, -10);
    const futureTerm1 = await createSemester(app, 45);
    const futureTerm2 = await createSemester(app, 90);

    const course = await publishedCourse(app, admin, code('RSC'), groupId);
    const p1 = await createProgram(app, { programCode: code('RSP') });
    await assignDirector(app, { programId: p1.id, userId: directorAId });
    await addCurriculumItem(admin, p1.versions[0].id, {
      courseId: course.id,
      plannedSemester: 1,
    });
    await releaseViaApi(app, admin, {
      programId: p1.id,
      versionId: p1.versions[0].id,
      semesterId: pastTerm.id,
      cohortIds: [cohort.id],
      prepareSyllabi: false,
    });

    await prisma.courseLecturer.create({
      data: { courseId: course.id, lecturerId: memberId },
    });
    const created = await openRequest(memberA, {
      requestType: 'SYLLABUS_CONTENT',
      targetType: 'COURSE',
      targetId: course.id,
    });
    await memberA
      .patch(`/api/syllabi/${created.workspace!.copyId}`)
      .set(CSRF)
      .send({ objectives: '<p>Cập nhật nội dung kỳ tương lai</p>' })
      .expect(200);
    await submitRequest(memberA, created.id).expect(200);
    await decide(coordA, created.id, 'approve').expect(200);
    await decide(directorA, created.id, 'approve').expect(200);
    await decide(faculty, created.id, 'approve').expect(200);

    // 1. Final approve for futureTerm1 -> CR is APPROVED, syllabus rev 2 is PENDING, rev 1 stays PUBLISHED
    const approved = await admin
      .post(`/api/change-requests/${created.id}/final-approve`)
      .set(CSRF)
      .send({
        signedDate: isoDay(0),
        effectiveSemesterId: futureTerm1.id,
        cohortIds: [cohort.id],
      })
      .expect(200);
    expect(approved.body.status).toBe('APPROVED');
    expect(approved.body.canReschedule).toBe(true);
    const pendingVersionId = approved.body.release.versions[0].id as string;

    const sylBefore = await admin
      .get(`/api/courses/${course.id}/syllabus`)
      .expect(200);
    expect(sylBefore.body.published.revisionNumber).toBe(1);
    expect(sylBefore.body.pendingRevisions).toHaveLength(1);
    expect(sylBefore.body.pendingRevisions[0].revisionNumber).toBe(2);

    // 2. Reschedule APPROVED CR from futureTerm1 -> futureTerm2 (moves PENDING version, PENDING syllabus & cohort row)
    const moved = await admin
      .patch(`/api/change-requests/${created.id}/effective-semester`)
      .set(CSRF)
      .send({
        effectiveSemesterId: futureTerm2.id,
        reason: 'Dời sang học kỳ kế tiếp theo kế hoạch đào tạo.',
        moveCohorts: true,
      })
      .expect(200);
    expect(moved.body.status).toBe('APPROVED');
    expect(moved.body.effectiveSemester.id).toBe(futureTerm2.id);

    const movedVersion = await prisma.programVersion.findUniqueOrThrow({
      where: { id: pendingVersionId },
    });
    expect(movedVersion.effectiveSemesterId).toBe(futureTerm2.id);
    expect(movedVersion.status).toBe('PENDING');

    const movedCohort = await prisma.cohortVersion.findFirstOrThrow({
      where: { programVersionId: pendingVersionId, disabledAt: null },
    });
    expect(movedCohort.fromSemesterId).toBe(futureTerm2.id);

    // 3. Emergency apply: pull PENDING version to a started semester (pastTerm2) -> activates immediately!
    const startedTerm = await createSemester(app, -2);
    // Without allowPastSemester -> blocked (409)
    await admin
      .patch(
        `/api/programs/${p1.id}/versions/${pendingVersionId}/effective-semester`,
      )
      .set(CSRF)
      .send({
        effectiveSemesterId: startedTerm.id,
        reason: 'Thiếu xác nhận áp dụng khẩn cấp.',
      })
      .expect(409);

    // With allowPastSemester: true -> immediately ACTIVE + syllabus PUBLISHED + CR EFFECTIVE!
    const urgent = await admin
      .patch(
        `/api/programs/${p1.id}/versions/${pendingVersionId}/effective-semester`,
      )
      .set(CSRF)
      .send({
        effectiveSemesterId: startedTerm.id,
        reason: 'Áp dụng khẩn cấp theo chỉ đạo Ban Giám hiệu.',
        allowPastSemester: true,
        moveCohorts: true,
      })
      .expect(200);
    expect(urgent.body.status).toBe('ACTIVE');

    const crAfter = await prisma.changeRequest.findUniqueOrThrow({
      where: { id: created.id },
    });
    expect(crAfter.status).toBe('EFFECTIVE');

    const sylAfter = await admin
      .get(`/api/courses/${course.id}/syllabus`)
      .expect(200);
    expect(sylAfter.body.published.revisionNumber).toBe(2);
    expect(sylAfter.body.pendingRevisions).toHaveLength(0);
  });

  it('blocks BR-16 bypass when SYLLABUS_CONTENT modifies grading formula on final-approve and reschedule', async () => {
    const pastTerm = await createSemester(app, -5);
    const futureTerm = await createSemester(app, 60);
    const course = await publishedCourse(app, admin, code('RSG'), groupId);
    const p1 = await createProgram(app, { programCode: code('RSGP') });
    await assignDirector(app, { programId: p1.id, userId: directorAId });
    await addCurriculumItem(admin, p1.versions[0].id, {
      courseId: course.id,
      plannedSemester: 1,
    });
    await releaseViaApi(app, admin, {
      programId: p1.id,
      versionId: p1.versions[0].id,
      semesterId: pastTerm.id,
      prepareSyllabi: false,
    });

    await prisma.courseLecturer.create({
      data: { courseId: course.id, lecturerId: memberId },
    });
    const created = await openRequest(memberA, {
      requestType: 'SYLLABUS_CONTENT',
      targetType: 'COURSE',
      targetId: course.id,
    });
    const copyId = created.workspace!.copyId;
    // Private draft working copy must NOT be readable by unrelated R1 before submission!
    await admin
      .get(`/api/courses/${course.id}/syllabus?requestId=${created.id}`)
      .expect(404);
    const copySyl = (
      await memberA
        .get(`/api/courses/${course.id}/syllabus?requestId=${created.id}`)
        .expect(200)
    ).body.draft;
    await memberA
      .put(`/api/syllabi/${copyId}/grading-formula`)
      .set(CSRF)
      .send({
        expectedUpdatedAt: copySyl.updatedAt,
        failingScore: '4',
        components: [
          {
            componentCode: 'QT',
            componentName: 'Quá trình',
            weight: '40',
            isConditional: false,
          },
          {
            componentCode: 'CK',
            componentName: 'Cuối kỳ',
            weight: '60',
            isConditional: false,
          },
        ],
      })
      .expect(200);
    await submitRequest(memberA, created.id).expect(200);
    await decide(coordA, created.id, 'approve').expect(200);
    await decide(directorA, created.id, 'approve').expect(200);
    await decide(faculty, created.id, 'approve').expect(200);

    // Preview must report canAllowPastSemester = false & hasGradingChanges = true
    const prev = await admin
      .get(`/api/change-requests/${created.id}/final-approval`)
      .expect(200);
    expect(prev.body.canAllowPastSemester).toBe(false);
    expect(prev.body.hasGradingChanges).toBe(true);

    // Final-approve into started semester EVEN WITH allowPastSemester=true MUST BE REFUSED (BR-16)
    const blockedApprove = await admin
      .post(`/api/change-requests/${created.id}/final-approve`)
      .set(CSRF)
      .send({
        signedDate: isoDay(0),
        effectiveSemesterId: pastTerm.id,
        allowPastSemester: true,
      })
      .expect(409);
    expect(blockedApprove.body.code).toBe('SEMESTER_ALREADY_STARTED');

    // Approve for futureTerm succeeds -> then rescheduling to started semester MUST ALSO BE REFUSED (BR-16)
    await admin
      .post(`/api/change-requests/${created.id}/final-approve`)
      .set(CSRF)
      .send({
        signedDate: isoDay(0),
        effectiveSemesterId: futureTerm.id,
      })
      .expect(200);

    const blockedReschedule = await admin
      .patch(`/api/change-requests/${created.id}/effective-semester`)
      .set(CSRF)
      .send({
        effectiveSemesterId: pastTerm.id,
        reason: 'Cố gắng áp dụng hồi tố công thức điểm.',
        allowPastSemester: true,
      })
      .expect(409);
    expect(blockedReschedule.body.code).toBe('SEMESTER_ALREADY_STARTED');
  });

  it('restores a disabled cohort assignment onto the latest correction when useLatestCorrection=true', async () => {
    const cohort = await createCohort(app, code('K-RESTORE-'));
    const term = await createSemester(app, -20);
    const course = await publishedCourse(app, admin, code('RSR'), groupId);
    const p = await createProgram(app, { programCode: code('RSRP') });
    await addCurriculumItem(admin, p.versions[0].id, {
      courseId: course.id,
      plannedSemester: 1,
    });
    await makeSyllabusReady(admin, course.id);
    const v1 = await releaseViaApi(app, admin, {
      programId: p.id,
      versionId: p.versions[0].id,
      semesterId: term.id,
      cohortIds: [cohort.id],
      prepareSyllabi: false,
    });

    // Disable cohort assignment on v1.0
    const list1 = await admin
      .get(`/api/programs/${p.id}/cohort-versions`)
      .expect(200);
    const assignment = list1.body.assignments[0];
    await admin
      .patch(`/api/programs/${p.id}/cohort-versions/${assignment.id}/status`)
      .set(CSRF)
      .send({ disabled: true, expectedRevision: list1.body.revision })
      .expect(200);

    // Issue correction v1.1 (disabled row still points to v1.0)
    const corDraft = await admin
      .post(`/api/programs/${p.id}/versions/${v1.id}/corrections`)
      .set(CSRF)
      .expect(201);
    const v11 = await admin
      .post(
        `/api/programs/${p.id}/versions/${v1.id}/corrections/${corDraft.body.id}/issue`,
      )
      .set(CSRF)
      .send({ reason: 'Đính chính sai sót kỹ thuật.', moveCohorts: true })
      .expect(201);

    const list2 = await admin
      .get(`/api/programs/${p.id}/cohort-versions`)
      .expect(200);
    expect(list2.body.assignments[0].supersededByVersion).toMatchObject({
      id: v11.body.id,
      versionNumber: '1.1',
    });

    // Restore with useLatestCorrection=true -> row automatically points to v1.1!
    const restored = await admin
      .patch(`/api/programs/${p.id}/cohort-versions/${assignment.id}/status`)
      .set(CSRF)
      .send({
        disabled: false,
        expectedRevision: list2.body.revision,
        useLatestCorrection: true,
      })
      .expect(200);
    expect(restored.body.assignments[0].disabledAt).toBeNull();
    expect(restored.body.assignments[0].version.id).toBe(v11.body.id);
  });

  it('blocks R6 from reading org-unit personnel and receiving approval delegations', async () => {
    const unit = await prisma.orgUnit.findFirstOrThrow({
      where: { unitCode: 'KHOA_CNTT' },
    });
    await r6User.get(`/api/org-units/${unit.id}/personnel`).expect(403);

    const refusedGrant = await coordA
      .post('/api/approval-delegations')
      .set(CSRF)
      .send({
        delegateId: r6Id,
        validFrom: isoDay(0),
        validTo: isoDay(5),
      })
      .expect(409);
    expect(refusedGrant.body.code).toBe('DELEGATION_RECIPIENT_INELIGIBLE');
  });
});

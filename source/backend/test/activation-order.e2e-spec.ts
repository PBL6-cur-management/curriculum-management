import type { NestExpressApplication } from '@nestjs/platform-express';
import { vi } from 'vitest';
import { seedAccessControl } from '../prisma/seed-data/seed-access-control.js';
import { FinalApprovalApplier } from '../src/features/change-requests/final-approval.applier.js';
import { ReleaseActivationProcessor } from '../src/features/releases/release-activation.processor.js';
import { newestReleasedVersion } from '../src/shared/change-requests/released-base.js';
import { PrismaService } from '../src/shared/prisma/prisma.service.js';
import { versionCopyFields } from '../src/shared/programs/version-fields.js';
import { VersionActivator } from '../src/shared/releases/version.activator.js';
import { toIsoDay, todayDate } from '../src/shared/time/today.js';
import {
  startPostgres,
  startRedis,
  type TestPostgres,
  type TestRedis,
} from './containers.js';
import { createAccount } from './fixtures/accounts.js';
import { createCourse } from './fixtures/courses.js';
import { createProgram } from './fixtures/programs.js';
import { createSemester } from './fixtures/releases.js';
import { createTestApp } from './test-app.js';
import { setAppEnv } from './test-env.js';

describe('release precedence after a partial activation failure', () => {
  let postgres: TestPostgres;
  let redis: TestRedis;
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let createdById: string;
  let publishedById: string;

  beforeAll(async () => {
    [postgres, redis] = await Promise.all([
      startPostgres({ vietnameseCollation: true }),
      startRedis(),
    ]);
    setAppEnv(postgres, redis);
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await seedAccessControl(prisma);
    createdById = (await createAccount(app, 'ordercreator')).id;
    publishedById = (await createAccount(app, 'orderpublisher', 'R1')).id;
  });

  afterAll(async () => {
    await app?.close();
    await Promise.all([postgres?.stop(), redis?.stop()]);
  });

  it.each(['immediate', 'scheduled', 'syllabus'] as const)(
    'updates the program major only on activation (%s)',
    async (scenario) => {
      const immediate = scenario === 'immediate';
      const semester = await createSemester(app, immediate ? 0 : 7);
      const due = semester.startDate!;
      const program = await createProgram(app, {
        programCode: `MAJ-${scenario}`,
        versionStatus: 'ACTIVE',
        versionNumber: '1.0',
      });
      const base = program.versions[0];
      const oldMajor = await prisma.major.upsert({
        where: { majorCode: base.majorCode },
        create: { majorCode: base.majorCode, majorName: base.majorName },
        update: {},
      });
      const newMajor = await prisma.major.create({
        data: { majorCode: program.programCode, majorName: scenario },
      });
      const where = { id: program.id };
      await prisma.program.update({ where, data: { majorId: oldMajor.id } });
      const currentMajor = async () =>
        (await prisma.program.findUniqueOrThrow({ where })).majorId;
      const request = await prisma.changeRequest.create({
        data: {
          requestCode: program.programCode,
          requestType: 'PROGRAM_INFO',
          targetType: 'PROGRAM',
          targetCode: program.programCode,
          programId: program.id,
          createdById,
          title: 'Change major',
          reason: scenario,
          status: 'APPROVED',
          origin: 'FACULTY',
          effectiveSemesterId: semester.id,
        },
      });
      await prisma.programVersion.create({
        data: {
          ...versionCopyFields(base),
          programId: program.id,
          sourceRequestId: request.id,
          baseVersionId: base.id,
          majorCode: newMajor.majorCode,
          majorName: newMajor.majorName,
        },
      });
      const today = todayDate();
      const [released] = await prisma.$transaction((tx) =>
        app.get(FinalApprovalApplier).apply(tx, request, {
          dto: {
            signedDate: toIsoDay(today),
            decisionNumber: request.requestCode,
          },
          semester: { ...semester, startDate: due },
          actorId: publishedById,
          now: new Date(),
          today,
        }),
      );
      expect(released.status).toBe(immediate ? 'ACTIVE' : 'PENDING');
      const activate = (id: string, date: Date) =>
        prisma.$transaction((tx) =>
          app.get(VersionActivator).activate(tx, id, date),
        );
      if (immediate) {
        expect(await currentMajor()).toBe(newMajor.id);
      } else {
        expect(await currentMajor()).toBe(oldMajor.id);
        expect(await activate(released.id, today)).toBe(false);
        expect(await currentMajor()).toBe(oldMajor.id);
      }
      if (scenario === 'syllabus') {
        const course = await createCourse(app, { courseCode: 'MAJ101' });
        const syllabus = await prisma.changeRequest.create({
          data: {
            requestCode: 'MAJ101',
            requestType: 'SYLLABUS_CONTENT',
            targetType: 'COURSE',
            targetCode: course.courseCode,
            courseId: course.id,
            createdById,
            title: 'Update syllabus',
            reason: scenario,
            status: 'APPROVED',
            origin: 'FACULTY',
            effectiveSemesterId: semester.id,
          },
        });
        const successor = await prisma.programVersion.create({
          data: {
            ...versionCopyFields(released),
            programId: program.id,
            previousVersionId: released.id,
            originRequestId: syllabus.id,
            status: 'PENDING',
            versionNumber: '1.2',
            effectiveSemesterId: semester.id,
            publishedAt: new Date(),
            publishedById,
          },
        });
        expect(await activate(successor.id, due)).toBe(true);
        expect(await currentMajor()).toBe(newMajor.id);
      }
      const outcomes = await Promise.all([
        activate(released.id, due),
        activate(released.id, due),
      ]);
      expect(outcomes.filter(Boolean)).toHaveLength(immediate ? 0 : 1);
      expect(await currentMajor()).toBe(newMajor.id);
      expect(
        await prisma.programVersion.findUniqueOrThrow({
          where: { id: released.id },
        }),
      ).toMatchObject({
        status: scenario === 'syllabus' ? 'HISTORICAL' : 'ACTIVE',
      });
    },
  );

  it('keeps the same-semester successor ahead of a late correction with a higher minor', async () => {
    const semester = await createSemester(app, -1);
    const program = await createProgram(app, {
      programCode: 'ORD3',
      versionStatus: 'HISTORICAL',
      versionNumber: '1.9',
    });
    const original = program.versions[0];
    expect(await newestReleasedVersion(prisma, program.id)).toBeNull();
    const fields = {
      ...versionCopyFields(original),
      programId: program.id,
      previousVersionId: original.id,
      effectiveSemesterId: semester.id,
      publishedAt: new Date(),
      publishedById,
      status: 'PENDING' as const,
    };
    const successor = await prisma.programVersion.create({
      data: { ...fields, versionNumber: '1.10' },
    });
    const correction = await prisma.programVersion.create({
      data: {
        ...fields,
        versionNumber: '1.11',
        correctionOfId: original.id,
        correctionReason: 'Late correction',
      },
    });
    expect(await app.get(ReleaseActivationProcessor).reconcile()).toBe(2);
    expect(
      await prisma.programVersion.findUniqueOrThrow({
        where: { id: correction.id },
      }),
    ).toMatchObject({ status: 'HISTORICAL' });
    expect(await newestReleasedVersion(prisma, program.id)).toMatchObject({
      id: successor.id,
      status: 'ACTIVE',
    });
  });

  it.each([true, false])(
    'keeps 3.0 active and closes 2.0 once (same semester = %s)',
    async (same) => {
      const first = await createSemester(app, -2);
      const last = same ? first : await createSemester(app, -1);
      const program = await createProgram(app, {
        programCode: same ? 'ORD1' : 'ORD2',
        versionStatus: 'ACTIVE',
        versionNumber: '1.0',
      });
      const base = program.versions[0];
      const request = await prisma.changeRequest.create({
        data: {
          requestCode: program.programCode,
          requestType: 'CURRICULUM',
          targetType: 'PROGRAM',
          targetCode: program.programCode,
          programId: program.id,
          createdById,
          title: 'Activation order',
          reason: 'Retry',
          status: 'APPROVED',
          origin: 'FACULTY',
          effectiveSemesterId: first.id,
        },
      });
      const fields = {
        ...versionCopyFields(base),
        programId: program.id,
        publishedAt: new Date(),
        publishedById,
      };
      const older = await prisma.programVersion.create({
        data: {
          ...fields,
          status: 'PENDING',
          versionNumber: '2.0',
          previousVersionId: base.id,
          effectiveSemesterId: first.id,
          originRequestId: request.id,
        },
      });
      const newer = await prisma.programVersion.create({
        data: {
          ...fields,
          status: 'PENDING',
          versionNumber: '3.0',
          previousVersionId: older.id,
          effectiveSemesterId: last.id,
        },
      });
      const processor = app.get(ReleaseActivationProcessor);
      const failOnce = vi
        .spyOn(app.get(VersionActivator), 'activate')
        .mockRejectedValueOnce(new Error('first transaction failed'));
      try {
        await expect(processor.reconcile()).rejects.toThrow(older.id);
      } finally {
        failOnce.mockRestore();
      }
      const statuses = async () =>
        (
          await prisma.programVersion.findMany({
            where: { programId: program.id },
            orderBy: { versionNumber: 'asc' },
            select: { status: true },
          })
        ).map((row) => row.status);
      expect(await statuses()).toEqual(['HISTORICAL', 'PENDING', 'ACTIVE']);
      expect((await newestReleasedVersion(prisma, program.id))?.id).toBe(
        newer.id,
      );
      const counts = await Promise.all([
        processor.reconcile(),
        processor.reconcile(),
      ]);
      expect(counts[0] + counts[1]).toBe(1);
      expect(await statuses()).toEqual(['HISTORICAL', 'HISTORICAL', 'ACTIVE']);
      expect(await processor.reconcile()).toBe(0);
      expect(
        await prisma.changeRequest.findUniqueOrThrow({
          where: { id: request.id },
        }),
      ).toMatchObject({ status: 'EFFECTIVE' });
      expect(
        await prisma.notification.count({
          where: {
            changeRequestId: request.id,
            notificationType: 'REQUEST_EFFECTIVE',
          },
        }),
      ).toBe(1);

      await prisma.programVersion.create({
        data: {
          ...fields,
          status: 'HISTORICAL',
          versionNumber: '2.1',
          correctionOfId: older.id,
          previousVersionId: older.id,
          correctionReason: 'Correction',
          effectiveSemesterId: first.id,
        },
      });
      expect((await newestReleasedVersion(prisma, program.id))?.id).toBe(
        newer.id,
      );
    },
  );
});

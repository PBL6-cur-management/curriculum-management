import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import type { AccessContext } from '../../shared/authz/access-context.js';
import { assertSchoolWideDirect } from '../../shared/authz/edit-path.js';
import { PERMISSIONS } from '../../shared/authz/permission-codes.js';
import { AppException } from '../../shared/exception/app.exception.js';
import { PrismaService } from '../../shared/prisma/prisma.service.js';
import { programTarget } from '../../shared/programs/program-target.js';
import { AppliedProgramVersionReader } from '../../shared/releases/applied-program-version.reader.js';
import { APPLIED_VERSION_ERRORS } from '../../shared/releases/applied-version.errors.js';
import type { CohortAssignmentFact } from '../../shared/releases/applied-version.types.js';
import {
  issuedVersionFact,
  readProgramCohortSchedule,
} from '../../shared/releases/cohort-version-schedule.js';
import {
  lockPrograms,
  lockCohorts,
  lockSemester,
  RELEASE_TRANSACTION,
} from '../../shared/releases/release-locks.js';
import { RELEASE_ERRORS } from '../../shared/releases/release.errors.js';
import {
  assertCohortsExist,
  isBeforeCohortIntake,
  requireSemesterStart,
  type StartedSemester,
} from '../../shared/releases/semester-start.js';
import {
  toAppliedCohortVersionDto,
  toCohortAssignmentDto,
} from './cohort-versions.mapper.js';
import type {
  AppliedCohortVersionDto,
  AssignCohortVersionsDto,
  CohortVersionListDto,
  SetCohortVersionStatusDto,
  UpdateCohortVersionDto,
} from './dto/cohort-version.dto.js';

@Injectable()
export class CohortVersionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly appliedVersions: AppliedProgramVersionReader,
  ) {}

  list(
    programId: string,
    access: AccessContext,
  ): Promise<CohortVersionListDto> {
    assertSchoolWideDirect(access, PERMISSIONS.VERSION_ASSIGN_COHORT);
    return this.prisma.$transaction(
      async (tx) => {
        await this.authorize(tx, programId, access);
        return this.schedule(tx, programId);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  assign(
    programId: string,
    dto: AssignCohortVersionsDto,
    access: AccessContext,
  ): Promise<CohortVersionListDto> {
    assertSchoolWideDirect(access, PERMISSIONS.VERSION_ASSIGN_COHORT);
    return this.write(programId, access, dto.fromSemesterId, async (tx) => {
      const schedule = await readProgramCohortSchedule(tx, programId);
      this.assertRevision(schedule.revision, dto.expectedRevision);
      const version = await this.targetVersion(
        tx,
        programId,
        dto.programVersionId,
      );
      const semester = await requireSemesterStart(tx, dto.fromSemesterId);
      this.assertEligible(semester, version.effectiveSemester);
      await lockCohorts(tx, dto.cohortIds);
      await assertCohortsExist(tx, dto.cohortIds);
      const cohorts = await tx.cohort.findMany({
        where: { id: { in: dto.cohortIds } },
        select: { id: true, intakeYear: true },
      });
      for (const cohort of cohorts) {
        this.assertNotBeforeCohortIntake(semester, cohort.intakeYear);
      }
      for (const cohortId of dto.cohortIds) {
        const existing = schedule.assignments.find(
          (row) => row.cohort.id === cohortId && row.version.id === version.id,
        );
        if (existing)
          throw new AppException(
            existing.disabledAt
              ? APPLIED_VERSION_ERRORS.ASSIGNMENT_DISABLED
              : APPLIED_VERSION_ERRORS.COHORT_VERSION_EXISTS,
          );
        this.assertStartAvailable(schedule.assignments, cohortId, semester);
      }
      await tx.cohortVersion.createMany({
        data: dto.cohortIds.map((cohortId) => ({
          cohortId,
          programVersionId: version.id,
          fromSemesterId: semester.id,
        })),
      });
      return this.schedule(tx, programId);
    });
  }

  update(
    programId: string,
    assignmentId: string,
    dto: UpdateCohortVersionDto,
    access: AccessContext,
  ): Promise<CohortVersionListDto> {
    assertSchoolWideDirect(access, PERMISSIONS.VERSION_ASSIGN_COHORT);
    return this.write(programId, access, dto.fromSemesterId, async (tx) => {
      const schedule = await readProgramCohortSchedule(tx, programId);
      this.assertRevision(schedule.revision, dto.expectedRevision);
      const assignment = schedule.assignments.find(
        (row) => row.id === assignmentId,
      );
      if (!assignment)
        throw new AppException(APPLIED_VERSION_ERRORS.ASSIGNMENT_NOT_FOUND);
      if (assignment.disabledAt)
        throw new AppException(APPLIED_VERSION_ERRORS.ASSIGNMENT_DISABLED);
      const version = await this.targetVersion(
        tx,
        programId,
        assignment.version.id,
      );
      const semester = await requireSemesterStart(tx, dto.fromSemesterId);
      this.assertEligible(semester, version.effectiveSemester);
      await lockCohorts(tx, [assignment.cohort.id]);
      const cohort = await tx.cohort.findUniqueOrThrow({
        where: { id: assignment.cohort.id },
        select: { intakeYear: true },
      });
      this.assertNotBeforeCohortIntake(semester, cohort.intakeYear);
      if (assignment.fromSemester.id === semester.id)
        return this.toList(programId, schedule);
      this.assertStartAvailable(
        schedule.assignments.filter((row) => row.id !== assignmentId),
        assignment.cohort.id,
        semester,
      );
      await tx.cohortVersion.update({
        where: { id: assignment.id },
        data: { fromSemesterId: semester.id },
      });
      return this.schedule(tx, programId);
    });
  }

  setStatus(
    programId: string,
    assignmentId: string,
    dto: SetCohortVersionStatusDto,
    access: AccessContext,
  ): Promise<CohortVersionListDto> {
    assertSchoolWideDirect(access, PERMISSIONS.VERSION_ASSIGN_COHORT);
    return this.write(
      programId,
      access,
      { assignmentId },
      async (tx, reference) => {
        const schedule = await readProgramCohortSchedule(tx, programId);
        this.assertRevision(schedule.revision, dto.expectedRevision);
        const row = schedule.assignments.find(
          (item) => item.id === assignmentId,
        );
        if (!row)
          throw new AppException(APPLIED_VERSION_ERRORS.ASSIGNMENT_NOT_FOUND);
        if (
          row.fromSemester.id !== reference?.fromSemesterId ||
          row.statusRevision !== reference.statusRevision
        )
          throw new AppException(
            APPLIED_VERSION_ERRORS.ASSIGNMENT_STATE_CHANGED,
          );
        if (Boolean(row.disabledAt) === dto.disabled)
          return this.toList(programId, schedule);
        let version = row.version;
        if (!dto.disabled) {
          if (dto.useLatestCorrection && row.supersededByVersion) {
            version = await this.targetVersion(
              tx,
              programId,
              row.supersededByVersion.id,
            );
            if (
              schedule.assignments.some(
                (other) =>
                  other.id !== row.id &&
                  other.cohort.id === row.cohort.id &&
                  other.version.id === version.id,
              )
            )
              throw new AppException(
                APPLIED_VERSION_ERRORS.COHORT_VERSION_EXISTS,
              );
          }
          this.assertEligible(row.fromSemester, version.effectiveSemester);
          this.assertNotBeforeCohortIntake(
            row.fromSemester,
            row.cohort.intakeYear,
          );
          this.assertStartAvailable(
            schedule.assignments,
            row.cohort.id,
            row.fromSemester,
          );
        }
        // Preserve the assignment id and every enrollment that already points to it.
        const now = new Date();
        const updated = await tx.cohortVersion.update({
          where: { id: row.id },
          data: {
            ...(version.id !== row.version.id && {
              programVersionId: version.id,
            }),
            disabledAt: dto.disabled ? now : null,
            statusRevision: { increment: 1 },
          },
          select: { statusRevision: true },
        });
        await tx.cohortVersionEvent.create({
          data: {
            assignmentId: row.id,
            revision: updated.statusRevision,
            actorId: access.userId,
            action: dto.disabled ? 'DISABLE' : 'RESTORE',
            recordedAt: now,
            programVersionId: version.id,
            fromSemesterId: row.fromSemester.id,
          },
        });
        return this.schedule(tx, programId);
      },
    );
  }

  applied(
    programId: string,
    cohortId: string,
    semesterId: string,
    access: AccessContext,
  ): Promise<AppliedCohortVersionDto> {
    assertSchoolWideDirect(access, PERMISSIONS.VERSION_ASSIGN_COHORT);
    return this.prisma.$transaction(
      async (tx) => {
        await this.authorize(tx, programId, access);
        return toAppliedCohortVersionDto(
          await this.appliedVersions.forCohort(
            { programId, cohortId, semesterId },
            tx,
          ),
        );
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  private async authorize(
    tx: Prisma.TransactionClient,
    programId: string,
    access: AccessContext,
  ): Promise<void> {
    assertSchoolWideDirect(access, PERMISSIONS.VERSION_ASSIGN_COHORT);
    const program = await tx.program.findUnique({
      where: { id: programId },
      select: { id: true, facultyId: true },
    });
    if (!program) throw new AppException(RELEASE_ERRORS.PROGRAM_NOT_FOUND);
    access.assertCan(PERMISSIONS.PROGRAM_VIEW, programTarget(program));
  }

  private async write(
    programId: string,
    access: AccessContext,
    target: string | { assignmentId: string },
    operation: (
      tx: Prisma.TransactionClient,
      reference?: { fromSemesterId: string; statusRevision: number },
    ) => Promise<CohortVersionListDto>,
  ): Promise<CohortVersionListDto> {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          // Match bulk assignment and publication. At READ COMMITTED the schedule
          // read after waiting for the program lock includes the preceding writer.
          const reference =
            typeof target === 'string'
              ? null
              : await tx.cohortVersion.findUnique({
                  where: {
                    id: target.assignmentId,
                    programVersion: { programId },
                  },
                  select: { fromSemesterId: true, statusRevision: true },
                });
          const semesterId =
            typeof target === 'string' ? target : reference?.fromSemesterId;
          if (!semesterId)
            throw new AppException(APPLIED_VERSION_ERRORS.ASSIGNMENT_NOT_FOUND);
          await lockSemester(tx, semesterId);
          await lockPrograms(tx, [programId]);
          await this.authorize(tx, programId, access);
          return operation(tx, reference ?? undefined);
        },
        {
          ...RELEASE_TRANSACTION,
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002')
          throw new AppException(APPLIED_VERSION_ERRORS.COHORT_VERSION_EXISTS);
        if (
          error.code === 'P2034' ||
          (error.code === 'P2010' &&
            (error.meta?.code === '40001' || error.meta?.code === '40P01'))
        )
          throw new AppException(
            APPLIED_VERSION_ERRORS.ASSIGNMENT_STATE_CHANGED,
          );
      }
      throw error;
    }
  }
  private async targetVersion(
    tx: Prisma.TransactionClient,
    programId: string,
    versionId: string,
  ) {
    const version = await tx.programVersion.findFirst({
      where: { id: versionId, programId },
      include: { effectiveSemester: true },
    });
    if (!version) throw new AppException(RELEASE_ERRORS.VERSION_NOT_FOUND);
    return issuedVersionFact(version);
  }
  private assertRevision(actual: string, expected: string): void {
    if (actual !== expected)
      throw new AppException(APPLIED_VERSION_ERRORS.ASSIGNMENT_STATE_CHANGED);
  }
  private assertEligible(
    from: StartedSemester,
    effective: StartedSemester,
  ): void {
    if (from.startDate.getTime() < effective.startDate.getTime())
      throw new AppException(APPLIED_VERSION_ERRORS.ASSIGNMENT_BEFORE_VERSION);
  }
  private assertNotBeforeCohortIntake(
    from: StartedSemester,
    intakeYear: number,
  ): void {
    if (isBeforeCohortIntake(from, intakeYear)) {
      throw new AppException(APPLIED_VERSION_ERRORS.BEFORE_COHORT_INTAKE);
    }
  }
  private assertStartAvailable(
    assignments: readonly CohortAssignmentFact[],
    cohortId: string,
    semester: StartedSemester,
  ): void {
    if (
      assignments.some(
        (row) =>
          !row.disabledAt &&
          row.cohort.id === cohortId &&
          row.fromSemester.startDate.getTime() === semester.startDate.getTime(),
      )
    )
      throw new AppException(APPLIED_VERSION_ERRORS.ASSIGNMENT_START_CONFLICT);
  }
  private toList(
    programId: string,
    schedule: { assignments: CohortAssignmentFact[]; revision: string },
  ): CohortVersionListDto {
    return {
      programId,
      revision: schedule.revision,
      assignments: schedule.assignments.map(toCohortAssignmentDto),
    };
  }
  private async schedule(
    tx: Prisma.TransactionClient,
    programId: string,
  ): Promise<CohortVersionListDto> {
    return this.toList(
      programId,
      await readProgramCohortSchedule(tx, programId),
    );
  }
}

import { Injectable, Logger } from '@nestjs/common';
import {
  Prisma,
  ProgramStatus,
  ProgramVersionStatus,
} from '../../generated/prisma/client.js';
import type { AccessContext } from '../../shared/authz/access-context.js';
import {
  assertSchoolWideDirect,
  isSchoolWideDirect,
} from '../../shared/authz/edit-path.js';
import { PERMISSIONS } from '../../shared/authz/permission-codes.js';
import { COMMON_ERRORS } from '../../shared/exception/error-codes.js';
import { programTarget } from '../../shared/programs/program-target.js';
import {
  AUTO_CODE_RETRY_ATTEMPTS,
  cohortCodeFor,
  isPrismaUniqueViolation,
  semesterCodeFor,
  uniqueCode,
} from '../../shared/codes/auto-code.js';
import { AppException } from '../../shared/exception/app.exception.js';
import { PrismaService } from '../../shared/prisma/prisma.service.js';
import { mapUniqueViolation } from '../../shared/prisma/unique-violation.js';
import { APPLIED_VERSION_ERRORS } from '../../shared/releases/applied-version.errors.js';
import { assignmentRevision } from '../../shared/releases/cohort-version-schedule.js';
import {
  lockPrograms,
  lockCohorts,
  lockSemester,
  RELEASE_TRANSACTION,
} from '../../shared/releases/release-locks.js';
import { visibleWhere } from '../../shared/releases/request-visibility.js';
import {
  latestCorrections,
  CORRECTED_BY,
} from '../../shared/releases/corrected-version.js';
import {
  isBeforeCohortIntake,
  requireSemesterStart,
} from '../../shared/releases/semester-start.js';
import {
  CohortDto,
  SemesterDto,
  toCohortDto,
  toSemesterDto,
} from '../../shared/releases/semester.dto.js';
import { VersionActivator } from '../../shared/releases/version.activator.js';
import { compareProgramVersionsDesc } from '../../shared/releases/version-sort.js';
import { fromIsoDay, toIsoDay, todayDate } from '../../shared/time/today.js';
import {
  BulkAssignCohortProgramsDto,
  BulkAssignCohortProgramsResultDto,
  COHORT_LIMITS,
  CohortBulkAssignPreviewItemDto,
  CohortDetailDto,
  CreateCohortDto,
  UpdateCohortDto,
} from './dto/cohort.dto.js';
import {
  CreateSemesterDto,
  SEMESTER_LIMITS,
  SemesterDetailDto,
  UpdateSemesterDto,
} from './dto/semester.dto.js';
import { assertCohortScheduleDates } from './cohort-schedule-check.js';
import { assertSemesterStartChange } from './semester-start-check.js';
import { SEMESTER_ERRORS } from './semesters.errors.js';

const DETAIL_LIMITS = {
  RELEASED_VERSIONS: 500,
  COHORT_ASSIGNMENTS: 1000,
  CHANGE_REQUESTS: 100,
} as const;

// Standard 5-year active training window for a semester (e.g. 2026-2027 => K2022..K2026).
const ACTIVE_COHORT_WINDOW_YEARS = 5;
// Cohort detail spans 7 academic years to cover 5-year engineering extensions and doctoral tracks.
const COHORT_SPAN_YEARS = 7;

// MH-10: the terms and intakes a release names. A start date that a released version already stands on never moves.
@Injectable()
export class SemestersService {
  private readonly logger = new Logger(SemestersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly activator: VersionActivator,
  ) {}

  async listSemesters(): Promise<SemesterDto[]> {
    const rows = await this.prisma.semester.findMany({
      orderBy: [{ academicYear: 'desc' }, { termInYear: 'desc' }],
    });
    return rows.map(toSemesterDto);
  }

  async getSemesterDetail(
    id: string,
    access: AccessContext,
  ): Promise<SemesterDetailDto> {
    const row = await this.prisma.semester.findUnique({ where: { id } });
    if (!row) {
      throw new AppException(SEMESTER_ERRORS.SEMESTER_NOT_FOUND);
    }

    const hasStart = row.startDate !== null;
    const academicStartYear = row.startDate?.getUTCFullYear() ?? Number.NaN;
    const releasedWhere: Prisma.ProgramVersionWhereInput = {
      sourceRequestId: null,
      status: {
        in: [
          ProgramVersionStatus.ACTIVE,
          ProgramVersionStatus.PENDING,
          ProgramVersionStatus.HISTORICAL,
        ],
      },
      ...(hasStart
        ? { effectiveSemester: { startDate: { lte: row.startDate! } } }
        : { effectiveSemesterId: id }),
    };
    const cohortAssignmentWhere: Prisma.CohortVersionWhereInput = hasStart
      ? {
          fromSemester: { startDate: { lte: row.startDate! } },
          ...(Number.isFinite(academicStartYear)
            ? {
                cohort: {
                  intakeYear: {
                    gte: academicStartYear - (ACTIVE_COHORT_WINDOW_YEARS - 1),
                    lte: academicStartYear,
                  },
                },
              }
            : {}),
        }
      : { fromSemesterId: id };
    const changeRequestWhere: Prisma.ChangeRequestWhereInput = {
      ...visibleWhere(access),
      effectiveSemesterId: id,
    };

    const [
      changeRequestsCount,
      releasedVersionRows,
      cohortAssignmentRows,
      changeRequestRows,
    ] = await Promise.all([
      this.prisma.changeRequest.count({ where: changeRequestWhere }),
      this.prisma.programVersion.findMany({
        where: releasedWhere,
        select: {
          id: true,
          programId: true,
          programName: true,
          versionNumber: true,
          decisionNumber: true,
          status: true,
          effectiveSemesterId: true,
          effectiveSemester: { select: { startDate: true } },
          program: { select: { programCode: true } },
        },
      }),
      this.prisma.cohortVersion.findMany({
        where: { ...cohortAssignmentWhere, disabledAt: null },
        orderBy: [
          { cohort: { intakeYear: 'desc' } },
          { programVersion: { program: { programCode: 'asc' } } },
          { fromSemester: { startDate: 'desc' } },
          { createdAt: 'desc' },
          { id: 'desc' },
        ],
        select: {
          id: true,
          cohortId: true,
          cohort: { select: { cohortCode: true, intakeYear: true } },
          programVersion: {
            select: {
              id: true,
              programId: true,
              programName: true,
              versionNumber: true,
              decisionNumber: true,
              program: { select: { programCode: true } },
            },
          },
        },
      }),
      this.prisma.changeRequest.findMany({
        where: changeRequestWhere,
        orderBy: { createdAt: 'desc' },
        take: DETAIL_LIMITS.CHANGE_REQUESTS,
        select: {
          id: true,
          requestCode: true,
          title: true,
          requestType: true,
          status: true,
          createdAt: true,
        },
      }),
    ]);

    const sortedReleasedVersions = [...releasedVersionRows].sort((a, b) => {
      const byProgram = a.program.programCode.localeCompare(
        b.program.programCode,
      );
      if (byProgram !== 0) return byProgram;
      const aTime = a.effectiveSemester?.startDate?.getTime() ?? -Infinity;
      const bTime = b.effectiveSemester?.startDate?.getTime() ?? -Infinity;
      if (aTime !== bTime) return bTime - aTime;
      return compareProgramVersionsDesc(a, b);
    });

    // Deduplicate to the latest cohort-version assignment per (cohort, program) within the 5-year active cohort window.
    const latestAssignmentByKey = new Map<
      string,
      (typeof cohortAssignmentRows)[number]
    >();
    const activeCohortProgramIds = new Set<string>();
    for (const assignment of cohortAssignmentRows) {
      const key = `${assignment.cohortId ?? assignment.cohort.cohortCode}:${assignment.programVersion.programId}`;
      if (!latestAssignmentByKey.has(key)) {
        latestAssignmentByKey.set(key, assignment);
        activeCohortProgramIds.add(assignment.programVersion.programId);
      }
    }
    const activeAssignments = [...latestAssignmentByKey.values()].slice(
      0,
      DETAIL_LIMITS.COHORT_ASSIGNMENTS,
    );

    // Deduplicate to the single latest effective version per program that is either
    // applied to an active cohort in this 5-year window or issued directly in this semester.
    const latestVersionByProgram = new Map<
      string,
      (typeof releasedVersionRows)[number]
    >();
    for (const version of sortedReleasedVersions) {
      if (latestVersionByProgram.has(version.programId)) continue;
      if (
        hasStart &&
        !activeCohortProgramIds.has(version.programId) &&
        version.effectiveSemesterId !== id
      ) {
        continue;
      }
      latestVersionByProgram.set(version.programId, version);
    }
    const activeVersions = [...latestVersionByProgram.values()].slice(
      0,
      DETAIL_LIMITS.RELEASED_VERSIONS,
    );

    return {
      semester: {
        id: row.id,
        semesterCode: row.semesterCode,
        academicYear: row.academicYear,
        term: row.termInYear,
        startDate: dayOrNull(row.startDate),
        startDateEstimated: row.startDateEstimated,
      },
      counts: {
        releasedVersions: latestVersionByProgram.size,
        cohortAssignments: new Set(cohortAssignmentRows.map((r) => r.cohortId))
          .size,
        changeRequests: changeRequestsCount,
      },
      releasedVersions: activeVersions.map((version) => ({
        versionId: version.id,
        programId: version.programId,
        programCode: version.program.programCode,
        programName: version.programName,
        versionNumber: version.versionNumber,
        decisionNumber: version.decisionNumber,
        status: version.status,
        issuedInThisSemester: version.effectiveSemesterId === id,
      })),
      cohortAssignments: activeAssignments.map((assignment) => ({
        id: assignment.id,
        cohortCode: assignment.cohort.cohortCode,
        intakeYear: assignment.cohort.intakeYear,
        programId: assignment.programVersion.programId,
        programCode: assignment.programVersion.program.programCode,
        programName: assignment.programVersion.programName,
        versionId: assignment.programVersion.id,
        versionNumber: assignment.programVersion.versionNumber,
        decisionNumber: assignment.programVersion.decisionNumber,
      })),
      changeRequests: changeRequestRows.map((request) => ({
        id: request.id,
        requestCode: request.requestCode,
        title: request.title,
        requestType: request.requestType,
        status: request.status,
        createdAt: request.createdAt.toISOString(),
      })),
    };
  }

  async listCohorts(): Promise<CohortDto[]> {
    const rows = await this.prisma.cohort.findMany({
      orderBy: [{ intakeYear: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map(toCohortDto);
  }

  async createSemester(
    dto: CreateSemesterDto,
    access: AccessContext,
  ): Promise<SemesterDto> {
    assertSchoolWideDirect(access, PERMISSIONS.SEMESTER_MANAGE);
    const manualCode = dto.semesterCode?.trim() || null;
    const maxAttempts = manualCode ? 1 : AUTO_CODE_RETRY_ATTEMPTS;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const semesterCode =
        manualCode ??
        (await this.generateSemesterCode(dto.academicYear, dto.termInYear));
      try {
        const row = await this.prisma.semester.create({
          data: {
            semesterCode,
            academicYear: dto.academicYear,
            termInYear: dto.termInYear,
            startDate: dto.startDate ? fromIsoDay(dto.startDate) : null,
            startDateEstimated: false,
          },
        });
        this.logger.log(
          `Semester ${row.semesterCode} created by ${access.userId}`,
        );
        return toSemesterDto(row);
      } catch (error) {
        const rawTarget =
          error instanceof Prisma.PrismaClientKnownRequestError
            ? error.meta?.target
            : undefined;
        const target = Array.isArray(rawTarget)
          ? rawTarget.join(',')
          : typeof rawTarget === 'string'
            ? rawTarget
            : '';
        const isCodeCollision =
          isPrismaUniqueViolation(error) &&
          (!target || target.includes('semesterCode'));
        if (!manualCode && isCodeCollision && attempt < maxAttempts) {
          continue;
        }
        throw mapUniqueViolation(
          error,
          SEMESTER_ERRORS.SEMESTER_EXISTS,
          'semesterCode',
        );
      }
    }
    throw new AppException(SEMESTER_ERRORS.SEMESTER_EXISTS);
  }

  private async generateSemesterCode(
    academicYear: string,
    termInYear: number,
  ): Promise<string> {
    const base = semesterCodeFor(academicYear, termInYear);
    const existing = await this.prisma.semester.findMany({
      where: { semesterCode: { startsWith: base } },
      select: { semesterCode: true },
    });
    return uniqueCode(
      base,
      existing.map((item) => item.semesterCode),
      SEMESTER_LIMITS.CODE_MAX,
      '-',
    );
  }

  // The semester row is locked, so a concurrent activation reads the date this update leaves behind.
  // A Pending version whose semester now has begun is activated at once instead of waiting for the daily job.
  async updateSemester(
    id: string,
    dto: UpdateSemesterDto,
    access: AccessContext,
  ): Promise<SemesterDto> {
    assertSchoolWideDirect(access, PERMISSIONS.SEMESTER_MANAGE);
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        await lockSemester(tx, id);
        const current = await tx.semester.findUnique({ where: { id } });
        if (!current)
          throw new AppException(SEMESTER_ERRORS.SEMESTER_NOT_FOUND);
        const today = todayDate();
        if (
          dto.startDate !== undefined &&
          dto.startDate !== dayOrNull(current.startDate)
        ) {
          await assertSemesterStartChange(
            tx,
            id,
            dto.startDate ? fromIsoDay(dto.startDate) : null,
            today,
          );
        } else if (
          dto.academicYear !== undefined &&
          dto.academicYear !== current.academicYear
        ) {
          await assertCohortScheduleDates(tx, id, current.startDate);
        }
        const updated = await tx.semester.update({
          where: { id },
          data: semesterData(dto),
        });
        await this.activateDue(tx, updated.id, today);
        return updated;
      }, RELEASE_TRANSACTION);
      return toSemesterDto(row);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        (error.code === 'P2034' ||
          (error.code === 'P2010' &&
            (error.meta?.code === '40001' || error.meta?.code === '40P01')))
      ) {
        throw new AppException(APPLIED_VERSION_ERRORS.ASSIGNMENT_STATE_CHANGED);
      }
      throw mapUniqueViolation(
        error,
        SEMESTER_ERRORS.SEMESTER_EXISTS,
        'semesterCode',
      );
    }
  }

  async getCohortDetail(
    id: string,
    access: AccessContext,
  ): Promise<CohortDetailDto> {
    return this.prisma.$transaction((tx) => this.cohortDetail(tx, id, access), {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    });
  }
  private async cohortDetail(
    tx: Prisma.TransactionClient,
    id: string,
    access: AccessContext,
  ): Promise<CohortDetailDto> {
    const row = await tx.cohort.findUnique({ where: { id } });
    if (!row) {
      throw new AppException(SEMESTER_ERRORS.COHORT_NOT_FOUND);
    }

    const spanYears = Array.from({ length: COHORT_SPAN_YEARS }, (_, offset) => {
      const start = row.intakeYear + offset;
      return `${start}-${start + 1}`;
    });

    const requestWhere = {
      ...visibleWhere(access),
      targetCohorts: { some: { cohortId: id } },
    };
    const canViewAnyProgram = access.has(PERMISSIONS.PROGRAM_VIEW);
    const canManageSchedule = isSchoolWideDirect(
      access,
      PERMISSIONS.VERSION_ASSIGN_COHORT,
    );
    const [rawCohortVersions, semesters, changeRequests, changeRequestsCount] =
      await Promise.all([
        canViewAnyProgram
          ? tx.cohortVersion.findMany({
              where: { cohortId: id },
              orderBy: [
                { programVersion: { program: { programCode: 'asc' } } },
                { fromSemester: { startDate: 'desc' } },
                { createdAt: 'desc' },
                { id: 'desc' },
              ],
              select: {
                id: true,
                disabledAt: true,
                fromSemester: {
                  select: {
                    id: true,
                    semesterCode: true,
                    academicYear: true,
                    startDate: true,
                    startDateEstimated: true,
                  },
                },
                programVersion: {
                  select: {
                    id: true,
                    programId: true,
                    programName: true,
                    versionNumber: true,
                    status: true,
                    decisionNumber: true,
                    correctedBy: CORRECTED_BY,
                    program: {
                      select: {
                        id: true,
                        facultyId: true,
                        programCode: true,
                      },
                    },
                  },
                },
              },
            })
          : Promise.resolve([]),
        tx.semester.findMany({
          where: { academicYear: { in: spanYears } },
          orderBy: [{ academicYear: 'desc' }, { termInYear: 'desc' }],
        }),
        tx.changeRequest.findMany({
          where: requestWhere,
          orderBy: { createdAt: 'desc' },
          take: DETAIL_LIMITS.CHANGE_REQUESTS,
          select: {
            id: true,
            requestCode: true,
            title: true,
            requestType: true,
            status: true,
            createdAt: true,
          },
        }),
        tx.changeRequest.count({ where: requestWhere }),
      ]);

    const historyProgramIds = new Set<string>();
    const cohortVersions = rawCohortVersions.filter((assignment) => {
      const target = programTarget({
        id: assignment.programVersion.programId,
        facultyId: assignment.programVersion.program.facultyId,
      });
      if (access.modeFor(PERMISSIONS.PROGRAM_VIEW, target) === null) {
        return false;
      }
      const canSeeHistory =
        canManageSchedule ||
        access.modeFor(PERMISSIONS.VERSION_VIEW_HISTORY, target) !== null;
      if (canSeeHistory) {
        historyProgramIds.add(assignment.programVersion.programId);
      }
      if (assignment.disabledAt && !canSeeHistory) {
        return false;
      }
      return true;
    });

    const programIdsForRevision = [...historyProgramIds];
    const revisionByProgram = new Map<string, string>();
    if (programIdsForRevision.length > 0) {
      const [allProgramLinks, allSemesters] = await Promise.all([
        tx.cohortVersion.findMany({
          where: {
            programVersion: { programId: { in: programIdsForRevision } },
          },
          select: {
            id: true,
            cohortId: true,
            programVersionId: true,
            fromSemesterId: true,
            createdAt: true,
            disabledAt: true,
            statusRevision: true,
            programVersion: { select: { programId: true } },
          },
        }),
        tx.semester.findMany({
          select: { id: true, startDate: true },
        }),
      ]);
      const linksByProgram = new Map<string, typeof allProgramLinks>();
      for (const link of allProgramLinks) {
        const pid = link.programVersion.programId;
        const list = linksByProgram.get(pid) ?? [];
        list.push(link);
        linksByProgram.set(pid, list);
      }
      const semesterInputs = allSemesters.map((sem) => ({
        id: sem.id,
        startDate: sem.startDate?.toISOString() ?? null,
      }));
      for (const pid of programIdsForRevision) {
        const links = linksByProgram.get(pid) ?? [];
        revisionByProgram.set(
          pid,
          assignmentRevision({
            programId: pid,
            links: links.map((link) => ({
              id: link.id,
              cohortId: link.cohortId,
              programVersionId: link.programVersionId,
              fromSemesterId: link.fromSemesterId,
              createdAt: link.createdAt.toISOString(),
              disabledAt: link.disabledAt?.toISOString() ?? null,
              statusRevision: link.statusRevision,
            })),
            semesters: semesterInputs,
          }),
        );
      }
    }

    const activeProgramIds = new Set(
      cohortVersions
        .filter((assignment) => !assignment.disabledAt)
        .map((assignment) => assignment.programVersion.programId),
    );

    const corrections = await latestCorrections(tx, cohortVersions);
    const programVersions = cohortVersions.map((assignment) => {
      const revision = revisionByProgram.get(
        assignment.programVersion.programId,
      );
      return {
        id: assignment.id,
        programId: assignment.programVersion.programId,
        programCode: assignment.programVersion.program.programCode,
        programName: assignment.programVersion.programName,
        versionId: assignment.programVersion.id,
        supersededByVersion:
          corrections.get(assignment.programVersion.id) ?? null,
        versionNumber: assignment.programVersion.versionNumber,
        versionStatus: assignment.programVersion.status,
        decisionNumber: assignment.programVersion.decisionNumber,
        fromSemesterId: assignment.fromSemester.id,
        fromSemesterCode: assignment.fromSemester.semesterCode,
        fromAcademicYear: assignment.fromSemester.academicYear,
        fromSemesterStartDate: dayOrNull(assignment.fromSemester.startDate),
        fromSemesterStartDateEstimated:
          assignment.fromSemester.startDateEstimated,
        disabledAt: assignment.disabledAt?.toISOString() ?? null,
        ...(revision !== undefined ? { scheduleRevision: revision } : {}),
      };
    });

    return {
      cohort: {
        id: row.id,
        cohortCode: row.cohortCode,
        intakeYear: row.intakeYear,
      },
      counts: {
        programs: activeProgramIds.size,
        semesters: semesters.length,
        changeRequests: changeRequestsCount,
      },
      programVersions,
      semesters: semesters.map((semester) => ({
        id: semester.id,
        semesterCode: semester.semesterCode,
        academicYear: semester.academicYear,
        termInYear: semester.termInYear,
        startDate: dayOrNull(semester.startDate),
        startDateEstimated: semester.startDateEstimated,
      })),
      changeRequests: changeRequests.map((request) => ({
        id: request.id,
        requestCode: request.requestCode,
        title: request.title,
        requestType: request.requestType,
        status: request.status,
        createdAt: request.createdAt.toISOString(),
      })),
    };
  }

  async createCohort(
    dto: CreateCohortDto,
    access: AccessContext,
  ): Promise<CohortDto> {
    assertSchoolWideDirect(access, PERMISSIONS.SEMESTER_MANAGE);
    const manualCode = dto.cohortCode?.trim().toUpperCase() || null;
    const maxAttempts = manualCode ? 1 : AUTO_CODE_RETRY_ATTEMPTS;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const cohortCode =
        manualCode ?? (await this.generateCohortCode(dto.intakeYear));
      try {
        return toCohortDto(
          await this.prisma.cohort.create({
            data: { cohortCode, intakeYear: dto.intakeYear },
          }),
        );
      } catch (error) {
        if (
          !manualCode &&
          isPrismaUniqueViolation(error) &&
          attempt < maxAttempts
        ) {
          continue;
        }
        throw mapUniqueViolation(
          error,
          SEMESTER_ERRORS.COHORT_EXISTS,
          'cohortCode',
        );
      }
    }
    throw new AppException(SEMESTER_ERRORS.COHORT_EXISTS);
  }

  private async generateCohortCode(intakeYear: number): Promise<string> {
    const base = cohortCodeFor(intakeYear);
    const existing = await this.prisma.cohort.findMany({
      where: { cohortCode: { startsWith: base } },
      select: { cohortCode: true },
    });
    return uniqueCode(
      base,
      existing.map((item) => item.cohortCode),
      COHORT_LIMITS.CODE_MAX,
      '-',
    );
  }

  async listCohortActivePrograms(
    cohortId: string,
    access: AccessContext,
  ): Promise<CohortBulkAssignPreviewItemDto[]> {
    assertSchoolWideDirect(access, PERMISSIONS.VERSION_ASSIGN_COHORT);
    if (!access.has(PERMISSIONS.PROGRAM_VIEW)) {
      throw new AppException(COMMON_ERRORS.PERMISSION_DENIED);
    }
    const cohort = await this.prisma.cohort.findUnique({
      where: { id: cohortId },
      select: { id: true },
    });
    if (!cohort) {
      throw new AppException(SEMESTER_ERRORS.COHORT_NOT_FOUND);
    }

    const [releasedVersions, existingAssignments, allCohortAssignments] =
      await Promise.all([
        this.prisma.programVersion.findMany({
          where: {
            sourceRequestId: null,
            status: {
              in: [ProgramVersionStatus.ACTIVE, ProgramVersionStatus.PENDING],
            },
            correctedBy: null,
            program: { status: ProgramStatus.ACTIVE },
          },
          orderBy: [
            { program: { programCode: 'asc' } },
            { publishedAt: 'desc' },
            { createdAt: 'desc' },
          ],
          select: {
            id: true,
            programId: true,
            programName: true,
            versionNumber: true,
            status: true,
            decisionNumber: true,
            publishedAt: true,
            createdAt: true,
            effectiveSemester: {
              select: { semesterCode: true, startDate: true },
            },
            program: {
              select: {
                id: true,
                facultyId: true,
                programCode: true,
                faculty: { select: { unitName: true } },
              },
            },
          },
        }),
        this.prisma.cohortVersion.findMany({
          where: { cohortId },
          orderBy: [
            { fromSemester: { startDate: 'desc' } },
            { createdAt: 'desc' },
            { id: 'desc' },
          ],
          select: {
            programVersionId: true,
            disabledAt: true,
            programVersion: {
              select: { programId: true, versionNumber: true },
            },
          },
        }),
        this.prisma.cohortVersion.findMany({
          where: { disabledAt: null },
          select: {
            cohort: { select: { intakeYear: true } },
            programVersion: { select: { programId: true } },
          },
        }),
      ]);

    const yearsByProgram = new Map<string, Set<number>>();
    for (const row of allCohortAssignments) {
      if (!row.cohort?.intakeYear || !row.programVersion?.programId) continue;
      const pid = row.programVersion.programId;
      const set = yearsByProgram.get(pid) ?? new Set<number>();
      set.add(row.cohort.intakeYear);
      yearsByProgram.set(pid, set);
    }

    const assignedByProgram = new Map<string, string | null>();
    const disabledVersionIds = new Set<string>();
    for (const assignment of existingAssignments) {
      if (assignment.disabledAt) {
        disabledVersionIds.add(assignment.programVersionId);
        continue;
      }
      if (!assignedByProgram.has(assignment.programVersion.programId)) {
        assignedByProgram.set(
          assignment.programVersion.programId,
          assignment.programVersion.versionNumber,
        );
      }
    }

    const versionsByProgram = new Map<string, typeof releasedVersions>();
    for (const version of releasedVersions) {
      if (
        access.modeFor(
          PERMISSIONS.PROGRAM_VIEW,
          programTarget({
            id: version.programId,
            facultyId: version.program.facultyId,
          }),
        ) === null
      ) {
        continue;
      }
      const list = versionsByProgram.get(version.programId) ?? [];
      list.push(version);
      versionsByProgram.set(version.programId, list);
    }

    const items: CohortBulkAssignPreviewItemDto[] = [];
    for (const [programId, versions] of versionsByProgram.entries()) {
      const sorted = [...versions].sort((a, b) => {
        const effDiff =
          (b.effectiveSemester?.startDate?.getTime() ?? -1) -
          (a.effectiveSemester?.startDate?.getTime() ?? -1);
        if (effDiff !== 0) return effDiff;
        const pubDiff =
          (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0);
        if (pubDiff !== 0) return pubDiff;
        return (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0);
      });
      const latest = sorted[0]!;
      const alreadyAssigned = assignedByProgram.has(programId);
      const years = [...(yearsByProgram.get(programId) ?? [])].sort(
        (a, b) => b - a,
      );
      items.push({
        programId,
        programCode: latest.program.programCode,
        programName: latest.programName,
        facultyName: latest.program.faculty.unitName,
        activeVersionId: latest.id,
        versionNumber: latest.versionNumber,
        versionStatus: latest.status ?? ProgramVersionStatus.ACTIVE,
        decisionNumber: latest.decisionNumber,
        effectiveSemesterStartDate: dayOrNull(
          latest.effectiveSemester?.startDate ?? null,
        ),
        alreadyAssigned,
        assignmentDisabled: disabledVersionIds.has(latest.id),
        assignedVersionNumber: assignedByProgram.get(programId) ?? null,
        appliedIntakeYears: years,
        candidateVersions: sorted.map((v) => ({
          versionId: v.id,
          versionNumber: v.versionNumber,
          status: v.status ?? ProgramVersionStatus.ACTIVE,
          decisionNumber: v.decisionNumber,
          effectiveSemesterCode: v.effectiveSemester?.semesterCode ?? null,
          effectiveSemesterStartDate: dayOrNull(
            v.effectiveSemester?.startDate ?? null,
          ),
          assignmentDisabled: disabledVersionIds.has(v.id),
        })),
      });
    }
    return items;
  }

  async bulkAssignCohortPrograms(
    cohortId: string,
    dto: BulkAssignCohortProgramsDto,
    access: AccessContext,
  ): Promise<BulkAssignCohortProgramsResultDto> {
    assertSchoolWideDirect(access, PERMISSIONS.VERSION_ASSIGN_COHORT);
    if (!access.has(PERMISSIONS.PROGRAM_VIEW)) {
      throw new AppException(COMMON_ERRORS.PERMISSION_DENIED);
    }
    return this.prisma.$transaction(async (tx) => {
      // Serialize with both semester activation and manual schedule edits. Recheck
      // eligibility after taking the program locks, since the preview can be stale.
      await lockSemester(tx, dto.fromSemesterId);
      const semester = await requireSemesterStart(tx, dto.fromSemesterId);
      const candidates = await tx.programVersion.findMany({
        where: { id: { in: dto.versionIds } },
        select: {
          programId: true,
          program: { select: { id: true, facultyId: true } },
        },
      });
      const programIds = candidates.map((row) => row.programId);
      await lockPrograms(tx, programIds);
      await lockCohorts(tx, [cohortId]);
      const cohort = await tx.cohort.findUnique({
        where: { id: cohortId },
        select: { id: true, cohortCode: true, intakeYear: true },
      });
      if (!cohort) {
        throw new AppException(SEMESTER_ERRORS.COHORT_NOT_FOUND);
      }
      if (isBeforeCohortIntake(semester, cohort.intakeYear))
        throw new AppException(SEMESTER_ERRORS.BEFORE_COHORT_INTAKE);
      const versions = await tx.programVersion.findMany({
        where: {
          id: { in: dto.versionIds },
          sourceRequestId: null,
          status: {
            in: [ProgramVersionStatus.ACTIVE, ProgramVersionStatus.PENDING],
          },
          correctedBy: null,
          program: { status: ProgramStatus.ACTIVE },
        },
        select: {
          id: true,
          programId: true,
          publishedAt: true,
          effectiveSemester: { select: { startDate: true } },
          program: { select: { id: true, facultyId: true } },
        },
      });
      versions.sort((a, b) => {
        const effDiff =
          (b.effectiveSemester?.startDate?.getTime() ?? -1) -
          (a.effectiveSemester?.startDate?.getTime() ?? -1);
        if (effDiff !== 0) return effDiff;
        return (
          (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0)
        );
      });
      for (const version of versions) {
        access.assertCan(
          PERMISSIONS.PROGRAM_VIEW,
          programTarget({
            id: version.programId,
            facultyId: version.program.facultyId,
          }),
        );
      }
      const existing = await tx.cohortVersion.findMany({
        where: { cohortId, programVersion: { programId: { in: programIds } } },
        select: {
          disabledAt: true,
          programVersionId: true,
          programVersion: { select: { programId: true } },
        },
      });

      const toCreate: {
        cohortId: string;
        programVersionId: string;
        fromSemesterId: string;
      }[] = [];
      // Quick assignment only fills gaps. Adding a new interval for a cohort
      // that already has a timeline requires the explicit, revision-checked form.
      const claimedPrograms = new Set<string>();
      // A disabled pair is reserved for explicit restoration from history,
      // even when the requested semester matches the original one.
      const disabledVersionIds = new Set<string>();
      for (const link of existing) {
        if (link.disabledAt) disabledVersionIds.add(link.programVersionId);
        else claimedPrograms.add(link.programVersion.programId);
      }
      const targetTime = semester.startDate.getTime();

      for (const version of versions) {
        if (
          disabledVersionIds.has(version.id) ||
          claimedPrograms.has(version.programId)
        )
          continue;
        const effStart = version.effectiveSemester?.startDate;
        if (!effStart || targetTime < effStart.getTime()) continue;
        claimedPrograms.add(version.programId);
        toCreate.push({
          cohortId,
          programVersionId: version.id,
          fromSemesterId: semester.id,
        });
      }

      const assigned =
        toCreate.length > 0
          ? (
              await tx.cohortVersion.createMany({
                data: toCreate,
                skipDuplicates: true,
              })
            ).count
          : 0;
      this.logger.log(
        `Bulk assigned ${assigned} active versions to cohort ${cohort.cohortCode} from semester ${semester.semesterCode} by ${access.userId}`,
      );
      return {
        assigned,
        skipped: dto.versionIds.length - assigned,
      };
    });
  }

  async updateCohort(
    id: string,
    dto: UpdateCohortDto,
    access: AccessContext,
  ): Promise<CohortDto> {
    assertSchoolWideDirect(access, PERMISSIONS.SEMESTER_MANAGE);
    try {
      const data: Prisma.CohortUpdateInput = {
        ...(dto.cohortCode ? { cohortCode: dto.cohortCode } : {}),
        ...(dto.intakeYear !== undefined ? { intakeYear: dto.intakeYear } : {}),
      };
      return await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Cohort" WHERE id = ${id} FOR UPDATE`;
        if (dto.intakeYear != null) {
          const links = await tx.cohortVersion.findMany({
            where: { cohortId: id },
            select: { fromSemester: { select: { startDate: true } } },
          });
          for (const { fromSemester } of links)
            if (
              fromSemester.startDate &&
              isBeforeCohortIntake(
                { startDate: fromSemester.startDate },
                dto.intakeYear,
              )
            )
              throw new AppException(
                APPLIED_VERSION_ERRORS.BEFORE_COHORT_INTAKE,
              );
        }
        return toCohortDto(await tx.cohort.update({ where: { id }, data }));
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new AppException(SEMESTER_ERRORS.COHORT_NOT_FOUND);
      }
      throw mapUniqueViolation(
        error,
        SEMESTER_ERRORS.COHORT_EXISTS,
        'cohortCode',
      );
    }
  }

  private async activateDue(
    tx: Prisma.TransactionClient,
    semesterId: string,
    today: Date,
  ): Promise<void> {
    const due = await tx.programVersion.findMany({
      where: {
        effectiveSemesterId: semesterId,
        status: ProgramVersionStatus.PENDING,
        effectiveSemester: { startDate: { lte: today } },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true },
    });
    for (const version of due)
      await this.activator.activate(tx, version.id, today);
    const syllabi = await tx.syllabus.findMany({
      where: {
        status: 'PENDING',
        effectiveSemesterId: semesterId,
        effectiveSemester: { startDate: { lte: today } },
      },
      select: { id: true },
      orderBy: { revisionNumber: 'asc' },
    });
    for (const row of syllabi)
      await this.activator.activateSyllabus(tx, row.id, today);
  }
}

const dayOrNull = (date: Date | null) => (date ? toIsoDay(date) : null);

// A start date saved here is the Phòng Đào tạo's own, so it stops being an estimate.
function semesterData(
  dto: Partial<CreateSemesterDto>,
): Prisma.SemesterUpdateInput {
  return {
    startDateEstimated: dto.startDate === undefined ? undefined : false,
    semesterCode: dto.semesterCode || undefined,
    academicYear: dto.academicYear,
    termInYear: dto.termInYear,
    startDate:
      dto.startDate === undefined
        ? undefined
        : dto.startDate === null
          ? null
          : fromIsoDay(dto.startDate),
  };
}

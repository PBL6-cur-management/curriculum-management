import { Injectable, Logger } from '@nestjs/common';
import {
  Prisma,
  ProgramStatus,
  ProgramVersionStatus,
} from '../../generated/prisma/client.js';
import type { AccessContext } from '../../shared/authz/access-context.js';
import { assertSchoolWideDirect } from '../../shared/authz/edit-path.js';
import { PERMISSIONS } from '../../shared/authz/permission-codes.js';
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
import { lockSemester } from '../../shared/releases/release-locks.js';
import { requireSemesterStart } from '../../shared/releases/semester-start.js';
import {
  CohortDto,
  SemesterDto,
  toCohortDto,
  toSemesterDto,
} from '../../shared/releases/semester.dto.js';
import { VersionActivator } from '../../shared/releases/version.activator.js';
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
import { SEMESTER_ERRORS } from './semesters.errors.js';

const DETAIL_LIMITS = {
  RELEASED_VERSIONS: 500,
  COHORT_ASSIGNMENTS: 1000,
  CHANGE_REQUESTS: 100,
} as const;

// Standard 5-year active training window for a semester (e.g. 2026-2027 => K2022..K2026).
const ACTIVE_COHORT_WINDOW_YEARS = 5;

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

  async getSemesterDetail(id: string): Promise<SemesterDetailDto> {
    const row = await this.prisma.semester.findUnique({ where: { id } });
    if (!row) {
      throw new AppException(SEMESTER_ERRORS.SEMESTER_NOT_FOUND);
    }

    const hasStart = row.startDate !== null;
    const academicStartYear = Number.parseInt(row.academicYear.slice(0, 4), 10);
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
      effectiveSemesterId: id,
    };

    const [
      changeRequestsCount,
      enrollmentsStarted,
      classSectionsCount,
      activeStudentRows,
      releasedVersionRows,
      cohortAssignmentRows,
      changeRequestRows,
    ] = await Promise.all([
      this.prisma.changeRequest.count({ where: changeRequestWhere }),
      this.prisma.programEnrollment.count({ where: { fromSemesterId: id } }),
      this.prisma.schoolClassMirror?.count
        ? this.prisma.schoolClassMirror.count({ where: { semesterId: id } })
        : Promise.resolve(0),
      this.prisma.academicResult?.groupBy
        ? this.prisma.academicResult.groupBy({
            by: ['studentId'],
            where: { semesterId: id },
          })
        : Promise.resolve([]),
      this.prisma.programVersion.findMany({
        where: releasedWhere,
        orderBy: [
          { program: { programCode: 'asc' } },
          { effectiveSemester: { startDate: 'desc' } },
          { versionNumber: 'desc' },
        ],
        select: {
          id: true,
          programId: true,
          programName: true,
          versionNumber: true,
          decisionNumber: true,
          status: true,
          effectiveSemesterId: true,
          program: { select: { programCode: true } },
        },
      }),
      this.prisma.cohortVersion.findMany({
        where: cohortAssignmentWhere,
        orderBy: [
          { cohort: { intakeYear: 'desc' } },
          { programVersion: { program: { programCode: 'asc' } } },
          { fromSemester: { startDate: 'desc' } },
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
    for (const version of releasedVersionRows) {
      if (latestVersionByProgram.has(version.programId)) continue;
      if (
        hasStart &&
        activeCohortProgramIds.size > 0 &&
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
      },
      counts: {
        releasedVersions: latestVersionByProgram.size,
        cohortAssignments: latestAssignmentByKey.size,
        changeRequests: changeRequestsCount,
        enrollmentsStarted,
        classSections: classSectionsCount,
        activeStudents: activeStudentRows.length,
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
        if (
          dto.startDate !== undefined &&
          (dto.startDate ?? null) !== dayOrNull(current.startDate)
        ) {
          const standing = await tx.programVersion.count({
            where: {
              effectiveSemesterId: id,
              status: {
                in: [
                  ProgramVersionStatus.ACTIVE,
                  ProgramVersionStatus.HISTORICAL,
                ],
              },
            },
          });
          const enrollmentCount = await tx.programEnrollment.count({
            where: {
              OR: [{ fromSemesterId: id }, { untilSemesterId: id }],
            },
          });
          if (standing > 0 || enrollmentCount > 0)
            throw new AppException(SEMESTER_ERRORS.SEMESTER_IN_USE);
        }
        const updated = await tx.semester.update({
          where: { id },
          data: semesterData(dto),
        });
        await this.activateDue(tx, updated.id);
        return updated;
      });
      return toSemesterDto(row);
    } catch (error) {
      throw mapUniqueViolation(
        error,
        SEMESTER_ERRORS.SEMESTER_EXISTS,
        'semesterCode',
      );
    }
  }

  async getCohortDetail(id: string): Promise<CohortDetailDto> {
    const row = await this.prisma.cohort.findUnique({ where: { id } });
    if (!row) {
      throw new AppException(SEMESTER_ERRORS.COHORT_NOT_FOUND);
    }

    const spanYears = Array.from(
      { length: ACTIVE_COHORT_WINDOW_YEARS },
      (_, offset) => {
        const start = row.intakeYear + offset;
        return `${start}-${start + 1}`;
      },
    );

    const [
      cohortVersions,
      totalStudents,
      studentsByProgram,
      semesters,
      changeRequests,
    ] = await Promise.all([
      this.prisma.cohortVersion.findMany({
        where: { cohortId: id },
        orderBy: [
          { programVersion: { program: { programCode: 'asc' } } },
          { fromSemester: { startDate: 'desc' } },
        ],
        select: {
          id: true,
          fromSemester: {
            select: { id: true, semesterCode: true, academicYear: true },
          },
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
      this.prisma.student?.count
        ? this.prisma.student.count({ where: { cohortId: id } })
        : Promise.resolve(0),
      this.prisma.programEnrollment?.groupBy
        ? this.prisma.programEnrollment.groupBy({
            by: ['programId'],
            where: {
              untilSemesterId: null,
              student: { cohortId: id },
            },
            _count: { studentId: true },
          })
        : Promise.resolve([]),
      this.prisma.semester.findMany({
        where: { academicYear: { in: spanYears } },
        orderBy: [{ academicYear: 'desc' }, { termInYear: 'desc' }],
      }),
      this.prisma.changeRequest.findMany({
        where: { targetCohorts: { some: { cohortId: id } } },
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

    const studentCountMap = new Map<string, number>();
    for (const entry of studentsByProgram) {
      studentCountMap.set(entry.programId, entry._count.studentId);
    }

    const latestByProgram = new Map<string, (typeof cohortVersions)[number]>();
    for (const assignment of cohortVersions) {
      if (!latestByProgram.has(assignment.programVersion.programId)) {
        latestByProgram.set(assignment.programVersion.programId, assignment);
      }
    }

    const programVersions = [...latestByProgram.values()].map((assignment) => ({
      id: assignment.id,
      programId: assignment.programVersion.programId,
      programCode: assignment.programVersion.program.programCode,
      programName: assignment.programVersion.programName,
      versionId: assignment.programVersion.id,
      versionNumber: assignment.programVersion.versionNumber,
      decisionNumber: assignment.programVersion.decisionNumber,
      fromSemesterId: assignment.fromSemester.id,
      fromSemesterCode: assignment.fromSemester.semesterCode,
      fromAcademicYear: assignment.fromSemester.academicYear,
      studentCount:
        studentCountMap.get(assignment.programVersion.programId) ?? 0,
    }));

    return {
      cohort: {
        id: row.id,
        cohortCode: row.cohortCode,
        intakeYear: row.intakeYear,
      },
      counts: {
        programs: programVersions.length,
        students: totalStudents,
        semesters: semesters.length,
        changeRequests: changeRequests.length,
      },
      programVersions,
      semesters: semesters.map((semester) => ({
        id: semester.id,
        semesterCode: semester.semesterCode,
        academicYear: semester.academicYear,
        termInYear: semester.termInYear,
        startDate: dayOrNull(semester.startDate),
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
    const cohort = await this.prisma.cohort.findUnique({
      where: { id: cohortId },
      select: { id: true },
    });
    if (!cohort) {
      throw new AppException(SEMESTER_ERRORS.COHORT_NOT_FOUND);
    }

    const [activeVersions, existingAssignments, allCohortAssignments] =
      await Promise.all([
        this.prisma.programVersion.findMany({
          where: {
            sourceRequestId: null,
            status: ProgramVersionStatus.ACTIVE,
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
            decisionNumber: true,
            effectiveSemester: { select: { startDate: true } },
            program: {
              select: {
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
          ],
          select: {
            programVersion: {
              select: { programId: true, versionNumber: true },
            },
          },
        }),
        this.prisma.cohortVersion.findMany({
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
    for (const assignment of existingAssignments) {
      if (!assignedByProgram.has(assignment.programVersion.programId)) {
        assignedByProgram.set(
          assignment.programVersion.programId,
          assignment.programVersion.versionNumber,
        );
      }
    }

    const seenPrograms = new Set<string>();
    const items: CohortBulkAssignPreviewItemDto[] = [];
    for (const version of activeVersions) {
      if (seenPrograms.has(version.programId)) continue;
      seenPrograms.add(version.programId);
      const alreadyAssigned = assignedByProgram.has(version.programId);
      const years = [...(yearsByProgram.get(version.programId) ?? [])].sort(
        (a, b) => b - a,
      );
      items.push({
        programId: version.programId,
        programCode: version.program.programCode,
        programName: version.programName,
        facultyName: version.program.faculty.unitName,
        activeVersionId: version.id,
        versionNumber: version.versionNumber,
        decisionNumber: version.decisionNumber,
        effectiveSemesterStartDate: dayOrNull(
          version.effectiveSemester?.startDate ?? null,
        ),
        alreadyAssigned,
        assignedVersionNumber: assignedByProgram.get(version.programId) ?? null,
        appliedIntakeYears: years,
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
    return this.prisma.$transaction(async (tx) => {
      const cohort = await tx.cohort.findUnique({
        where: { id: cohortId },
        select: { id: true, cohortCode: true },
      });
      if (!cohort) {
        throw new AppException(SEMESTER_ERRORS.COHORT_NOT_FOUND);
      }
      const semester = await requireSemesterStart(tx, dto.fromSemesterId);
      const [versions, existing] = await Promise.all([
        tx.programVersion.findMany({
          where: {
            id: { in: dto.versionIds },
            sourceRequestId: null,
            status: ProgramVersionStatus.ACTIVE,
            program: { status: ProgramStatus.ACTIVE },
          },
          select: {
            id: true,
            programId: true,
            effectiveSemester: { select: { startDate: true } },
          },
        }),
        tx.cohortVersion.findMany({
          where: { cohortId },
          select: {
            programVersionId: true,
            fromSemester: { select: { startDate: true } },
            programVersion: { select: { programId: true } },
          },
        }),
      ]);

      const existingVersionIds = new Set(
        existing.map((row) => row.programVersionId),
      );
      const existingProgramStartKeys = new Set(
        existing
          .filter((row) => row.fromSemester.startDate !== null)
          .map(
            (row) =>
              `${row.programVersion.programId}:${row.fromSemester.startDate!.getTime()}`,
          ),
      );

      const toCreate: {
        cohortId: string;
        programVersionId: string;
        fromSemesterId: string;
      }[] = [];
      const claimedPrograms = new Set<string>();
      const targetTime = semester.startDate.getTime();

      for (const version of versions) {
        if (claimedPrograms.has(version.programId)) continue;
        if (existingVersionIds.has(version.id)) continue;
        const startKey = `${version.programId}:${targetTime}`;
        if (existingProgramStartKeys.has(startKey)) continue;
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
      return toCohortDto(
        await this.prisma.cohort.update({ where: { id }, data }),
      );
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
  ): Promise<void> {
    const due = await tx.programVersion.findMany({
      where: {
        effectiveSemesterId: semesterId,
        status: ProgramVersionStatus.PENDING,
        effectiveSemester: { startDate: { lte: todayDate() } },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true },
    });
    for (const version of due) await this.activator.activate(tx, version.id);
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

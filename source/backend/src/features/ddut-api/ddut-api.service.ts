import type { Readable } from 'node:stream';
import { Injectable } from '@nestjs/common';
import {
  Prisma,
  ProgramStatus,
  ProgramVersionStatus,
  SyllabusStatus,
} from '../../generated/prisma/client.js';
import { toWireDecimal } from '../../shared/decimal/decimal.js';
import { AppException } from '../../shared/exception/app.exception.js';
import { mimeForPath } from '../../shared/files/attachment-types.js';
import { FileStorageService } from '../../shared/files/file-storage.service.js';
import { INTEGRATION_ERRORS } from '../../shared/integration-access/integration.errors.js';
import { toSkipTake } from '../../shared/pagination/page.js';
import { PrismaService } from '../../shared/prisma/prisma.service.js';
import { compareAssignmentsNewestFirst } from '../../shared/releases/cohort-version-schedule.js';
import { RELEASE_ERRORS } from '../../shared/releases/release.errors.js';
import { compareHeldVersionsDesc } from '../../shared/releases/version-number.js';
import { todayDate } from '../../shared/time/today.js';
import { DdutCoursesService } from './ddut-courses.service.js';
import type {
  DdutCohortListDto,
  DdutCourseCatalogPageDto,
  DdutCourseCatalogQueryDto,
  DdutCourseDetailDto,
  DdutMetaDto,
  DdutProgramCatalogItemDto,
  DdutProgramCatalogPageDto,
  DdutProgramCatalogQueryDto,
  DdutProgramVersionDto,
  DdutSemesterListDto,
  DdutSyllabusContentDto,
  DdutSyllabusDto,
  DdutSyllabusQueryDto,
  TimeAllocationDto,
} from './dto/ddut-api.dto.js';

const ISSUED: ProgramVersionStatus[] = [
  ProgramVersionStatus.PENDING,
  ProgramVersionStatus.ACTIVE,
  ProgramVersionStatus.HISTORICAL,
];

const VERSION_PRIORITY: Record<ProgramVersionStatus, number> = {
  ACTIVE: 0,
  PENDING: 1,
  HISTORICAL: 2,
  DRAFT: 3,
};

const MATERIAL_ORDER = [
  'SIGNED_SYLLABUS',
  'TEXTBOOK',
  'LECTURE_SLIDES',
  'OTHER',
];

const REQUISITE_TYPES = ['PRIOR', 'PREREQUISITE', 'COREQUISITE'] as const;
type RequisiteType = (typeof REQUISITE_TYPES)[number];

const TIME_ALLOCATION_KEYS = [
  'theory',
  'pbl',
  'practice',
  'internship',
  'project',
  'selfStudy',
] as const;

const meta = (): DdutMetaDto => ({
  apiVersion: 'v1',
  evaluatedAt: new Date().toISOString(),
});

function issuedPin(
  syllabus: {
    id: string;
    courseId: string;
    status: SyllabusStatus;
    revisionNumber: number | null;
    sourceRequestId: string | null;
  } | null,
  courseId: string,
): string | null {
  if (
    !syllabus ||
    syllabus.courseId !== courseId ||
    syllabus.status === SyllabusStatus.DRAFT ||
    syllabus.revisionNumber === null ||
    syllabus.sourceRequestId !== null
  ) {
    return null;
  }
  return syllabus.id;
}

function matchesCatalogSearch(
  item: Pick<
    DdutProgramCatalogItemDto,
    'programCode' | 'programName' | 'majorName'
  >,
  search?: string,
): boolean {
  const needle = search?.trim().toLowerCase();
  if (!needle) return true;
  return (
    item.programCode.toLowerCase().includes(needle) ||
    item.programName.toLowerCase().includes(needle) ||
    item.majorName.toLowerCase().includes(needle)
  );
}

function sanitizeTimeAllocation(value: unknown): TimeAllocationDto | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  const source = value as Record<string, unknown>;
  const out: TimeAllocationDto = {};
  let hasAny = false;
  for (const key of TIME_ALLOCATION_KEYS) {
    if (!Object.hasOwn(source, key)) continue;
    const raw = source[key];
    if (
      raw === null ||
      typeof raw === 'string' ||
      (typeof raw === 'number' && Number.isFinite(raw))
    ) {
      out[key] = raw;
      hasAny = true;
    }
  }
  return hasAny ? out : null;
}

// Read-only partner API for dDUT: semesters, cohorts, programs, courses, versions, and pinned syllabi.
@Injectable()
export class DdutApiService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly courses: DdutCoursesService,
    private readonly files?: FileStorageService,
  ) {}

  async listSemesters(): Promise<DdutSemesterListDto> {
    const today = todayDate();
    const rows = await this.prisma.semester.findMany({
      orderBy: [
        { startDate: { sort: 'desc', nulls: 'last' } },
        { semesterCode: 'desc' },
      ],
      select: {
        semesterCode: true,
        academicYear: true,
        termInYear: true,
        startDate: true,
        startDateEstimated: true,
      },
    });
    return {
      meta: meta(),
      items: rows.map((row) => ({
        semesterCode: row.semesterCode,
        academicYear: row.academicYear,
        termInYear: row.termInYear,
        startDate: row.startDate
          ? row.startDate.toISOString().slice(0, 10)
          : null,
        startDateEstimated: row.startDateEstimated,
        isStarted:
          row.startDate !== null && row.startDate.getTime() <= today.getTime(),
      })),
    };
  }

  async listCohorts(): Promise<DdutCohortListDto> {
    const rows = await this.prisma.cohort.findMany({
      orderBy: [{ intakeYear: 'desc' }, { cohortCode: 'desc' }],
      select: {
        cohortCode: true,
        intakeYear: true,
        versions: {
          where: {
            disabledAt: null,
            programVersion: {
              status: { in: ISSUED },
              publishedAt: { not: null },
              versionNumber: { not: null },
              program: { status: ProgramStatus.ACTIVE },
            },
          },
          select: {
            programVersion: { select: { programId: true } },
          },
        },
      },
    });
    return {
      meta: meta(),
      items: rows.map((row) => {
        const distinctProgramIds = new Set(
          row.versions.map((entry) => entry.programVersion.programId),
        );
        return {
          cohortCode: row.cohortCode,
          intakeYear: row.intakeYear,
          programCount: distinctProgramIds.size,
        };
      }),
    };
  }

  async programCatalog(
    query: DdutProgramCatalogQueryDto,
  ): Promise<DdutProgramCatalogPageDto> {
    const explicitSemesterCode = query.semesterCode?.trim() || undefined;
    const targetSemester =
      await this.resolveTargetSemester(explicitSemesterCode);

    if (query.cohortCode) {
      return this.programCatalogForCohort(query, targetSemester);
    }

    if (explicitSemesterCode && !targetSemester?.startDate) {
      throw new AppException(RELEASE_ERRORS.SEMESTER_START_UNKNOWN);
    }

    const semesterFilterDate = explicitSemesterCode
      ? targetSemester!.startDate!
      : null;

    const versionWhere: Prisma.ProgramVersionWhereInput = {
      status: { in: ISSUED },
      publishedAt: { not: null },
      versionNumber: { not: null },
      ...(semesterFilterDate
        ? {
            effectiveSemester: {
              startDate: { lte: semesterFilterDate },
            },
          }
        : {}),
    };

    const where: Prisma.ProgramWhereInput = {
      status: ProgramStatus.ACTIVE,
      versions: { some: versionWhere },
      ...(query.facultyCode && {
        faculty: {
          unitCode: { equals: query.facultyCode, mode: 'insensitive' },
        },
      }),
    };

    const rows = await this.prisma.program.findMany({
      where,
      orderBy: { programCode: 'asc' },
      select: {
        programCode: true,
        faculty: { select: { unitCode: true, unitName: true } },
        versions: {
          where: versionWhere,
          select: {
            id: true,
            programName: true,
            majorCode: true,
            majorName: true,
            versionNumber: true,
            status: true,
            decisionNumber: true,
            totalCredits: true,
            publishedAt: true,
            effectiveSemester: {
              select: { semesterCode: true, startDate: true },
            },
            _count: { select: { tracks: true } },
          },
        },
      },
    });

    const resolvedItems: DdutProgramCatalogItemDto[] = [];
    for (const row of rows) {
      const candidates = row.versions.filter((version) => {
        if (!version.versionNumber) return false;
        if (!semesterFilterDate) return true;
        return (
          version.effectiveSemester?.startDate != null &&
          version.effectiveSemester.startDate.getTime() <=
            semesterFilterDate.getTime()
        );
      });

      const sorted = [...candidates].sort((a, b) => {
        if (semesterFilterDate) {
          const dateDiff =
            b.effectiveSemester!.startDate!.getTime() -
            a.effectiveSemester!.startDate!.getTime();
          if (dateDiff !== 0) return dateDiff;
          return compareHeldVersionsDesc(a, b);
        }
        const priorityDiff =
          VERSION_PRIORITY[a.status] - VERSION_PRIORITY[b.status];
        if (priorityDiff !== 0) return priorityDiff;
        return compareHeldVersionsDesc(a, b);
      });

      const chosen = sorted[0];
      if (!chosen || !chosen.versionNumber) continue;
      resolvedItems.push({
        programCode: row.programCode,
        programName: chosen.programName,
        majorCode: chosen.majorCode,
        majorName: chosen.majorName,
        facultyCode: row.faculty.unitCode,
        facultyName: row.faculty.unitName,
        versionNumber: chosen.versionNumber,
        versionStatus:
          chosen.status as DdutProgramCatalogItemDto['versionStatus'],
        decisionNumber: chosen.decisionNumber,
        effectiveSemesterCode: chosen.effectiveSemester?.semesterCode ?? null,
        totalCredits: toWireDecimal(chosen.totalCredits),
        trackCount: chosen._count.tracks,
      });
    }

    const filtered = resolvedItems
      .filter((item) => matchesCatalogSearch(item, query.search))
      .sort((a, b) => a.programCode.localeCompare(b.programCode));

    const { skip, take } = toSkipTake(query);
    return {
      meta: meta(),
      cohortCode: null,
      semesterCode: targetSemester?.semesterCode ?? null,
      items: filtered.slice(skip, skip + take),
      total: filtered.length,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  private async resolveTargetSemester(semesterCode?: string) {
    if (semesterCode) {
      const found = await this.prisma.semester.findFirst({
        where: {
          semesterCode: { equals: semesterCode.trim(), mode: 'insensitive' },
        },
        select: { semesterCode: true, startDate: true },
      });
      if (!found) throw new AppException(INTEGRATION_ERRORS.SEMESTER_NOT_FOUND);
      return found;
    }
    const today = todayDate();
    return (
      (await this.prisma.semester.findFirst({
        where: { startDate: { lte: today } },
        orderBy: [{ startDate: 'desc' }, { semesterCode: 'desc' }],
        select: { semesterCode: true, startDate: true },
      })) ??
      (await this.prisma.semester.findFirst({
        where: { startDate: { not: null } },
        orderBy: [{ startDate: 'asc' }, { semesterCode: 'asc' }],
        select: { semesterCode: true, startDate: true },
      }))
    );
  }

  private async programCatalogForCohort(
    query: DdutProgramCatalogQueryDto,
    targetSemester: { semesterCode: string; startDate: Date | null } | null,
  ): Promise<DdutProgramCatalogPageDto> {
    if (targetSemester && !targetSemester.startDate) {
      throw new AppException(RELEASE_ERRORS.SEMESTER_START_UNKNOWN);
    }

    const cohort = await this.prisma.cohort.findFirst({
      where: {
        cohortCode: { equals: query.cohortCode!.trim(), mode: 'insensitive' },
      },
      select: { id: true, cohortCode: true },
    });
    if (!cohort) throw new AppException(INTEGRATION_ERRORS.COHORT_NOT_FOUND);

    const assignments = await this.prisma.cohortVersion.findMany({
      where: {
        cohortId: cohort.id,
        disabledAt: null,
        programVersion: {
          status: { in: ISSUED },
          publishedAt: { not: null },
          versionNumber: { not: null },
          program: {
            status: ProgramStatus.ACTIVE,
            ...(query.facultyCode && {
              faculty: {
                unitCode: { equals: query.facultyCode, mode: 'insensitive' },
              },
            }),
          },
        },
      },
      select: {
        id: true,
        createdAt: true,
        fromSemester: { select: { semesterCode: true, startDate: true } },
        programVersion: {
          select: {
            programName: true,
            majorCode: true,
            majorName: true,
            versionNumber: true,
            status: true,
            decisionNumber: true,
            totalCredits: true,
            effectiveSemester: { select: { semesterCode: true } },
            _count: { select: { tracks: true } },
            program: {
              select: {
                programCode: true,
                faculty: { select: { unitCode: true, unitName: true } },
              },
            },
          },
        },
      },
    });

    type StartedAssignment = Omit<(typeof assignments)[number], 'fromSemester'> & {
      fromSemester: { semesterCode: string; startDate: Date };
    };

    const eligible: StartedAssignment[] = [];
    for (const row of assignments) {
      if (!row.programVersion.versionNumber) continue;
      if (!row.fromSemester.startDate) {
        throw new AppException(RELEASE_ERRORS.SEMESTER_START_UNKNOWN);
      }
      if (
        targetSemester?.startDate &&
        row.fromSemester.startDate.getTime() >
          targetSemester.startDate.getTime()
      ) {
        continue;
      }
      eligible.push({
        ...row,
        fromSemester: {
          semesterCode: row.fromSemester.semesterCode,
          startDate: row.fromSemester.startDate,
        },
      });
    }

    const latestByProgram = new Map<string, StartedAssignment>();
    for (const row of eligible) {
      const code = row.programVersion.program.programCode;
      const existing = latestByProgram.get(code);
      if (!existing || compareAssignmentsNewestFirst(row, existing) < 0) {
        latestByProgram.set(code, row);
      }
    }

    const allItems: DdutProgramCatalogItemDto[] = [...latestByProgram.values()]
      .map((row) => {
        const version = row.programVersion;
        return {
          programCode: version.program.programCode,
          programName: version.programName,
          majorCode: version.majorCode,
          majorName: version.majorName,
          facultyCode: version.program.faculty.unitCode,
          facultyName: version.program.faculty.unitName,
          versionNumber: version.versionNumber!,
          versionStatus:
            version.status as DdutProgramCatalogItemDto['versionStatus'],
          decisionNumber: version.decisionNumber,
          effectiveSemesterCode:
            row.fromSemester.semesterCode ??
            version.effectiveSemester?.semesterCode ??
            null,
          totalCredits: toWireDecimal(version.totalCredits),
          trackCount: version._count.tracks,
        };
      })
      .filter((item) => matchesCatalogSearch(item, query.search))
      .sort((a, b) => a.programCode.localeCompare(b.programCode));

    const { skip, take } = toSkipTake(query);
    return {
      meta: meta(),
      cohortCode: cohort.cohortCode,
      semesterCode: targetSemester?.semesterCode ?? null,
      items: allItems.slice(skip, skip + take),
      total: allItems.length,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  courseCatalog(
    query: DdutCourseCatalogQueryDto,
  ): Promise<DdutCourseCatalogPageDto> {
    return this.courses.listCatalog(query);
  }

  courseDetail(courseCode: string): Promise<DdutCourseDetailDto> {
    return this.courses.courseDetail(courseCode);
  }

  async programVersion(
    programCode: string,
    versionNumber: string,
  ): Promise<DdutProgramVersionDto> {
    const version = await this.prisma.programVersion.findFirst({
      where: {
        program: { programCode: programCode.trim() },
        versionNumber,
        status: { in: ISSUED },
        publishedAt: { not: null },
      },
      select: {
        programName: true,
        majorCode: true,
        majorName: true,
        versionNumber: true,
        status: true,
        decisionNumber: true,
        semesterCount: true,
        totalCredits: true,
        compulsoryCredits: true,
        electiveCredits: true,
        publishedAt: true,
        program: { select: { programCode: true } },
        effectiveSemester: { select: { semesterCode: true } },
        tracks: {
          orderBy: [{ sortOrder: 'asc' }, { trackCode: 'asc' }],
          select: {
            trackCode: true,
            trackName: true,
            englishName: true,
            description: true,
            sortOrder: true,
            compulsoryCredits: true,
            electiveCredits: true,
          },
        },
        electiveGroups: {
          orderBy: { groupCode: 'asc' },
          select: {
            groupCode: true,
            groupName: true,
            minCredits: true,
            minCourses: true,
          },
        },
        plos: {
          orderBy: [{ sortOrder: 'asc' }, { ploCode: 'asc' }],
          select: {
            ploCode: true,
            description: true,
            competencyGroup: true,
            sortOrder: true,
          },
        },
        curriculumItems: {
          orderBy: [{ plannedSemester: 'asc' }, { sortOrder: 'asc' }],
          select: {
            courseId: true,
            track: { select: { trackCode: true, trackName: true } },
            plannedSemester: true,
            sortOrder: true,
            blockSymbol: true,
            isElective: true,
            htDa: true,
            tqDa: true,
            minStudiedScore: true,
            minTransferScore: true,
            note: true,
            courseNameSnapshot: true,
            creditsSnapshot: true,
            syllabus: {
              select: {
                id: true,
                courseId: true,
                status: true,
                revisionNumber: true,
                sourceRequestId: true,
              },
            },
            electiveGroup: { select: { groupCode: true, groupName: true } },
            course: {
              select: { courseCode: true, courseName: true, credits: true },
            },
            requisites: {
              where: { relationType: { in: [...REQUISITE_TYPES] } },
              orderBy: [{ relationType: 'asc' }],
              select: {
                relationType: true,
                minScore: true,
                sourceCourse: {
                  select: { courseCode: true, courseName: true },
                },
              },
            },
          },
        },
      },
    });
    if (!version) throw new AppException(INTEGRATION_ERRORS.PROGRAM_NOT_FOUND);
    const semesters = new Map<number, DdutProgramVersionDto['semesters'][0]>();
    for (const item of version.curriculumItems) {
      const term = semesters.get(item.plannedSemester) ?? {
        plannedSemester: item.plannedSemester,
        items: [],
      };
      term.items.push({
        trackCode: item.track?.trackCode ?? null,
        trackName: item.track?.trackName ?? null,
        course: {
          courseCode: item.course.courseCode,
          courseName: item.courseNameSnapshot ?? item.course.courseName,
        },
        credits: toWireDecimal(item.creditsSnapshot ?? item.course.credits),
        sortOrder: item.sortOrder,
        blockSymbol: item.blockSymbol,
        isElective: item.isElective,
        electiveGroupCode: item.electiveGroup?.groupCode ?? null,
        electiveGroupName: item.electiveGroup?.groupName ?? null,
        htDa: item.htDa,
        tqDa: item.tqDa,
        minStudiedScore: decimalOrNull(item.minStudiedScore),
        minTransferScore: decimalOrNull(item.minTransferScore),
        note: item.note,
        hasSyllabus: issuedPin(item.syllabus, item.courseId) !== null,
        requisites: item.requisites.map((requisite) => ({
          sourceCourse: requisite.sourceCourse,
          relationType: requisite.relationType as RequisiteType,
          minScore: decimalOrNull(requisite.minScore),
        })),
      });
      semesters.set(item.plannedSemester, term);
    }
    return {
      meta: meta(),
      programCode: version.program.programCode,
      programName: version.programName,
      majorCode: version.majorCode,
      majorName: version.majorName,
      versionNumber,
      status: version.status as DdutProgramVersionDto['status'],
      decisionNumber: version.decisionNumber,
      semesterCount: version.semesterCount,
      totalCredits: toWireDecimal(version.totalCredits),
      compulsoryCredits: toWireDecimal(version.compulsoryCredits),
      electiveCredits: toWireDecimal(version.electiveCredits),
      publishedAt: version.publishedAt!.toISOString(),
      effectiveSemesterCode: version.effectiveSemester?.semesterCode ?? null,
      tracks: (version.tracks ?? []).map((track) => ({
        trackCode: track.trackCode,
        trackName: track.trackName,
        englishName: track.englishName,
        description: track.description,
        sortOrder: track.sortOrder,
        compulsoryCredits: decimalOrNull(track.compulsoryCredits),
        electiveCredits: decimalOrNull(track.electiveCredits),
      })),
      semesters: [...semesters.values()],
      electiveGroups: version.electiveGroups.map((group) => ({
        ...group,
        minCredits: decimalOrNull(group.minCredits),
      })),
      plos: version.plos,
    };
  }

  async syllabus(
    courseCode: string,
    query: Partial<DdutSyllabusQueryDto>,
  ): Promise<DdutSyllabusDto> {
    const resolved = await this.resolvePinnedSyllabus(courseCode, query);
    return {
      meta: meta(),
      context: {
        programCode: resolved.programCode,
        versionNumber: resolved.versionNumber,
      },
      syllabus: await this.readPinnedSyllabus(resolved.pin, resolved.item),
    };
  }

  async openSyllabusAttachment(
    courseCode: string,
    fileName: string,
    query: Partial<DdutSyllabusQueryDto>,
  ): Promise<{ stream: Readable; fileName: string; mime: string }> {
    const resolved = await this.resolvePinnedSyllabus(courseCode, query);
    const matches = await this.prisma.syllabusAttachment.findMany({
      where: { syllabusId: resolved.pin, fileName },
      take: 2,
      select: { fileName: true, filePath: true },
    });
    if (matches.length > 1) {
      throw new AppException(INTEGRATION_ERRORS.ATTACHMENT_NAME_AMBIGUOUS);
    }
    const row = matches[0];
    if (!row || !this.files) {
      throw new AppException(INTEGRATION_ERRORS.ATTACHMENT_NOT_FOUND);
    }
    const { stream } = await this.files.open(row.filePath);
    return { stream, fileName: row.fileName, mime: mimeForPath(row.filePath) };
  }

  private async resolvePinnedSyllabus(
    courseCode: string,
    query: Partial<DdutSyllabusQueryDto>,
  ) {
    if (!query.program?.trim() || !query.programVersion) {
      throw new AppException(INTEGRATION_ERRORS.SELECTOR_REQUIRED);
    }
    const programCode = query.program.trim();
    const version = await this.prisma.programVersion.findFirst({
      where: {
        program: { programCode },
        versionNumber: query.programVersion,
        status: { in: ISSUED },
        publishedAt: { not: null },
      },
      select: { id: true, versionNumber: true },
    });
    if (!version) throw new AppException(INTEGRATION_ERRORS.PROGRAM_NOT_FOUND);
    const item = await this.prisma.curriculumItem.findFirst({
      where: {
        versionId: version.id,
        course: {
          courseCode: { equals: courseCode.trim(), mode: 'insensitive' },
        },
        ...(query.trackCode && {
          track: { trackCode: query.trackCode.trim() },
        }),
      },
      orderBy: [
        { trackId: { sort: 'asc', nulls: 'first' } },
        { sortOrder: 'asc' },
        { id: 'asc' },
      ],
      select: {
        courseId: true,
        courseNameSnapshot: true,
        creditsSnapshot: true,
        syllabus: {
          select: {
            id: true,
            courseId: true,
            status: true,
            revisionNumber: true,
            sourceRequestId: true,
          },
        },
      },
    });
    if (!item) throw new AppException(INTEGRATION_ERRORS.COURSE_NOT_IN_PROGRAM);
    const pin = issuedPin(item.syllabus, item.courseId);
    if (!pin) throw new AppException(INTEGRATION_ERRORS.SYLLABUS_NOT_ISSUED);
    return {
      programCode,
      versionNumber: query.programVersion,
      pin,
      item,
    };
  }

  private async readPinnedSyllabus(
    syllabusId: string,
    item: {
      courseNameSnapshot: string | null;
      creditsSnapshot: Prisma.Decimal | null;
    },
  ): Promise<DdutSyllabusContentDto> {
    const syllabus = await this.prisma.syllabus.findUniqueOrThrow({
      where: { id: syllabusId },
      select: {
        revisionNumber: true,
        publishedAt: true,
        courseDescription: true,
        objectives: true,
        teachingMethods: true,
        assessmentMethods: true,
        references: true,
        primaryReferences: true,
        studentDuties: true,
        academicEthics: true,
        otherContent: true,
        timeAllocation: true,
        course: {
          select: {
            courseCode: true,
            courseName: true,
            credits: true,
            lecturers: {
              orderBy: [
                { isPrimary: 'desc' },
                { lecturer: { fullName: 'asc' } },
              ],
              select: {
                isPrimary: true,
                lecturer: {
                  select: {
                    fullName: true,
                    email: true,
                    orgUnit: { select: { unitName: true } },
                  },
                },
              },
            },
          },
        },
        clos: {
          orderBy: [{ sortOrder: 'asc' }, { cloCode: 'asc' }],
          select: { cloCode: true, description: true },
        },
        weeklyContents: {
          orderBy: { sortOrder: 'asc' },
          select: { weekLabel: true, content: true },
        },
        assessmentComponents: {
          orderBy: { componentCode: 'asc' },
          select: {
            componentCode: true,
            componentName: true,
            weight: true,
            assessmentForm: true,
          },
        },
        attachments: {
          orderBy: { recordedAt: 'desc' },
          select: {
            fileName: true,
            materialKind: true,
            sizeBytes: true,
          },
        },
      },
    });
    return {
      courseCode: syllabus.course.courseCode,
      courseName: item.courseNameSnapshot ?? syllabus.course.courseName,
      credits: toWireDecimal(item.creditsSnapshot ?? syllabus.course.credits),
      revisionNumber: syllabus.revisionNumber!,
      publishedAt: syllabus.publishedAt?.toISOString() ?? null,
      courseDescription: syllabus.courseDescription,
      objectives: syllabus.objectives,
      teachingMethods: syllabus.teachingMethods,
      assessmentMethods: syllabus.assessmentMethods,
      references: syllabus.references,
      primaryReferences: syllabus.primaryReferences ?? null,
      studentDuties: syllabus.studentDuties ?? null,
      academicEthics: syllabus.academicEthics ?? null,
      otherContent: syllabus.otherContent ?? null,
      timeAllocation: sanitizeTimeAllocation(syllabus.timeAllocation),
      lecturers: (syllabus.course.lecturers ?? []).map((entry) => ({
        fullName: entry.lecturer.fullName,
        email: entry.lecturer.email,
        department: entry.lecturer.orgUnit?.unitName ?? null,
        isPrimary: entry.isPrimary,
      })),
      clos: syllabus.clos,
      weeks: syllabus.weeklyContents,
      assessments: syllabus.assessmentComponents.map((component) => ({
        componentCode: component.componentCode,
        componentName: component.componentName,
        weight: toWireDecimal(component.weight),
        assessmentForm: component.assessmentForm,
      })),
      attachments: [...syllabus.attachments].sort(
        (a, b) =>
          MATERIAL_ORDER.indexOf(a.materialKind) -
          MATERIAL_ORDER.indexOf(b.materialKind),
      ),
    };
  }
}

function decimalOrNull(value: Prisma.Decimal | null): string | null {
  return value === null ? null : toWireDecimal(value);
}

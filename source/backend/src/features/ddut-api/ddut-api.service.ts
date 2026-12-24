import { Injectable } from '@nestjs/common';
import {
  Prisma,
  ProgramVersionStatus,
  SyllabusStatus,
} from '../../generated/prisma/client.js';
import { toWireDecimal } from '../../shared/decimal/decimal.js';
import { AppException } from '../../shared/exception/app.exception.js';
import { INTEGRATION_ERRORS } from '../../shared/integration-access/integration.errors.js';
import { PrismaService } from '../../shared/prisma/prisma.service.js';
import { DdutCoursesService } from './ddut-courses.service.js';
import type {
  DdutCourseCatalogPageDto,
  DdutCourseCatalogQueryDto,
  DdutCourseDetailDto,
  DdutMetaDto,
  DdutProgramVersionDto,
  DdutSyllabusContentDto,
  DdutSyllabusDto,
  DdutSyllabusQueryDto,
} from './dto/ddut-api.dto.js';

const ISSUED: ProgramVersionStatus[] = [
  ProgramVersionStatus.PENDING,
  ProgramVersionStatus.ACTIVE,
  ProgramVersionStatus.HISTORICAL,
];

const REQUISITE_TYPES = ['PRIOR', 'PREREQUISITE', 'COREQUISITE'] as const;
type RequisiteType = (typeof REQUISITE_TYPES)[number];

const meta = (): DdutMetaDto => ({
  apiVersion: 'v1',
  evaluatedAt: new Date().toISOString(),
});

function issuedPin(
  syllabus: {
    id: string;
    status: SyllabusStatus;
    revisionNumber: number | null;
  } | null,
): string | null {
  if (
    !syllabus ||
    syllabus.status === SyllabusStatus.DRAFT ||
    syllabus.revisionNumber === null
  ) {
    return null;
  }
  return syllabus.id;
}

// Read-only partner API for dDUT: courses, program versions, and pinned syllabi.
@Injectable()
export class DdutApiService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly courses: DdutCoursesService,
  ) {}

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
            track: { select: { trackCode: true } },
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
              select: { id: true, status: true, revisionNumber: true },
            },
            electiveGroup: { select: { groupCode: true } },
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
        course: {
          courseCode: item.course.courseCode,
          courseName: item.courseNameSnapshot ?? item.course.courseName,
        },
        credits: toWireDecimal(item.creditsSnapshot ?? item.course.credits),
        sortOrder: item.sortOrder,
        blockSymbol: item.blockSymbol,
        isElective: item.isElective,
        electiveGroupCode: item.electiveGroup?.groupCode ?? null,
        htDa: item.htDa,
        tqDa: item.tqDa,
        minStudiedScore: decimalOrNull(item.minStudiedScore),
        minTransferScore: decimalOrNull(item.minTransferScore),
        note: item.note,
        hasSyllabus: issuedPin(item.syllabus) !== null,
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
        courseNameSnapshot: true,
        creditsSnapshot: true,
        syllabus: { select: { id: true, status: true, revisionNumber: true } },
      },
    });
    if (!item) throw new AppException(INTEGRATION_ERRORS.COURSE_NOT_IN_PROGRAM);
    const pin = issuedPin(item.syllabus);
    if (!pin) throw new AppException(INTEGRATION_ERRORS.SYLLABUS_NOT_ISSUED);
    return {
      meta: meta(),
      context: {
        programCode,
        versionNumber: query.programVersion,
      },
      syllabus: await this.readPinnedSyllabus(pin, item),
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
        course: {
          select: { courseCode: true, courseName: true, credits: true },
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
      clos: syllabus.clos,
      weeks: syllabus.weeklyContents,
      assessments: syllabus.assessmentComponents.map((component) => ({
        componentCode: component.componentCode,
        componentName: component.componentName,
        weight: toWireDecimal(component.weight),
        assessmentForm: component.assessmentForm,
      })),
      attachments: syllabus.attachments,
    };
  }
}

function decimalOrNull(value: Prisma.Decimal | null): string | null {
  return value === null ? null : toWireDecimal(value);
}

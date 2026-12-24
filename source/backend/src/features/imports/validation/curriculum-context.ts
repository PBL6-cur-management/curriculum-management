import {
  CourseRelationType,
  CourseStatus,
  type Course,
  type CurriculumItem,
  type Prisma,
  type ProgramVersion,
} from '../../../generated/prisma/client.js';
import {
  CYCLE_CHECKED_TYPES,
  type RequisiteEdge,
} from '../../../shared/courses/requisite-graph.js';
import { itemKey } from '../sheets/curriculum.sheet.js';
import type { WarningGroup } from '../../../shared/curriculum/curriculum-warnings.js';

export type CurriculumCourseRow = Pick<
  Course,
  'id' | 'courseCode' | 'courseName' | 'credits' | 'status'
>;
export type ExistingItemRow = Pick<
  CurriculumItem,
  | 'id'
  | 'plannedSemester'
  | 'electiveGroupId'
  | 'courseId'
  | 'trackId'
  | 'isCore'
  | 'minStudiedScore'
  | 'minTransferScore'
> & {
  courseCode: string;
  requisites: {
    sourceCourseId: string;
    relationType: CourseRelationType;
    minScore: Prisma.Decimal | null;
  }[];
};
export interface CurriculumContext {
  version: Pick<
    ProgramVersion,
    | 'id'
    | 'semesterCount'
    | 'compulsoryCredits'
    | 'electiveCredits'
    | 'totalCredits'
  >;
  program: { programCode: string; programName: string; majorCode: string };
  coursesByCode: Map<string, CurriculumCourseRow>;
  existingItems: Map<string, ExistingItemRow>;
  tracks: { id: string; trackCode: string }[];
  groups: (WarningGroup & { trackId: string | null })[];
  catalogEdges: RequisiteEdge[];
  catalogMinScores: Map<string, Prisma.Decimal>;
}

export async function loadCurriculumContext(
  client: Prisma.TransactionClient,
  versionId: string,
  codes: readonly string[],
): Promise<CurriculumContext> {
  const [version, courses, existing, groups, relations] = await Promise.all([
    client.programVersion.findUniqueOrThrow({
      where: { id: versionId },
      include: {
        program: { select: { programCode: true } },
        tracks: { select: { id: true, trackCode: true } },
      },
    }),
    client.course.findMany({
      where: {
        OR: [
          { courseCode: { in: [...codes] } },
          {
            relationsAsSource: {
              some: { relationType: { in: [...CYCLE_CHECKED_TYPES] } },
            },
          },
          {
            relationsAsTarget: {
              some: { relationType: { in: [...CYCLE_CHECKED_TYPES] } },
            },
          },
        ],
      },
      select: {
        id: true,
        courseCode: true,
        courseName: true,
        credits: true,
        status: true,
      },
    }),
    client.curriculumItem.findMany({
      where: { versionId },
      select: {
        id: true,
        courseId: true,
        trackId: true,
        isCore: true,
        minStudiedScore: true,
        minTransferScore: true,
        requisites: {
          select: { sourceCourseId: true, relationType: true, minScore: true },
        },
        plannedSemester: true,
        electiveGroupId: true,
        course: { select: { courseCode: true } },
      },
    }),
    client.electiveGroup.findMany({
      where: { versionId },
      select: {
        id: true,
        trackId: true,
        groupCode: true,
        minCredits: true,
        minCourses: true,
      },
    }),
    client.courseRelation.findMany({
      where: {
        relationType: { in: [...CYCLE_CHECKED_TYPES] },
        sourceCourse: { status: { not: CourseStatus.CANCELLED } },
        targetCourse: { status: { not: CourseStatus.CANCELLED } },
      },
      select: {
        sourceCourseId: true,
        targetCourseId: true,
        relationType: true,
        minScore: true,
      },
    }),
  ]);
  return {
    version,
    program: {
      programCode: version.program.programCode,
      programName: version.programName,
      majorCode: version.majorCode,
    },
    coursesByCode: new Map(
      courses.map((course) => [course.courseCode, course]),
    ),
    existingItems: new Map(
      existing.map(({ course, ...item }) => [
        itemKey(item),
        { ...item, courseCode: course.courseCode },
      ]),
    ),
    tracks: version.tracks,
    groups,
    catalogEdges: relations.map(({ sourceCourseId, targetCourseId }) => ({
      sourceCourseId,
      targetCourseId,
    })),
    catalogMinScores: new Map(
      relations
        .filter(
          (relation) =>
            relation.relationType === CourseRelationType.PREREQUISITE &&
            relation.minScore !== null,
        )
        .map((relation) => [
          `${relation.sourceCourseId}>${relation.targetCourseId}`,
          relation.minScore!,
        ]),
    ),
  };
}

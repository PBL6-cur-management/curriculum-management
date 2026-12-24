import {
  ProgramVersionStatus,
  SyllabusStatus,
  type Prisma,
} from '../../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';

export interface CurrentRevision {
  id: string;
  revisionNumber: number;
  status: SyllabusStatus;
}

// A curriculum row as far as syllabus lookup is concerned.
export interface RevisionItem {
  id: string;
  courseId: string;
  syllabusId: string | null;
}

type Db = Pick<PrismaService, 'syllabus' | 'curriculumItem'>;

const REVISION_SELECT = {
  id: true,
  courseId: true,
  revisionNumber: true,
  status: true,
} as const satisfies Prisma.SyllabusSelect;

// Only a Draft may preview the course's Published-else-Draft revision. Callers reading
// a single version can supply its status. Otherwise verify draft ownership in the query.
export async function revisionForItems(
  db: Db,
  items: readonly RevisionItem[],
  versionStatus?: ProgramVersionStatus,
): Promise<Map<string, CurrentRevision | null>> {
  const result = new Map<string, CurrentRevision | null>();
  if (items.length === 0) return result;
  const pinnedIds = [
    ...new Set(
      items.flatMap((item) => (item.syllabusId ? [item.syllabusId] : [])),
    ),
  ];
  const pins = pinnedIds.length
    ? await db.syllabus.findMany({
        where: {
          id: { in: pinnedIds },
          sourceRequestId: null,
          status: {
            in: [
              SyllabusStatus.PUBLISHED,
              SyllabusStatus.PENDING,
              SyllabusStatus.HISTORICAL,
            ],
          },
        },
        select: REVISION_SELECT,
      })
    : [];
  const pinById = new Map(pins.map((row) => [row.id, row]));
  const fallback = await draftPreviews(db, items, versionStatus);
  for (const item of items) {
    if (!item.syllabusId) {
      result.set(item.id, fallback.get(item.id) ?? null);
      continue;
    }
    const pin = pinById.get(item.syllabusId);
    result.set(
      item.id,
      pin?.courseId === item.courseId && pin.status !== SyllabusStatus.DRAFT
        ? toRevision(pin)
        : null,
    );
  }
  return result;
}

async function draftPreviews(
  db: Db,
  items: readonly RevisionItem[],
  versionStatus?: ProgramVersionStatus,
): Promise<Map<string, CurrentRevision>> {
  const byItem = new Map<string, CurrentRevision>();
  if (
    versionStatus !== undefined &&
    versionStatus !== ProgramVersionStatus.DRAFT
  )
    return byItem;
  const unpinned = items.filter((item) => !item.syllabusId);
  if (!unpinned.length) return byItem;

  const courseIds = new Set(unpinned.map((item) => item.courseId));
  const draftRows = {
    id: { in: unpinned.map((item) => item.id) },
    syllabusId: null,
    version: { status: ProgramVersionStatus.DRAFT },
  } satisfies Prisma.CurriculumItemWhereInput;
  // With repeated courses, a draft match for one item cannot authorize its siblings.
  const draftCourses =
    versionStatus === undefined && courseIds.size !== unpinned.length
      ? new Map(
          (
            await db.curriculumItem.findMany({
              where: draftRows,
              select: { id: true, courseId: true },
            })
          ).map((row) => [row.id, row.courseId]),
        )
      : null;
  if (draftCourses?.size === 0) return byItem;
  const rows = await db.syllabus.findMany({
    where: {
      courseId: { in: [...courseIds] },
      ...(versionStatus === undefined && {
        course: { curriculumItems: { some: draftRows } },
      }),
      status: { in: [SyllabusStatus.PUBLISHED, SyllabusStatus.DRAFT] },
      // A request's working copy is not a revision of the course.
      sourceRequestId: null,
    },
    select: REVISION_SELECT,
  });
  const byCourse = new Map<string, CurrentRevision>();
  for (const row of rows) {
    const revision = toRevision(row);
    if (!revision) continue;
    if (
      !byCourse.has(row.courseId) ||
      revision.status === SyllabusStatus.PUBLISHED
    ) {
      byCourse.set(row.courseId, revision);
    }
  }
  for (const item of unpinned) {
    if (draftCourses && draftCourses.get(item.id) !== item.courseId) continue;
    const revision = byCourse.get(item.courseId);
    if (revision) byItem.set(item.id, revision);
  }
  return byItem;
}

function toRevision(row: {
  id: string;
  revisionNumber: number | null;
  status: SyllabusStatus;
}): CurrentRevision | null {
  return row.revisionNumber === null
    ? null
    : { id: row.id, revisionNumber: row.revisionNumber, status: row.status };
}

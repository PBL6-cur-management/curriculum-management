import {
  ProgramVersionStatus,
  type Prisma,
} from '../../generated/prisma/client.js';
import { programCredits } from '../../shared/curriculum/program-credits.js';
import { rowCredits } from '../../shared/curriculum/row-course.js';
import type { PrismaService } from '../../shared/prisma/prisma.service.js';

type Db = PrismaService | Prisma.TransactionClient;

// Keeps a DRAFT version's declared credit totals aligned with the curriculum frame
// whenever courses, elective groups, or tracks change (the CR diff compares against the base version).
export async function syncDraftVersionCredits(
  db: Db,
  versionId: string,
): Promise<void> {
  if (
    !db.curriculumItem?.findMany ||
    !db.electiveGroup?.findMany ||
    !db.programVersion?.updateMany
  ) {
    return;
  }
  const [rows, groups, tracks] = await Promise.all([
    db.curriculumItem.findMany({
      where: { versionId },
      select: {
        trackId: true,
        isElective: true,
        electiveGroupId: true,
        creditsSnapshot: true,
        course: { select: { credits: true } },
      },
    }),
    db.electiveGroup.findMany({
      where: { versionId },
      select: {
        id: true,
        trackId: true,
        minCredits: true,
        minCourses: true,
      },
    }),
    db.programTrack?.findMany
      ? db.programTrack.findMany({
          where: { versionId },
          orderBy: [{ sortOrder: 'asc' }, { trackCode: 'asc' }],
          select: { id: true },
        })
      : Promise.resolve([]),
  ]);
  if (!Array.isArray(rows) || rows.length === 0) return;
  if (rows.some((r) => !r.course || r.course.credits === undefined)) return;

  const primaryTrackId = Array.isArray(tracks) ? tracks[0]?.id : undefined;
  const belongs = (entry: { trackId: string | null }) =>
    primaryTrackId === undefined ||
    entry.trackId === null ||
    entry.trackId === primaryTrackId;

  const creditItems = rows.filter(belongs).map((row) => ({
    credits: rowCredits(row),
    isElective: row.isElective,
    electiveGroupId: row.electiveGroupId,
  }));
  const creditGroups = (Array.isArray(groups) ? groups : []).filter(belongs);
  const computed = programCredits(creditItems, creditGroups);

  await db.programVersion.updateMany({
    where: { id: versionId, status: ProgramVersionStatus.DRAFT },
    data: {
      totalCredits: computed.total,
      compulsoryCredits: computed.compulsory,
      electiveCredits: computed.elective,
    },
  });
}

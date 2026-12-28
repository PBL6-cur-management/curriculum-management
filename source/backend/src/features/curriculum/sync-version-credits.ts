import {
  Prisma,
  ProgramVersionStatus,
} from '../../generated/prisma/client.js';
import {
  programCredits,
  type ProgramCredits,
} from '../../shared/curriculum/program-credits.js';
import { rowCredits } from '../../shared/curriculum/row-course.js';
import type { PrismaService } from '../../shared/prisma/prisma.service.js';

type Db = PrismaService | Prisma.TransactionClient;

const ZERO = new Prisma.Decimal(0);

function addCredits(a: ProgramCredits, b: ProgramCredits): ProgramCredits {
  return {
    compulsory: a.compulsory.plus(b.compulsory),
    elective: a.elective.plus(b.elective),
    total: a.total.plus(b.total),
  };
}

function sameCredits(
  a: { compulsory: Prisma.Decimal; elective: Prisma.Decimal },
  b: { compulsory: Prisma.Decimal; elective: Prisma.Decimal },
): boolean {
  return a.compulsory.equals(b.compulsory) && a.elective.equals(b.elective);
}

function sameNullableDecimal(
  a: Prisma.Decimal | null | undefined,
  b: Prisma.Decimal,
): boolean {
  return a !== null && a !== undefined && a.equals(b);
}

function pickBaselineCredits(
  trackTotals: readonly ProgramCredits[],
): ProgramCredits {
  const counts = new Map<string, { credits: ProgramCredits; count: number }>();
  for (const credits of trackTotals) {
    const key = `${credits.compulsory.toString()}|${credits.elective.toString()}`;
    const existing = counts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(key, { credits, count: 1 });
    }
  }
  let best: { credits: ProgramCredits; count: number } | undefined;
  for (const entry of counts.values()) {
    if (
      !best ||
      entry.count > best.count ||
      (entry.count === best.count &&
        entry.credits.total.lt(best.credits.total))
    ) {
      best = entry;
    }
  }
  return best!.credits;
}

// Keeps a DRAFT version's and its tracks' declared credit totals aligned with the curriculum frame
// whenever courses, elective groups, or tracks change. Each track is synced independently so editing
// one track never alters or invalidates other tracks.
export async function syncDraftVersionCredits(
  db: Db,
  versionId: string,
  touchedTrackIds: readonly (string | null | undefined)[] = [],
): Promise<void> {
  if (
    !db.curriculumItem?.findMany ||
    !db.electiveGroup?.findMany ||
    !db.programVersion?.updateMany
  ) {
    return;
  }
  const currentVersion = db.programVersion.findUnique
    ? await db.programVersion.findUnique({
        where: { id: versionId },
        select: {
          status: true,
          totalCredits: true,
          compulsoryCredits: true,
          electiveCredits: true,
        },
      })
    : null;
  if (currentVersion && currentVersion.status !== ProgramVersionStatus.DRAFT) {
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
          select: {
            id: true,
            compulsoryCredits: true,
            electiveCredits: true,
          },
        })
      : Promise.resolve([]),
  ]);
  if (!Array.isArray(rows) || rows.length === 0) return;
  if (rows.some((r) => !r.course || r.course.credits === undefined)) return;

  const safeGroups = Array.isArray(groups) ? groups : [];
  const safeTracks = Array.isArray(tracks) ? tracks : [];
  const toCreditItems = (subset: typeof rows) =>
    subset.map((row) => ({
      credits: rowCredits(row),
      isElective: row.isElective,
      electiveGroupId: row.electiveGroupId,
    }));

  const commonRows = rows.filter((row) => row.trackId === null);
  const commonGroups = safeGroups.filter((group) => group.trackId === null);
  const common = programCredits(toCreditItems(commonRows), commonGroups);

  if (safeTracks.length === 0) {
    await db.programVersion.updateMany({
      where: { id: versionId, status: ProgramVersionStatus.DRAFT },
      data: {
        totalCredits: common.total,
        compulsoryCredits: common.compulsory,
        electiveCredits: common.elective,
      },
    });
    return;
  }

  const touched = new Set(
    touchedTrackIds.filter((id): id is string => Boolean(id)),
  );
  const activeTrackTotals: ProgramCredits[] = [];

  for (const track of safeTracks) {
    const trackRows = rows.filter((row) => row.trackId === track.id);
    const trackGroups = safeGroups.filter(
      (group) => group.trackId === track.id,
    );
    const hasContent = trackRows.length > 0 || trackGroups.length > 0;
    const trackOnly = hasContent
      ? programCredits(toCreditItems(trackRows), trackGroups)
      : { compulsory: ZERO, elective: ZERO, total: ZERO };

    if (hasContent) {
      activeTrackTotals.push(addCredits(common, trackOnly));
    }

    if (
      (hasContent || touched.has(track.id)) &&
      db.programTrack?.update &&
      (!sameNullableDecimal(track.compulsoryCredits, trackOnly.compulsory) ||
        !sameNullableDecimal(track.electiveCredits, trackOnly.elective))
    ) {
      await db.programTrack.update({
        where: { id: track.id },
        data: {
          compulsoryCredits: trackOnly.compulsory,
          electiveCredits: trackOnly.elective,
        },
      });
    }
  }

  const target =
    activeTrackTotals.length === 0
      ? common
      : currentVersion &&
          activeTrackTotals.some((entry) =>
            sameCredits(entry, {
              compulsory: currentVersion.compulsoryCredits,
              elective: currentVersion.electiveCredits,
            }),
          )
        ? null
        : pickBaselineCredits(activeTrackTotals);

  if (target) {
    await db.programVersion.updateMany({
      where: { id: versionId, status: ProgramVersionStatus.DRAFT },
      data: {
        totalCredits: target.total,
        compulsoryCredits: target.compulsory,
        electiveCredits: target.elective,
      },
    });
  }
}

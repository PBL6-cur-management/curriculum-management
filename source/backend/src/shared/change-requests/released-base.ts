import {
  ProgramVersionStatus,
  type Prisma,
} from '../../generated/prisma/client.js';
import { groupBy } from '../collections/group-by.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { compareHeldVersionsDesc } from '../releases/version-number.js';
import type { SortableProgramVersion } from '../releases/version-sort.js';
import { toIsoDay } from '../time/today.js';

type Db = PrismaService | Prisma.TransactionClient;
type Edition = SortableProgramVersion & {
  programId: string;
  correctionOfId: string | null;
};
type Candidate = Edition & {
  effectiveSemester: { startDate: Date | null } | null;
};

export const RELEASE_BASE = {
  sourceRequestId: null,
  versionNumber: { not: null },
  status: { in: [ProgramVersionStatus.ACTIVE, ProgramVersionStatus.PENDING] },
} satisfies Prisma.ProgramVersionWhereInput;

// A correction retains its original position among releases effective on
// the same day. History supplies ordering only, never a candidate to copy.
function originalEdition(
  row: Edition,
  history: ReadonlyMap<string, Edition>,
): Edition {
  if (!row.correctionOfId) return row;
  const visited = new Set<string>();
  while (row.correctionOfId && !visited.has(row.id)) {
    visited.add(row.id);
    const parent = history.get(row.correctionOfId);
    if (!parent || parent.programId !== row.programId) break;
    row = parent;
  }
  return row;
}

function latestDay<T extends Candidate>(rows: T[]): T[] {
  if (rows.length === 1) return rows;
  let latest = '';
  const days = rows.map(({ effectiveSemester }) => {
    const start = effectiveSemester?.startDate;
    if (!start) return null;
    const day = toIsoDay(start);
    if (day > latest) latest = day;
    return day;
  });
  // VersionActivator falls back to numeric precedence for undated releases.
  // Compare these only with the latest known day, independent of query order.
  return rows.filter((_, i) => days[i] === null || days[i] === latest);
}

// Shared by working copies, stale checks, preview and syllabus fan-out.
export async function newestReleasePerProgram<T extends Candidate>(
  db: Db,
  candidates: readonly T[],
): Promise<T[]> {
  const groups = groupBy(candidates, (row) => row.programId);
  const contenders = [...groups.values()].map(latestDay);
  const programIds = contenders
    .filter((rows) => rows.length > 1 && rows.some((row) => row.correctionOfId))
    .map((rows) => rows[0].programId);
  const ancestors = programIds.length
    ? await db.programVersion.findMany({
        where: {
          programId: { in: programIds },
          status: ProgramVersionStatus.HISTORICAL,
        },
        select: {
          id: true,
          programId: true,
          status: true,
          versionNumber: true,
          correctionOfId: true,
        },
      })
    : [];
  const history = new Map(ancestors.map((row) => [row.id, row]));
  return contenders.map((rows) =>
    rows.reduce((best, row) => {
      const a = originalEdition(row, history);
      const b = originalEdition(best, history);
      const order =
        a.id === b.id
          ? compareHeldVersionsDesc(row, best)
          : compareHeldVersionsDesc(a, b);
      return order < 0 ? row : best;
    }),
  );
}

export async function newestReleasedVersion(db: Db, programId: string) {
  const candidates = await db.programVersion.findMany({
    where: { programId, ...RELEASE_BASE },
    include: { effectiveSemester: { select: { startDate: true } } },
  });
  const [newest] = await newestReleasePerProgram(db, candidates);
  return newest ?? null;
}

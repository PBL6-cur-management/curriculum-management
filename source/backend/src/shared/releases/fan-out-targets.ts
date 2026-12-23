import {
  ProgramStatus,
  type Prisma,
  type ProgramVersion,
} from '../../generated/prisma/client.js';
import {
  newestReleasePerProgram,
  RELEASE_BASE,
} from '../change-requests/released-base.js';
import type { PrismaService } from '../prisma/prisma.service.js';

type Db = PrismaService | Prisma.TransactionClient;

export type TargetVersion = ProgramVersion & {
  program: { programCode: string };
  effectiveSemester: { startDate: Date | null } | null;
  _count: { curriculumItems: number };
};

// F-15 BE-06: choose the newest edition before checking its curriculum. Falling back to an older
// matching edition would restore a course already removed by a pending curriculum change.
export async function newestVersionsContainingCourse(
  db: Db,
  courseId: string,
): Promise<TargetVersion[]> {
  const rows = await db.programVersion.findMany({
    where: {
      ...RELEASE_BASE,
      program: {
        status: ProgramStatus.ACTIVE,
        versions: {
          some: { ...RELEASE_BASE, curriculumItems: { some: { courseId } } },
        },
      },
    },
    include: {
      _count: { select: { curriculumItems: { where: { courseId } } } },
      program: { select: { programCode: true } },
      effectiveSemester: { select: { startDate: true } },
    },
  });
  const newest = await newestReleasePerProgram(db, rows);
  return newest
    .filter((row) => row._count.curriculumItems > 0)
    .sort((a, b) => (a.programId < b.programId ? -1 : 1));
}

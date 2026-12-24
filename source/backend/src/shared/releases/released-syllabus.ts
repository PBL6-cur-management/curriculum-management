import { SyllabusStatus, type Prisma } from '../../generated/prisma/client.js';

// Legacy first pins have no effective semester. PostgreSQL sorts nulls first for DESC by default.
export function newestReleasedSyllabus(
  db: Prisma.TransactionClient,
  courseId: string,
) {
  return db.syllabus.findFirst({
    where: {
      courseId,
      status: { in: [SyllabusStatus.PUBLISHED, SyllabusStatus.PENDING] },
    },
    orderBy: [
      { effectiveSemester: { startDate: { sort: 'desc', nulls: 'last' } } },
      { revisionNumber: { sort: 'desc', nulls: 'last' } },
    ],
    select: { id: true },
  });
}

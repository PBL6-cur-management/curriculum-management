import { SyllabusStatus, type Prisma } from '../../generated/prisma/client.js';
import { AppException } from '../exception/app.exception.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import {
  ASSESSMENT_RULES_SELECT,
  assessmentIssues,
  type AssessmentRuleInput,
} from '../syllabi/grade-formula.rules.js';
import { richTextToPlain } from '../rich-text/rich-text-to-plain.js';
import { RELEASE_ERRORS } from './release.errors.js';
import {
  SYLLABUS_ISSUE_CODE,
  type SyllabusReleaseIssueDto,
} from './release-issue.dto.js';

type Db = PrismaService | Prisma.TransactionClient;

export const SYLLABUS_PUBLISH_CONDITION = {
  DESCRIPTION: 'COURSE_DESCRIPTION_EMPTY',
  OBJECTIVES: 'OBJECTIVES_EMPTY',
} as const;

// Everything a revision needs to be published; the assessment data is never optional, so no caller can skip it.
export interface PublishableSyllabusInput extends AssessmentRuleInput {
  courseDescription: string | null;
  objectives: string | null;
}

export const PUBLISHABLE_SYLLABUS_SELECT = {
  id: true,
  courseId: true,
  status: true,
  courseDescription: true,
  objectives: true,
  ...ASSESSMENT_RULES_SELECT,
} as const satisfies Prisma.SyllabusSelect;

export function syllabusPublishIssues(
  syllabus: PublishableSyllabusInput,
): string[] {
  const issues: string[] = [];
  if (richTextToPlain(syllabus.courseDescription) === null) {
    issues.push(SYLLABUS_PUBLISH_CONDITION.DESCRIPTION);
  }
  if (richTextToPlain(syllabus.objectives) === null) {
    issues.push(SYLLABUS_PUBLISH_CONDITION.OBJECTIVES);
  }
  for (const issue of assessmentIssues(syllabus)) {
    if (!issues.includes(issue.code)) issues.push(issue.code);
  }
  return issues;
}

export interface PinCandidateRevision {
  id: string;
  status: SyllabusStatus;
  revisionNumber?: number | null;
  effectiveSemester?: { startDate: Date | null } | null;
}

// Picks the newest issued syllabus revision applicable at effectiveStart
// (or the currently PUBLISHED revision when effectiveStart is omitted).
export function pickIssuedSyllabusForEffectiveDate<
  T extends PinCandidateRevision,
>(revisions: readonly T[], effectiveStart?: Date | null): T | null {
  const eligible = revisions.filter((row) => {
    if (row.status === SyllabusStatus.PUBLISHED) {
      if (!effectiveStart) return true;
      const start = row.effectiveSemester?.startDate ?? null;
      return start === null || start.getTime() <= effectiveStart.getTime();
    }
    if (row.status === SyllabusStatus.PENDING) {
      if (!effectiveStart) return false;
      const start = row.effectiveSemester?.startDate ?? null;
      return start !== null && start.getTime() <= effectiveStart.getTime();
    }
    return false;
  });
  if (eligible.length === 0) return null;
  const sorted = [...eligible].sort((a, b) => {
    const aStart = a.effectiveSemester?.startDate?.getTime() ?? -1;
    const bStart = b.effectiveSemester?.startDate?.getTime() ?? -1;
    if (aStart !== bStart) return bStart - aStart;
    const aRev = a.revisionNumber ?? 0;
    const bRev = b.revisionNumber ?? 0;
    if (aRev !== bRev) return bRev - aRev;
    if (a.status !== b.status) {
      return a.status === SyllabusStatus.PENDING ? -1 : 1;
    }
    return b.id.localeCompare(a.id);
  });
  return sorted[0] ?? null;
}

// Use the same first-pin rule as VersionPublisher.freezeRows. A legacy row
// copied without a pin remains missing, even if the course now has a syllabus.
export async function collectSyllabusIssues(
  db: Db,
  versionId: string,
  effectiveStart?: Date | null,
): Promise<SyllabusReleaseIssueDto[]> {
  const items = await db.curriculumItem.findMany({
    where: { versionId },
    select: {
      courseId: true,
      syllabusId: true,
      courseNameSnapshot: true,
      creditsSnapshot: true,
      course: { select: { courseCode: true } },
    },
    orderBy: [{ plannedSemester: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
  });
  if (items.length === 0) return [];
  const needsFirstPin = (item: (typeof items)[number]) =>
    item.syllabusId === null &&
    (item.courseNameSnapshot === null || item.creditsSnapshot === null);
  const pinIds = items.flatMap((item) =>
    item.syllabusId === null ? [] : [item.syllabusId],
  );
  const revisions = await db.syllabus.findMany({
    where: {
      OR: [
        { id: { in: pinIds } },
        {
          courseId: {
            in: items.filter(needsFirstPin).map((item) => item.courseId),
          },
          status: {
            in: [
              SyllabusStatus.PUBLISHED,
              SyllabusStatus.PENDING,
              SyllabusStatus.DRAFT,
            ],
          },
          sourceRequestId: null,
        },
      ],
    },
    select: {
      ...PUBLISHABLE_SYLLABUS_SELECT,
      revisionNumber: true,
      effectiveSemester: { select: { startDate: true } },
    },
  });
  const issues: SyllabusReleaseIssueDto[] = [];
  const reported = new Set<string>();
  for (const item of items) {
    if (reported.has(item.courseId)) continue;
    const where = {
      courseId: item.courseId,
      courseCode: item.course.courseCode,
    };
    const own = revisions.filter((row) => row.courseId === item.courseId);
    const candidate = needsFirstPin(item)
      ? (pickIssuedSyllabusForEffectiveDate(own, effectiveStart) ??
        own.find((row) => row.status === SyllabusStatus.DRAFT))
      : own.find((row) => row.id === item.syllabusId);
    if (!candidate) {
      reported.add(item.courseId);
      issues.push({
        ...where,
        code: SYLLABUS_ISSUE_CODE.MISSING_SYLLABUS,
        details: [],
      });
      continue;
    }
    const details = syllabusPublishIssues(candidate);
    if (details.length > 0) {
      reported.add(item.courseId);
      issues.push({
        ...where,
        code: SYLLABUS_ISSUE_CODE.SYLLABUS_INCOMPLETE,
        details,
      });
    }
  }
  return issues;
}

// The same check as the preview, raised: every course that cannot be released is named with what it lacks.
export async function assertNoSyllabusIssues(
  db: Db,
  versionId: string,
  effectiveStart?: Date | null,
): Promise<void> {
  const issues = await collectSyllabusIssues(db, versionId, effectiveStart);
  if (issues.length > 0) {
    throw new AppException(
      RELEASE_ERRORS.SYLLABUS_INCOMPLETE,
      issues.map((issue) => ({
        field: issue.courseCode,
        constraints: [issue.code, ...issue.details],
      })),
    );
  }
}

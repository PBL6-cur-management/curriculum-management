import { Prisma } from '../../generated/prisma/client.js';
import { AppException } from '../exception/app.exception.js';
import {
  bestAcademicResults,
  type AcademicAttemptFact,
} from '../students/best-academic-results.js';
import { decodeGraduationInput } from './graduation-input.codec.js';
import type {
  GraduationFrameFact,
  GraduationInputSnapshot,
} from './graduation-input.types.js';
import { GRADUATION_ERRORS } from './graduation.errors.js';
import type {
  GraduationFreeCredit,
  GraduationRecognition,
  GraduationWarning,
} from './graduation.types.js';

export type GraduationAllocation = {
  recognitions: GraduationRecognition[];
  freeCredits: GraduationFreeCredit[];
  warnings: GraduationWarning[];
};

type CourseFact = GraduationInputSnapshot['courses'][number];
type Completion = { course: CourseFact; attempt: AcademicAttemptFact };

export function graduationClassKey(course: CourseFact): string {
  return course.equivalenceGroupId === null
    ? `course:${course.course.id}`
    : `group:${course.equivalenceGroupId}`;
}

export function graduationAttemptFacts(
  input: GraduationInputSnapshot,
): AcademicAttemptFact[] {
  return input.attempts.map(({ semesterStartDate, ...attempt }) => ({
    ...attempt,
    studentId: input.context.studentId,
    semesterStart: new Date(semesterStartDate),
  }));
}

function compare(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

// A CONDITIONAL course that is also elective is evaluated inside its group.
function category(row: GraduationFrameFact): GraduationRecognition['category'] {
  return row.isElective
    ? 'ELECTIVE_GROUP'
    : row.courseType === 'CONDITIONAL'
      ? 'CONDITIONAL_COURSE'
      : 'MANDATORY_COURSE';
}

function destination(row: GraduationFrameFact): string {
  return category(row) === 'ELECTIVE_GROUP'
    ? `elective:${row.electiveGroupId ?? ''}`
    : `${category(row)}:${row.id}`;
}

function ambiguous(): never {
  throw new AppException(GRADUATION_ERRORS.EQUIVALENCE_ALLOCATION_AMBIGUOUS);
}

export function allocateGraduationCredits(
  value: GraduationInputSnapshot,
): GraduationAllocation {
  const input = decodeGraduationInput(value as unknown as Prisma.JsonValue);
  const result: GraduationAllocation = {
    recognitions: [],
    freeCredits: [],
    warnings: [],
  };
  const courses = new Map(
    input.courses.map((course) => [course.course.id, course]),
  );
  const rowsByClass = new Map<string, GraduationFrameFact[]>();
  for (const row of input.frame) {
    const key = graduationClassKey(courses.get(row.course.id)!);
    rowsByClass.set(key, [...(rowsByClass.get(key) ?? []), row]);
    if (
      row.blockSymbol === null ||
      !input.blocks.some((block) => block.blockCode === row.blockSymbol)
    ) {
      result.warnings.push({
        code: 'UNKNOWN_KNOWLEDGE_BLOCK',
        curriculumItemId: row.id,
        courseId: row.course.id,
        creditGap: null,
        message: `Học phần ${row.course.courseCode} chưa có khối kiến thức được xác định; vẫn giữ nguyên tín chỉ được công nhận.`,
      });
    }
  }
  const completedByClass = new Map<string, Completion[]>();
  const attempts = graduationAttemptFacts(input);
  const allFacts = bestAcademicResults(attempts);
  const passedFacts = new Map(
    bestAcademicResults(
      attempts.filter((attempt) => attempt.status === 'PASSED'),
    ).map((fact) => [fact.courseId, fact]),
  );
  for (const fact of allFacts) {
    if (!fact.hasPassedAttempt && !fact.isExempt) continue;
    // EXEMPT counts as completed for credits (never for GPA).
    const exempt = fact.attempts.filter((row) => row.status === 'EXEMPT');
    const completion: Completion = {
      course: courses.get(fact.courseId)!,
      attempt: fact.hasPassedAttempt
        ? passedFacts.get(fact.courseId)!.bestScoredAttempt!
        : exempt[exempt.length - 1],
    };
    const key = graduationClassKey(completion.course);
    completedByClass.set(key, [
      ...(completedByClass.get(key) ?? []),
      completion,
    ]);
  }
  const allocatedRowIds = new Set<string>();
  const remaining: Array<{
    completion: Completion;
    reason: 'SURPLUS_EQUIVALENT' | 'OUTSIDE_FRAME';
  }> = [];
  const pushRecognition = (
    row: GraduationFrameFact,
    completion: Completion,
  ) => {
    const viaEquivalence = row.course.id !== completion.course.course.id;
    result.recognitions.push({
      curriculumItemId: row.id,
      requiredCourse: row.course,
      studiedCourse: completion.course.course,
      attemptId: completion.attempt.id,
      attemptRevision: completion.attempt.revision,
      completionStatus:
        completion.attempt.status === 'EXEMPT' ? 'EXEMPT' : 'PASSED',
      viaEquivalence,
      equivalenceGroupId: completion.course.equivalenceGroupId,
      requiredCredits: row.credits,
      recognizedCredits: completion.course.credits,
      creditBasis: completion.course.creditBasis,
      category: category(row),
      electiveGroupId: row.electiveGroupId,
      blockSymbol: row.blockSymbol,
    });
    const gap = new Prisma.Decimal(row.credits).minus(
      completion.course.credits,
    );
    if (viaEquivalence && gap.gt(0))
      result.warnings.push({
        code: 'EQUIVALENT_CREDIT_GAP',
        curriculumItemId: row.id,
        courseId: completion.course.course.id,
        creditGap: gap.toString(),
        message: `Học phần ${completion.course.course.courseCode} đã hoàn thành yêu cầu ${row.course.courseCode} nhưng ít hơn ${gap.toString()} tín chỉ; kiểm tra tổng tín chỉ và nhóm tự chọn.`,
      });
    if (completion.course.creditBasis === 'CURRENT_CATALOG')
      result.warnings.push({
        code: 'CURRENT_CATALOG_CREDIT_BASIS',
        curriculumItemId: row.id,
        courseId: completion.course.course.id,
        creditGap: null,
        message: `Tín chỉ học phần ${completion.course.course.courseCode} lấy từ danh mục hiện tại, không phải chứng nhận tín chỉ lịch sử; cần đối chiếu khi chứng nhận chính thức.`,
      });
  };
  for (const [key, completions] of [...completedByClass.entries()].sort(
    ([left], [right]) => compare(left, right),
  )) {
    const rows = rowsByClass.get(key) ?? [];
    if (new Set(rows.map(destination)).size > 1) ambiguous();
    const pairs = rows.flatMap((row) =>
      completions.map((completion) => ({ row, completion })),
    );
    const direct = pairs.filter(
      ({ row, completion }) => row.course.id === completion.course.course.id,
    );
    const candidates = direct.length ? direct : pairs;
    if (
      new Set(
        candidates.map(({ completion }) =>
          new Prisma.Decimal(completion.course.credits).toString(),
        ),
      ).size > 1
    )
      ambiguous();
    candidates.sort(
      (left, right) =>
        compare(left.row.course.courseCode, right.row.course.courseCode) ||
        compare(left.row.id, right.row.id) ||
        compare(
          left.completion.course.course.courseCode,
          right.completion.course.course.courseCode,
        ) ||
        compare(
          left.completion.course.course.id,
          right.completion.course.course.id,
        ),
    );
    const chosen = candidates[0];
    if (chosen) {
      allocatedRowIds.add(chosen.row.id);
      pushRecognition(chosen.row, chosen.completion);
    }
    for (const completion of completions) {
      if (completion !== chosen?.completion) {
        remaining.push({
          completion,
          reason: chosen ? 'SURPLUS_EQUIVALENT' : 'OUTSIDE_FRAME',
        });
      }
    }
  }
  // QH5 REPLACEMENT: satisfy remaining frame courses with an unallocated active replacement course.
  if (input.replacements?.length) {
    const replacementsBySource = new Map<string, Set<string>>();
    for (const rel of input.replacements) {
      const targets =
        replacementsBySource.get(rel.sourceCourseId) ?? new Set<string>();
      targets.add(rel.replacementCourseId);
      replacementsBySource.set(rel.sourceCourseId, targets);
    }
    const availableByCourseId = new Map<string, Completion>();
    for (const entry of remaining) {
      availableByCourseId.set(
        entry.completion.course.course.id,
        entry.completion,
      );
    }
    const unsatisfiedRows = input.frame
      .filter((row) => !allocatedRowIds.has(row.id))
      .sort(
        (left, right) =>
          compare(left.course.courseCode, right.course.courseCode) ||
          compare(left.id, right.id),
      );
    const rowsByReplacementCourse = new Map<string, GraduationFrameFact[]>();
    for (const row of unsatisfiedRows) {
      for (const repId of replacementsBySource.get(row.course.id) ?? []) {
        if (!availableByCourseId.has(repId)) continue;
        rowsByReplacementCourse.set(repId, [
          ...(rowsByReplacementCourse.get(repId) ?? []),
          row,
        ]);
      }
    }
    for (const rows of rowsByReplacementCourse.values()) {
      if (new Set(rows.map(destination)).size > 1) ambiguous();
    }
    const usedReplacementIds = new Set<string>();
    for (const row of unsatisfiedRows) {
      const targetIds = replacementsBySource.get(row.course.id);
      if (!targetIds) continue;
      const candidates: Completion[] = [];
      for (const repId of targetIds) {
        if (usedReplacementIds.has(repId)) continue;
        const candidate = availableByCourseId.get(repId);
        if (candidate) candidates.push(candidate);
      }
      if (candidates.length === 0) continue;
      if (
        new Set(
          candidates.map((completion) =>
            new Prisma.Decimal(completion.course.credits).toString(),
          ),
        ).size > 1
      )
        ambiguous();
      candidates.sort(
        (left, right) =>
          compare(
            left.course.course.courseCode,
            right.course.course.courseCode,
          ) || compare(left.course.course.id, right.course.course.id),
      );
      const chosen = candidates[0]!;
      allocatedRowIds.add(row.id);
      usedReplacementIds.add(chosen.course.course.id);
      pushRecognition(row, chosen);
    }
    for (const entry of remaining) {
      if (usedReplacementIds.has(entry.completion.course.course.id)) continue;
      result.freeCredits.push({
        course: entry.completion.course.course,
        attemptId: entry.completion.attempt.id,
        credits: entry.completion.course.credits,
        creditBasis: entry.completion.course.creditBasis,
        reason: entry.reason,
      });
      if (entry.completion.course.creditBasis === 'CURRENT_CATALOG')
        result.warnings.push({
          code: 'CURRENT_CATALOG_CREDIT_BASIS',
          curriculumItemId: null,
          courseId: entry.completion.course.course.id,
          creditGap: null,
          message: `Tín chỉ học phần ${entry.completion.course.course.courseCode} lấy từ danh mục hiện tại, không phải chứng nhận tín chỉ lịch sử; cần đối chiếu khi chứng nhận chính thức.`,
        });
    }
  } else {
    for (const entry of remaining) {
      result.freeCredits.push({
        course: entry.completion.course.course,
        attemptId: entry.completion.attempt.id,
        credits: entry.completion.course.credits,
        creditBasis: entry.completion.course.creditBasis,
        reason: entry.reason,
      });
      if (entry.completion.course.creditBasis === 'CURRENT_CATALOG')
        result.warnings.push({
          code: 'CURRENT_CATALOG_CREDIT_BASIS',
          curriculumItemId: null,
          courseId: entry.completion.course.course.id,
          creditGap: null,
          message: `Tín chỉ học phần ${entry.completion.course.course.courseCode} lấy từ danh mục hiện tại, không phải chứng nhận tín chỉ lịch sử; cần đối chiếu khi chứng nhận chính thức.`,
        });
    }
  }
  result.recognitions.sort((left, right) =>
    compare(left.curriculumItemId, right.curriculumItemId),
  );
  result.freeCredits.sort((left, right) =>
    compare(left.course.id, right.course.id),
  );
  result.warnings.sort(
    (left, right) =>
      compare(left.code, right.code) ||
      compare(left.curriculumItemId ?? '', right.curriculumItemId ?? '') ||
      compare(left.courseId ?? '', right.courseId ?? ''),
  );
  return result;
}

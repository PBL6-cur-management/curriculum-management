import {
  isBeforeCohortIntake,
  type Cohort,
  type Semester,
} from '../../../shared/releases/semesters';
import type { CohortVersionAssignment, VersionRef } from '../api/releases';

interface AssignmentSelection {
  rows: CohortVersionAssignment[];
  assignmentId?: string;
  cohorts?: Cohort[];
  cohortIds: string[];
  version?: Pick<VersionRef, 'id' | 'versionNumber' | 'effectiveSemester'> &
    Partial<Pick<VersionRef, 'status'>>;
  semester?: Semester;
}

export interface CohortAssignmentAnalysis {
  blocker?: string;
  sameSemesterConflicts: CohortVersionAssignment[];
  disabledDuplicates: CohortVersionAssignment[];
  downgradeWarnings: {
    cohortCode: string;
    currentVersion: string;
    targetVersion: string;
  }[];
}

export function appliedAt(
  rows: CohortVersionAssignment[],
  cohortId: string,
  date: string,
) {
  return rows
    .filter(
      (row) =>
        !row.disabledAt &&
        row.cohort.id === cohortId &&
        row.fromSemester.startDate &&
        row.fromSemester.startDate <= date,
    )
    .sort((a, b) =>
      b.fromSemester.startDate!.localeCompare(a.fromSemester.startDate!),
    )[0];
}

export function analyzeCohortAssignment({
  rows,
  assignmentId,
  cohorts,
  cohortIds,
  version,
  semester,
}: AssignmentSelection): CohortAssignmentAnalysis {
  const result: CohortAssignmentAnalysis = {
    sameSemesterConflicts: [],
    disabledDuplicates: [],
    downgradeWarnings: [],
  };
  if (!version) return result;
  const selected = rows.filter(
    (row) => row.id !== assignmentId && cohortIds.includes(row.cohort.id),
  );
  result.disabledDuplicates = selected.filter(
    (row) => row.disabledAt && row.version.id === version.id,
  );
  const existing = selected.find(
    (row) => !row.disabledAt && row.version.id === version.id,
  );
  const effective = version.effectiveSemester?.startDate;
  const date = semester?.startDate;
  const tooEarly = cohorts?.filter(
    (cohort) =>
      cohortIds.includes(cohort.id) &&
      isBeforeCohortIntake(date, cohort.intakeYear),
  );
  if (existing)
    result.blocker = `Khóa ${existing.cohort.cohortCode} đã được gán phiên bản ${version.versionNumber}. Hãy chọn “Sửa học kỳ áp dụng” trên dòng hiện có.`;
  else if (!effective)
    result.blocker = 'Phiên bản chưa có ngày bắt đầu học kỳ hiệu lực.';
  else if (tooEarly?.length)
    result.blocker = `Học kỳ bắt đầu trước năm tuyển sinh của khóa ${tooEarly.map((c) => c.cohortCode).join(', ')}. Hãy chọn học kỳ muộn hơn.`;
  else if (date && date < effective)
    result.blocker = `Chọn học kỳ bắt đầu từ ngày ${effective} trở đi để phù hợp với ngày hiệu lực của phiên bản.`;
  if (!date || !semester || result.blocker) return result;
  result.sameSemesterConflicts = selected.filter(
    (row) =>
      !row.disabledAt &&
      (row.fromSemester.id === semester.id ||
        row.fromSemester.startDate === date),
  );
  const target = version.versionNumber;
  if (!target) return result;
  for (const id of cohortIds) {
    const previous = appliedAt(selected, id, date);
    const current = previous?.version.versionNumber;
    const code =
      previous?.cohort.cohortCode ??
      cohorts?.find((c) => c.id === id)?.cohortCode;
    if (
      code &&
      (version.status === 'HISTORICAL' ||
        (current && target.localeCompare(current, 'vi', { numeric: true }) < 0))
    )
      result.downgradeWarnings.push({
        cohortCode: code,
        currentVersion: current ?? '',
        targetVersion: target,
      });
  }
  return result;
}

// Legacy callers do not collect consent, so report resolvable conflicts as issues too.
export function cohortAssignmentIssue(
  selection: AssignmentSelection,
): string | undefined {
  const { blocker, disabledDuplicates, sameSemesterConflicts } =
    analyzeCohortAssignment(selection);
  if (blocker) return blocker;
  const duplicate = disabledDuplicates[0];
  if (duplicate)
    return `Khóa ${duplicate.cohort.cohortCode} đã có dòng gán phiên bản ${duplicate.version.versionNumber} bị vô hiệu hóa. Hãy chọn “Khôi phục” trên dòng đó thay vì gán lại.`;
  const conflict = sameSemesterConflicts[0];
  if (conflict)
    return `Khóa ${conflict.cohort.cohortCode} đã áp dụng phiên bản ${conflict.version.versionNumber} từ ngày ${selection.semester?.startDate}. Hãy chọn học kỳ có ngày bắt đầu khác.`;
}

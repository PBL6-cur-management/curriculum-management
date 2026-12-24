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
  version?: Pick<VersionRef, 'id' | 'versionNumber' | 'effectiveSemester'>;
  semester?: Semester;
}

export function cohortAssignmentIssue({
  rows,
  assignmentId,
  cohorts,
  cohortIds,
  version,
  semester,
}: AssignmentSelection): string | undefined {
  if (!version) return;
  const selected = rows.filter(
    (row) => row.id !== assignmentId && cohortIds.includes(row.cohort.id),
  );
  // The pair stays unique even while the row is excluded from the schedule.
  const duplicate = selected.find(
    (row) => row.version.id === version.id && row.disabledAt,
  );
  if (duplicate)
    return `Khóa ${duplicate.cohort.cohortCode} đã có dòng gán phiên bản ${version.versionNumber} bị vô hiệu hóa. Hãy chọn “Khôi phục” trên dòng đó thay vì gán lại.`;
  const active = selected.filter((row) => !row.disabledAt);
  const existing = active.find((row) => row.version.id === version.id);
  if (existing)
    return `Khóa ${existing.cohort.cohortCode} đã được gán phiên bản ${version.versionNumber}. Hãy chọn “Sửa học kỳ áp dụng” trên dòng hiện có.`;
  const effective = version.effectiveSemester?.startDate;
  if (!effective) return 'Phiên bản chưa có ngày bắt đầu học kỳ hiệu lực.';
  if (!semester?.startDate) return;
  const tooEarly = cohorts?.filter(
    (cohort) =>
      cohortIds.includes(cohort.id) &&
      isBeforeCohortIntake(semester.startDate, cohort.intakeYear),
  );
  if (tooEarly?.length)
    return `Học kỳ bắt đầu trước năm tuyển sinh của khóa ${tooEarly.map((c) => c.cohortCode).join(', ')}. Hãy chọn học kỳ muộn hơn.`;
  if (semester.startDate < effective)
    return `Chọn học kỳ bắt đầu từ ngày ${effective} trở đi để phù hợp với ngày hiệu lực của phiên bản.`;
  const conflict = active.find(
    (row) => row.fromSemester.startDate === semester.startDate,
  );
  if (conflict)
    return `Khóa ${conflict.cohort.cohortCode} đã áp dụng phiên bản ${conflict.version.versionNumber} từ ngày ${semester.startDate}. Hãy chọn học kỳ có ngày bắt đầu khác.`;
}

import { getJson } from '../api/client';
import type { components } from '../api/schema';

export type Semester = components['schemas']['SemesterDto'];
export type Cohort = components['schemas']['CohortDto'];

// Root of every cached semester and cohort query: MH-10's writes refresh the selectors of the release forms.
export const RELEASE_OPTIONS_QUERY_ROOT = ['release-options'] as const;
export const releaseOptionKeys = {
  semesters: [...RELEASE_OPTIONS_QUERY_ROOT, 'semesters'] as const,
  cohorts: [...RELEASE_OPTIONS_QUERY_ROOT, 'cohorts'] as const,
};

// Its own fetchers: shared code must not import from a feature (react-vite-rules §4).
export const fetchSemesters = () => getJson<Semester[]>('/semesters');
export const fetchCohorts = () => getJson<Cohort[]>('/cohorts');

export const NO_START_DATE_LABEL = 'Chưa có ngày bắt đầu';
// The school calendar has no date for some terms: the seed estimates one and flags it until the Phòng Đào tạo saves its own.
export const ESTIMATED_DATE_LABEL = 'Ngày ước lượng';
export const semesterLabel = (
  semester: Pick<Semester, 'semesterCode' | 'startDate'> &
    Partial<Pick<Semester, 'startDateEstimated'>>,
) =>
  `${semester.semesterCode} · ${semester.startDate ?? NO_START_DATE_LABEL}${
    semester.startDate && semester.startDateEstimated ? ' (ước lượng)' : ''
  }`;

export interface RescheduleInput {
  effectiveSemesterId: string;
  reason: string;
  allowPastSemester?: boolean;
  moveCohorts?: boolean;
}

const vietnamDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
});
export const todayInVietnam = () => vietnamDate.format(new Date());

export function datedSemesterOptions(
  semesters: Semester[],
  today: string,
  currentId?: string,
) {
  return semesters.flatMap((semester) =>
    semester.startDate && semester.id !== currentId
      ? [
          {
            value: semester.id,
            label: `${semesterLabel(semester)} · ${semester.startDate <= today ? 'Đã bắt đầu' : 'Sắp tới'}`,
          },
        ]
      : [],
  );
}

export function resolveSemesterTimeStatus(startDate: string | null) {
  if (!startDate) return { label: 'Chưa xếp lịch', color: 'default' };
  return startDate > todayInVietnam()
    ? { label: 'Sắp tới', color: 'blue' }
    : { label: 'Đã bắt đầu', color: 'default' };
}

export function formatTermInYear(term: number): string {
  switch (term) {
    case 1:
      return 'Học kỳ 1';
    case 2:
      return 'Học kỳ 2';
    case 3:
      return 'Học kỳ Hè';
    default:
      return `Học kỳ ${term}`;
  }
}

// A January intake may fall in an academic year named for the previous year.
export function isBeforeCohortIntake(
  startDate: string | null | undefined,
  intakeYear: number,
) {
  return !!startDate && Number(startDate.slice(0, 4)) < intakeYear;
}

import { describe, expect, it } from 'vitest';
import { COHORT, SEMESTER, cohortSchedule, versionRef } from '../testRender';
import { cohortAssignmentIssue } from './cohortAssignmentIssue';

const existing = cohortSchedule().assignments[0];
const disabled = { ...existing, disabledAt: '2026-11-03T05:00:00Z' };
const selection = {
  rows: [existing],
  cohortIds: [COHORT.id],
  version: versionRef({ id: 'v2', versionNumber: '2.0' }),
  semester: { ...SEMESTER, id: 'same-day', semesterCode: 'OTHER' },
};

describe('cohortAssignmentIssue', () => {
  it('uses the calendar year for a January intake', () => {
    const input = {
      ...selection,
      rows: [],
      cohorts: [{ ...COHORT, intakeYear: 2027 }],
    };
    expect(cohortAssignmentIssue(input)).toBeUndefined();
    expect(
      cohortAssignmentIssue({
        ...input,
        cohorts: [{ ...COHORT, intakeYear: 2028 }],
      }),
    ).toContain('trước năm tuyển sinh');
  });
  it('checks start dates across active assignments only, even for different semester IDs', () => {
    expect(cohortAssignmentIssue(selection)).toContain(
      'đã áp dụng phiên bản 1.0',
    );
    expect(
      cohortAssignmentIssue({ ...selection, rows: [disabled] }),
    ).toBeUndefined();
    expect(
      cohortAssignmentIssue({ ...selection, cohortIds: ['k2'] }),
    ).toBeUndefined();
    expect(
      cohortAssignmentIssue({
        ...selection,
        assignmentId: existing.id,
        version: existing.version,
      }),
    ).toBeUndefined();
  });

  it('flags duplicate pairs anywhere in the batch and distinguishes restore from edit', () => {
    const batch = {
      ...selection,
      cohortIds: ['k2', COHORT.id],
      version: existing.version,
    };
    expect(cohortAssignmentIssue(batch)).toContain('Sửa học kỳ áp dụng');
    expect(cohortAssignmentIssue({ ...batch, rows: [disabled] })).toContain(
      'Khôi phục',
    );
  });

  it('requires a dated effective semester and blocks assignments before it', () => {
    expect(
      cohortAssignmentIssue({
        ...selection,
        rows: [disabled],
        semester: { ...SEMESTER, startDate: '2026-10-01' },
      }),
    ).toContain('2027-01-18');
    expect(
      cohortAssignmentIssue({
        ...selection,
        version: versionRef({ id: 'v2', effectiveSemester: null }),
      }),
    ).toContain('chưa có ngày');
  });
});

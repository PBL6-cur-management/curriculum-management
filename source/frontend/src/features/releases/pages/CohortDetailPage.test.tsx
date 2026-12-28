import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CohortDetail } from '../api/releases';
import { cohortSchedule, json, renderReleasePage } from '../testRender';
import { CohortDetailPage } from './CohortDetailPage';

const REV_A = 'a'.repeat(64);
const REV_B = 'b'.repeat(64);

function makeDetail(
  disabledAt: string | null = null,
  revision = REV_A,
): CohortDetail {
  return {
    cohort: { id: 'c26', cohortCode: 'K2026', intakeYear: 2026 },
    counts: {
      programs: disabledAt ? 0 : 1,
      semesters: 1,
      changeRequests: 0,
    },
    programVersions: [
      {
        id: 'cv1',
        programId: 'p1',
        programCode: 'CNTT-KS-DT',
        programName: 'Công nghệ Thông tin Đặc thù - Kỹ sư',
        versionId: 'v5',
        versionNumber: '5.0',
        versionStatus: 'ACTIVE',
        decisionNumber: '1619/QĐ-ĐHBK',
        fromSemesterId: 's2610',
        fromSemesterCode: '2610',
        fromAcademicYear: '2026-2027',
        fromSemesterStartDate: '2026-08-10',
        fromSemesterStartDateEstimated: false,
        disabledAt,
        scheduleRevision: revision,
      },
    ],
    semesters: [
      {
        id: 's2610',
        semesterCode: '2610',
        academicYear: '2026-2027',
        termInYear: 1,
        startDate: '2026-08-10',
        startDateEstimated: false,
      },
      {
        id: 's2620',
        semesterCode: '2620',
        academicYear: '2026-2027',
        termInYear: 3,
        startDate: '2027-06-01',
        startDateEstimated: true,
      },
    ],
    changeRequests: [],
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('CohortDetailPage', () => {
  it('omits deleted student count and lets assigners disable and restore rows via compact icon actions', async () => {
    const reads: Record<string, unknown> = {
      '/api/cohorts/c26/detail': makeDetail(null, REV_A),
    };
    const writeResponse = vi
      .fn()
      .mockImplementationOnce(() => {
        reads['/api/cohorts/c26/detail'] = makeDetail(
          '2026-12-23T15:00:00.000Z',
          REV_B,
        );
        return json(cohortSchedule({ revision: REV_B }));
      })
      .mockImplementationOnce(() => {
        reads['/api/cohorts/c26/detail'] = makeDetail(null, REV_A);
        return json(cohortSchedule({ revision: REV_A }));
      });

    const { writes } = renderReleasePage({
      path: '/cohorts/:cohortId',
      entry: '/cohorts/c26',
      element: <CohortDetailPage />,
      permissions: ['version.assignCohort'],
      reads,
      writeResponse,
    });

    expect(
      await screen.findByText('Khóa tuyển sinh K2026'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Sinh viên của khóa')).toBeNull();
    expect(screen.getByText('Đang áp dụng')).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Vô hiệu hóa CNTT-KS-DT v5.0' }),
    );
    const disableDialog = within(await screen.findByRole('dialog'));
    fireEvent.click(
      disableDialog.getByRole('button', { name: 'Xác nhận vô hiệu hóa' }),
    );

    expect(
      await screen.findByRole('row', { name: /CNTT-KS-DT.*Đã vô hiệu hóa/ }),
    ).toBeInTheDocument();
    const restoreBtn = screen.getByRole('button', {
      name: 'Khôi phục CNTT-KS-DT v5.0',
    });
    expect(restoreBtn).toBeEnabled();

    fireEvent.click(restoreBtn);
    const restoreDialog = within(await screen.findByRole('dialog'));
    fireEvent.click(
      restoreDialog.getByRole('button', { name: 'Xác nhận khôi phục' }),
    );

    expect(
      await screen.findByRole('row', { name: /CNTT-KS-DT.*Đang áp dụng/ }),
    ).toBeInTheDocument();
    expect(writes).toEqual([
      {
        method: 'PATCH',
        url: '/api/programs/p1/cohort-versions/cv1/status',
        body: { disabled: true, expectedRevision: REV_A },
      },
      {
        method: 'PATCH',
        url: '/api/programs/p1/cohort-versions/cv1/status',
        body: { disabled: false, expectedRevision: REV_B },
      },
    ]);
  });

  it('hides disable/restore icon actions without version.assignCohort permission', async () => {
    renderReleasePage({
      path: '/cohorts/:cohortId',
      entry: '/cohorts/c26',
      element: <CohortDetailPage />,
      permissions: ['semester.manage'],
      reads: { '/api/cohorts/c26/detail': makeDetail(null, REV_A) },
    });

    expect(await screen.findByText('CNTT-KS-DT')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Vô hiệu hóa/ }),
    ).not.toBeInTheDocument();
  });

  it('renders official vs estimated semester dates accurately without false unknown-date tags', async () => {
    renderReleasePage({
      path: '/cohorts/:cohortId',
      entry: '/cohorts/c26',
      element: <CohortDetailPage />,
      permissions: ['semester.manage'],
      reads: { '/api/cohorts/c26/detail': makeDetail(null, REV_A) },
    });

    await screen.findByText('Khóa tuyển sinh K2026');
    fireEvent.click(screen.getByRole('tab', { name: /Các học kỳ của khóa/ }));
    expect(await screen.findByText('Học kỳ 1')).toBeInTheDocument();
    expect(screen.getByText('Học kỳ Hè')).toBeInTheDocument();
    expect(screen.getByText('10/08/2026')).toBeInTheDocument();
    expect(screen.getByText('01/06/2027')).toBeInTheDocument();
    expect(screen.queryByText('Ngày ước lượng')).not.toBeInTheDocument();
    expect(
      screen.queryByText('Chưa rõ ngày chính thức'),
    ).not.toBeInTheDocument();
  });
});

import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SemesterDetail } from '../api/releases';
import { json, renderReleasePage } from '../testRender';
import { SemesterDetailPage } from './SemesterDetailPage';

const DETAIL: SemesterDetail = {
  semester: {
    id: 's1',
    semesterCode: '2610',
    academicYear: '2026-2027',
    term: 1,
    startDate: '2026-09-07',
    startDateEstimated: false,
  },
  counts: {
    releasedVersions: 1,
    cohortAssignments: 1,
    changeRequests: 1,
  },
  releasedVersions: [
    {
      versionId: 'v1',
      programId: 'p1',
      programCode: '7480201',
      programName: 'Công nghệ thông tin',
      versionNumber: '2.0',
      status: 'ACTIVE',
      decisionNumber: 'QĐ-2026/01',
    },
  ],
  cohortAssignments: [
    {
      id: 'a1',
      cohortCode: 'K2026',
      intakeYear: 2026,
      programId: 'p1',
      programCode: '7480201',
      programName: 'Công nghệ thông tin',
      versionId: 'v1',
      versionNumber: '2.0',
      decisionNumber: 'QĐ-2026/01',
    },
  ],
  changeRequests: [
    {
      id: 'cr1',
      requestCode: 'DX-2026-001',
      title: 'Cập nhật đề cương môn Cơ sở dữ liệu',
      requestType: 'SYLLABUS_CONTENT',
      status: 'PENDING_ACADEMIC_OFFICE',
      createdAt: '2026-08-01T00:00:00.000Z',
    },
  ],
};

function renderDetail(response: unknown = DETAIL) {
  return renderReleasePage({
    path: '/semesters/:semesterId',
    entry: '/semesters/s1',
    element: <SemesterDetailPage />,
    permissions: ['semester.manage'],
    reads: { '/api/semesters/s1/detail': response },
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('SemesterDetailPage', () => {
  it('renders header, summary KPIs, and all three tabs from GET /api/semesters/:id/detail', async () => {
    renderDetail();

    expect(
      await screen.findByText('Học kỳ 2610 · Năm học 2026-2027'),
    ).toBeInTheDocument();
    expect(screen.getByText('Đề xuất liên quan')).toBeInTheDocument();
    expect(screen.getByText('QĐ-2026/01')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'v2.0' })).toHaveAttribute(
      'href',
      '/programs/p1/versions/v1',
    );

    fireEvent.click(
      screen.getByRole('tab', {
        name: /Gán phiên bản cho Khóa tuyển sinh/,
      }),
    );
    expect(await screen.findByText('K2026')).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('tab', {
        name: /Đề xuất thay đổi dự kiến hiệu lực/,
      }),
    );
    expect(
      await screen.findByRole('link', { name: 'DX-2026-001' }),
    ).toHaveAttribute('href', '/change-requests/cr1');
    expect(
      screen.getByText('Cập nhật đề cương môn Cơ sở dữ liệu'),
    ).toBeInTheDocument();
  });

  it('shows 404 state when semester is not found', async () => {
    renderDetail(json({ message: 'Không tìm thấy học kỳ.' }, 404));
    expect(
      await screen.findByText('Không tìm thấy học kỳ'),
    ).toBeInTheDocument();
  });
});

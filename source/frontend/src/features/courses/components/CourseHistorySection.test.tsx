import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';
import { CourseHistorySection } from './CourseHistorySection';

const refetch = vi.hoisted(() => vi.fn());
const history = vi.hoisted(() => vi.fn());
vi.mock('../hooks/useCourses', () => ({
  useCourseHistory: history,
}));

it('shows a retryable error instead of empty history when loading fails', () => {
  history.mockReturnValue({ isError: true, isPending: false, refetch });
  render(
    <MemoryRouter>
      <CourseHistorySection courseId="c1" />
    </MemoryRouter>,
  );
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Không tải được lịch sử học phần.',
  );
  expect(
    screen.queryByText('Chưa có phiên bản đề cương chi tiết nào.'),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByText('Chưa có đề xuất điều chỉnh nào cho học phần này.'),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByText('Chưa có đề xuất điều chỉnh nào được phê duyệt.'),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
  expect(refetch).toHaveBeenCalledOnce();
});

it.each([true, false])(
  'marks the active revision and respects link permissions (%s)',
  (allowed) => {
    history.mockReturnValue({
      data: {
        revisions: [
          { id: 'v3', revisionNumber: 3, status: 'PENDING', isActive: true },
          {
            id: 'v2',
            revisionNumber: 2,
            status: 'PUBLISHED',
            isActive: true,
            originRequestId: 'r1',
            originRequestCode: 'DX1',
            originRequestTitle: 'Đổi tên',
          },
          {
            id: 'v1',
            revisionNumber: 1,
            status: 'HISTORICAL',
            isActive: false,
          },
        ],
        changeRequests: [
          {
            id: 'r1',
            requestCode: 'DX1',
            requestType: 'SYLLABUS_CONTENT',
            status: 'EFFECTIVE',
            title: 'Đổi tên',
          },
        ],
      },
    });
    render(
      <MemoryRouter>
        <CourseHistorySection
          courseId="c1"
          canViewSyllabus={allowed}
          canViewRequests={allowed}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText('Lần 3').closest('tr')).toHaveTextContent(
      'Chờ hiệu lực',
    );
    expect(screen.getByText('Lần 3').closest('tr')).not.toHaveTextContent(
      'Đang hiệu lực',
    );
    expect(screen.getByText('Lần 2').closest('tr')).toHaveTextContent(
      'Đang hiệu lực',
    );
    expect(screen.getByText('Lần 1').closest('tr')).not.toHaveTextContent(
      'Đang hiệu lực',
    );
    if (allowed) {
      expect(screen.getByRole('link', { name: 'DX1' })).toHaveAttribute(
        'href',
        '/change-requests/r1',
      );
      expect(
        screen.getByRole('link', { name: /Mở trang Đề cương/ }),
      ).toHaveAttribute('href', '/courses/c1/syllabus');
    } else {
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
      expect(screen.getAllByText('DX1')).toHaveLength(2);
    }
  },
);

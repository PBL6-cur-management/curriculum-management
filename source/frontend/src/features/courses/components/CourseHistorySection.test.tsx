import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';
import { CourseHistorySection } from './CourseHistorySection';

const refetch = vi.hoisted(() => vi.fn());
vi.mock('../hooks/useCourses', () => ({
  useCourseHistory: () => ({ isError: true, isPending: false, refetch }),
}));

it('shows a retryable error instead of empty history when loading fails', () => {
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
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
  expect(refetch).toHaveBeenCalledOnce();
});

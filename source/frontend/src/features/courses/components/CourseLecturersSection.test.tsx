import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { App, ConfigProvider } from 'antd';
import { beforeEach, expect, it, vi } from 'vitest';
import type { CourseDetail } from '../api/courses';
import { CourseLecturersSection } from './CourseLecturersSection';

const hooks = vi.hoisted(() => ({
  candidates: vi.fn(),
  add: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
}));
vi.mock('../hooks/useCourses', () => ({
  useCourseLecturerCandidates: hooks.candidates,
  useAddCourseLecturer: () => ({ mutateAsync: hooks.add, isPending: false }),
  useUpdateCourseLecturer: () => ({ mutate: hooks.update, isPending: false }),
  useRemoveCourseLecturer: () => ({ mutate: hooks.remove, isPending: false }),
}));

const course: CourseDetail = {
  id: 'c1',
  courseCode: 'IT001',
  courseSymbol: null,
  courseName: 'Nhập môn',
  englishName: null,
  credits: '3',
  courseType: 'THEORY',
  status: 'ACTIVE',
  isCore: false,
  knowledgeBlock: null,
  requiresDirectorApprovalOverride: null,
  ownerFaculty: { id: 'f1', unitCode: 'CNTT', unitName: 'Khoa CNTT' },
  ownerGroup: null,
  isForeign: false,
  programsUsing: [],
  editPath: 'DIRECT',
  canChangeStatus: false,
  canManageLecturers: true,
  equivalenceGroup: null,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  lecturers: [
    {
      id: 'cl1',
      courseId: 'c1',
      lecturerId: 'u1',
      userCode: 'GV01',
      fullName: 'Nguyễn Văn An',
      username: 'an',
      email: null,
      orgUnit: null,
      isPrimary: true,
    },
  ],
};

function renderLecturers() {
  render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <App>
        <CourseLecturersSection course={course} />
      </App>
    </ConfigProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  hooks.candidates.mockReturnValue({
    data: [
      { id: 'u2', fullName: 'Trần Bình', userCode: 'GV02', orgUnit: null },
    ],
    isFetching: false,
  });
});

it('names the lecturer on the remove button', () => {
  renderLecturers();
  expect(
    screen.getByRole('button', { name: 'Gỡ giảng viên Nguyễn Văn An' }),
  ).toBeInTheDocument();
});

it('clears the selection, search and primary flag when cancelling an assignment', async () => {
  renderLecturers();
  fireEvent.click(screen.getByRole('button', { name: /Thêm giảng viên/ }));
  const dialog = await screen.findByRole('dialog');
  const search = within(dialog).getByRole('combobox');
  fireEvent.change(search, { target: { value: 'Bình' } });
  fireEvent.mouseDown(search);
  fireEvent.click(
    await screen.findByText('Trần Bình (GV02)', {
      selector: '.ant-select-item-option-content',
    }),
  );
  fireEvent.click(within(dialog).getByRole('checkbox'));
  await waitFor(() =>
    expect(
      within(dialog).getByText(/sẽ thay thế giảng viên phụ trách chính/),
    ).toBeVisible(),
  );
  fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
  );
  expect(hooks.candidates).toHaveBeenLastCalledWith('c1', '', false);
  fireEvent.click(screen.getByRole('button', { name: /Thêm giảng viên/ }));
  const reopened = await screen.findByRole('dialog');
  expect(within(reopened).getByRole('checkbox')).not.toBeChecked();
  expect(within(reopened).getByRole('combobox')).toHaveValue('');
  fireEvent.click(within(reopened).getByRole('button', { name: 'Lưu' }));
  expect(
    await screen.findByText('Chọn giảng viên cần phân công.'),
  ).toBeInTheDocument();
  expect(hooks.add).not.toHaveBeenCalled();
});

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CREDITS_MESSAGE } from '../schema/courseRules';
import { CourseFormPage } from './CourseFormPage';

const allowed = vi.hoisted(() => new Set<string>());
vi.mock('../../../shared/auth/useCan', () => ({
  useCan: (code: string) => allowed.has(code),
}));
vi.mock('../../../shared/org-units/OrgUnitSelect', () => ({
  OrgUnitSelect: ({
    value,
    onChange,
  }: {
    value?: string | null;
    onChange?: (value: string | null) => void;
  }) => (
    <input
      aria-label="Khoa phụ trách"
      value={value ?? ''}
      onChange={(event) => onChange?.(event.target.value || null)}
    />
  ),
}));

const course = {
  id: 'c1',
  courseCode: 'IT001',
  courseName: 'Nhập môn',
  englishName: null,
  credits: '2.5',
  courseType: 'THEORY',
  status: 'ACTIVE',
  ownerFaculty: { id: 'f1', unitCode: 'KHOA_CNTT', unitName: 'Khoa CNTT' },
  ownerGroup: {
    id: 'g1',
    groupCode: 'G1',
    groupName: 'Lập trình',
    status: 'ACTIVE',
  },
  isForeign: false,
  knowledgeBlock: { id: 'kb1', blockName: 'Cơ sở ngành', blockCode: 'CSN' },
  programsUsing: [],
  editPath: 'DIRECT',
  canChangeStatus: true,
  createdAt: '2026-10-19T00:00:00.000Z',
  updatedAt: '2026-10-19T00:00:00.000Z',
};
const groups = [
  {
    id: 'g1',
    groupCode: 'G1',
    groupName: 'Lập trình',
    status: 'ACTIVE',
    faculty: { id: 'f1', unitCode: 'KHOA_CNTT', unitName: 'Khoa CNTT' },
    activeMemberCount: 1,
    activeCoordinators: [],
    hasActiveCoordinator: false,
  },
];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

function renderForm(
  path: string,
  write: () => Response = () => json(course, 201),
  detail: object = course,
  detailStatus = 200,
) {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (init?.method === 'POST' || init?.method === 'PATCH')
      return Promise.resolve(write());
    return Promise.resolve(
      url.includes('/subject-groups')
        ? json(groups)
        : url.includes('/knowledge-blocks')
          ? json([{ id: 'kb1', blockName: 'Cơ sở ngành', blockCode: 'CSN' }])
          : url.startsWith('/api/courses/')
            ? json(detail, detailStatus)
            : json([]),
    );
  });
  vi.stubGlobal('fetch', fetchMock);
  const router = createMemoryRouter(
    [
      { path: '/courses/new', element: <CourseFormPage /> },
      { path: '/courses/:courseId/edit', element: <CourseFormPage /> },
      { path: '/courses/:courseId', element: <p>Chi tiết học phần</p> },
    ],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <App>
        <RouterProvider router={router} />
      </App>
    </QueryClientProvider>,
  );
  return fetchMock;
}

const writes = (fetchMock: ReturnType<typeof renderForm>) =>
  fetchMock.mock.calls.filter(
    ([, init]) => init?.method === 'POST' || init?.method === 'PATCH',
  );

async function pickType(label: string) {
  fireEvent.mouseDown(screen.getByLabelText('Loại học phần'));
  fireEvent.click(await screen.findByText(label));
}

async function pickKnowledgeBlock() {
  fireEvent.mouseDown(screen.getByLabelText('Khối kiến thức'));
  fireEvent.click(await screen.findByText('Cơ sở ngành (CSN)'));
}

describe('CourseFormPage', () => {
  beforeEach(() => {
    allowed.clear();
    allowed.add('course.edit');
    allowed.add('subjectGroup.view');
  });

  it.each([
    [403, 'Bạn không có quyền sửa học phần này'],
    [404, 'Không tìm thấy học phần'],
    [500, 'Không tải được thông tin học phần'],
  ])('blocks editing after a %s response', async (status, title) => {
    const fetchMock = renderForm('/courses/c1/edit', undefined, {}, status);
    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.queryByLabelText('Mã học phần')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Lưu' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Về danh mục học phần' }),
    ).toBeInTheDocument();
    expect(writes(fetchMock)).toHaveLength(0);
  });

  it('directs a released course to a prefilled change request', async () => {
    renderForm('/courses/c1/edit', undefined, {
      ...course,
      editPath: 'VIA_REQUEST',
    });
    expect(
      await screen.findByText('Học phần đã thuộc phiên bản ban hành'),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Mã học phần')).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Về chi tiết học phần' }),
    ).toHaveAttribute('href', '/courses/c1');
    expect(
      screen.getByRole('link', { name: 'Tạo đề xuất thay đổi' }),
    ).toHaveAttribute(
      'href',
      '/change-requests/new?type=COURSE_RELATION&targetType=COURSE&targetId=c1',
    );
  });

  it('blocks an explicit null edit path', async () => {
    renderForm('/courses/c1/edit', undefined, { ...course, editPath: null });
    expect(
      await screen.findByText('Bạn không có quyền sửa trực tiếp học phần này'),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Mã học phần')).not.toBeInTheDocument();
  });

  it('keeps compatibility with course data that omits editPath', async () => {
    const { editPath: _editPath, ...legacyCourse } = course;
    renderForm('/courses/c1/edit', undefined, legacyCourse);
    expect(await screen.findByLabelText('Mã học phần')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Lưu' })).toBeInTheDocument();
  });

  it('names the missing required fields without sending a request', async () => {
    const fetchMock = renderForm('/courses/new');
    fireEvent.click(await screen.findByRole('button', { name: 'Lưu' }));
    expect(await screen.findByText('Nhập tên học phần.')).toBeInTheDocument();
    expect(screen.getByText('Chọn loại học phần.')).toBeInTheDocument();
    expect(screen.getByText('Chọn khối kiến thức.')).toBeInTheDocument();
    expect(screen.getByText('Chọn khoa phụ trách.')).toBeInTheDocument();
    expect(writes(fetchMock)).toHaveLength(0);
  });

  it('refuses negative credits and states the valid range', async () => {
    const fetchMock = renderForm('/courses/new');
    fireEvent.change(await screen.findByLabelText('Số tín chỉ'), {
      target: { value: '-1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    expect(await screen.findByText(CREDITS_MESSAGE)).toBeInTheDocument();
    expect(writes(fetchMock)).toHaveLength(0);
  });

  it('disables auto-generated code and posts credits as a string without courseCode', async () => {
    const fetchMock = renderForm('/courses/new');
    const code = await screen.findByLabelText('Mã học phần');
    expect(code).toBeDisabled();
    expect(code).toHaveValue('Tự sinh theo khoa phụ trách');
    expect(screen.queryByLabelText('Tên tiếng Anh')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Tên học phần'), {
      target: { value: 'Lập trình' },
    });
    fireEvent.change(screen.getByLabelText('Số tín chỉ'), {
      target: { value: '2.5' },
    });
    fireEvent.change(screen.getByLabelText('Khoa phụ trách'), {
      target: { value: 'f1' },
    });
    await pickType('Lý thuyết');
    await pickKnowledgeBlock();
    fireEvent.click(screen.getByRole('switch', { name: 'Học phần cốt lõi' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(writes(fetchMock)).toHaveLength(1));
    const [url, init] = writes(fetchMock)[0];
    expect(String(url)).toBe('/api/courses');
    const body = JSON.parse(String(init?.body));
    expect(body).not.toHaveProperty('courseCode');
    expect(body).toMatchObject({
      courseName: 'Lập trình',
      credits: '2.5',
      courseType: 'THEORY',
      ownerFacultyId: 'f1',
      knowledgeBlockId: 'kb1',
      isCore: true,
    });
    expect(await screen.findByText('Chi tiết học phần')).toBeInTheDocument();
  });

  it('shows faculty prefix in disabled auto-generated code field when faculty is selected', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      return Promise.resolve(
        url.includes('/org-units')
          ? json([
              {
                id: 'f1',
                unitCode: 'KHOA_CNTT',
                unitName: 'Khoa Công nghệ Thông tin',
                unitType: 'FACULTY',
                status: 'ACTIVE',
              },
            ])
          : url.includes('/subject-groups')
            ? json(groups)
            : url.includes('/knowledge-blocks')
              ? json([{ id: 'kb1', blockName: 'Cơ sở ngành', blockCode: 'CSN' }])
              : json([]),
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    const router = createMemoryRouter(
      [{ path: '/courses/new', element: <CourseFormPage /> }],
      { initialEntries: ['/courses/new'] },
    );
    render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <App>
          <RouterProvider router={router} />
        </App>
      </QueryClientProvider>,
    );
    fireEvent.change(await screen.findByLabelText('Khoa phụ trách'), {
      target: { value: 'f1' },
    });
    await waitFor(() =>
      expect(screen.getByLabelText('Mã học phần')).toHaveValue(
        '102xxxx (tự sinh)',
      ),
    );
    expect(screen.getByLabelText('Mã học phần')).toBeDisabled();
  });

  it('disables the code in edit mode and patches without a courseCode', async () => {
    const fetchMock = renderForm('/courses/c1/edit', () => json(course), {
      ...course,
      englishName: 'Introduction to Programming',
      isCore: true,
    });
    const code = await screen.findByLabelText('Mã học phần');
    await waitFor(() => expect(code).toHaveValue('IT001'));
    expect(code).toBeDisabled();
    const core = screen.getByRole('switch', { name: 'Học phần cốt lõi' });
    expect(core).toBeChecked();
    fireEvent.click(core);
    expect(screen.queryByLabelText('Tên tiếng Anh')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Số tín chỉ'), {
      target: { value: '3' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(writes(fetchMock)).toHaveLength(1));
    const [url, init] = writes(fetchMock)[0];
    expect(String(url)).toBe('/api/courses/c1');
    expect(init?.method).toBe('PATCH');
    const body = JSON.parse(String(init?.body));
    expect(body).not.toHaveProperty('courseCode');
    expect(body).toMatchObject({
      credits: '3',
      isCore: false,
      knowledgeBlockId: 'kb1',
      ownerGroupId: 'g1',
      englishName: 'Introduction to Programming',
    });
  });

  it('warns before editing a course that programs use, with their semester (US-028 AC1)', async () => {
    renderForm('/courses/c1/edit', undefined, {
      ...course,
      programsUsing: [
        {
          programId: 'p1',
          programCode: '1024034',
          programName: 'Kỹ thuật máy tính',
          versionLabel: null,
          plannedSemester: 3,
        },
      ],
    });
    expect(
      await screen.findByText('Học phần đang được dùng ở các chương trình sau'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: '1024034 — Kỹ thuật máy tính' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Nháp, học kỳ 3/)).toBeInTheDocument();
  });

  it('says when no program uses the course being edited (US-028 AC2)', async () => {
    renderForm('/courses/c1/edit');
    expect(
      await screen.findByText('Học phần chưa được chương trình nào sử dụng'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Học phần đang được dùng ở các chương trình sau'),
    ).not.toBeInTheDocument();
  });

  it('clears the group when the faculty changes', async () => {
    const fetchMock = renderForm('/courses/c1/edit', () => json(course));
    const faculty = await screen.findByLabelText('Khoa phụ trách');
    await waitFor(() => expect(faculty).toHaveValue('f1'));
    fireEvent.change(faculty, { target: { value: 'f2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(writes(fetchMock)).toHaveLength(1));
    expect(JSON.parse(String(writes(fetchMock)[0][1]?.body))).toMatchObject({
      ownerFacultyId: 'f2',
      ownerGroupId: null,
    });
  });

  it('does not send the group when the caller cannot list groups', async () => {
    allowed.delete('subjectGroup.view');
    const fetchMock = renderForm('/courses/c1/edit', () => json(course));
    const code = await screen.findByLabelText('Mã học phần');
    await waitFor(() => expect(code).toHaveValue('IT001'));
    expect(screen.queryByLabelText('Nhóm phụ trách')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(writes(fetchMock)).toHaveLength(1));
    expect(
      JSON.parse(String(writes(fetchMock)[0][1]?.body)),
    ).not.toHaveProperty('ownerGroupId');
  });
});

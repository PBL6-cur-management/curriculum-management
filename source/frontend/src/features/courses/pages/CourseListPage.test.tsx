import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { App, ConfigProvider } from 'antd';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CourseListPage, toCourseQuery } from './CourseListPage';

const allowed = vi.hoisted(() => new Set<string>());
vi.mock('../../../shared/auth/useCan', () => ({
  useCan: (code: string) => allowed.has(code),
}));

const HOME = { id: 'f1', unitCode: 'KHOA_CNTT', unitName: 'Khoa CNTT' };
const MATH = { id: 'f2', unitCode: 'KHOA_TOAN', unitName: 'Khoa Toán' };
const page = {
  items: [
    {
      id: 'c1',
      courseCode: 'IT001',
      courseName: 'Nhập môn lập trình',
      englishName: null,
      credits: '2.5',
      courseType: 'THEORY',
      status: 'ACTIVE',
      ownerFaculty: HOME,
      ownerGroup: null,
      isForeign: false,
    },
    {
      id: 'c2',
      courseCode: 'MATH01',
      courseName: 'Giải tích',
      englishName: null,
      credits: '3',
      courseType: 'THEORY',
      status: 'ACTIVE',
      ownerFaculty: MATH,
      ownerGroup: null,
      isForeign: true,
    },
  ],
  total: 45,
  page: 1,
  pageSize: 20,
};

function mockFetch() {
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    const body = url.includes('/api/courses')
      ? page
      : url.includes('/knowledge-blocks')
        ? [{ id: 'kb1', blockCode: 'CSN', blockName: 'Cơ sở ngành' }]
        : url.includes('/org-units') || url.includes('/subject-groups')
          ? []
          : {};
    return Promise.resolve(new Response(JSON.stringify(body)));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function courseRequests(fetchMock: ReturnType<typeof mockFetch>): URL[] {
  return fetchMock.mock.calls
    .map(([input]) => String(input))
    .filter((url) => url.startsWith('/api/courses'))
    .map((url) => new URL(url, 'http://localhost'));
}

function renderPage(path = '/courses') {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <ConfigProvider theme={{ token: { motion: false } }}>
        <App>
          <MemoryRouter initialEntries={[path]}>
            <CourseListPage />
          </MemoryRouter>
        </App>
      </ConfigProvider>
    </QueryClientProvider>,
  );
}

describe('CourseListPage', () => {
  beforeEach(() => {
    allowed.clear();
  });

  it('defaults to ACTIVE courses ("Đang sử dụng")', async () => {
    const fetchMock = mockFetch();
    renderPage();
    await screen.findByText('Nhập môn lập trình');
    const params = courseRequests(fetchMock).at(-1)!.searchParams;
    expect(params.get('status')).toBe('ACTIVE');
    expect(screen.getAllByText('Đang sử dụng').length).toBeGreaterThanOrEqual(
      1,
    );
  });

  it('keeps picker scope out of catalog URLs and omits Excel export UI', async () => {
    const fetchMock = mockFetch();
    renderPage(
      '/courses?ownerFacultyId=f1&ownerGroupId=g1&q=IT&isCore=false&knowledgeBlockId=kb1&allCatalog=true',
    );
    await screen.findByText('Nhập môn lập trình');
    const params = courseRequests(fetchMock).at(-1)!.searchParams;
    expect(params.has('allCatalog')).toBe(false);
    expect(params.get('ownerGroupId')).toBe('g1');
    expect(params.get('knowledgeBlockId')).toBe('kb1');
    expect(params.get('isCore')).toBe('false');
    expect(await screen.findByText('Cơ sở ngành')).toBeVisible();
    expect(screen.getByText('Không cốt lõi')).toBeVisible();
    expect(
      screen.queryByRole('button', { name: /Xuất Excel thống kê/ }),
    ).not.toBeInTheDocument();
  });

  it('resets pagination and keeps false when filtering by non-core courses', async () => {
    const fetchMock = mockFetch();
    renderPage('/courses?page=2&knowledgeBlockId=kb1');
    await screen.findByText('Nhập môn lập trình');
    fireEvent.mouseDown(
      screen.getByRole('combobox', { name: 'Lọc học phần cốt lõi' }),
    );
    fireEvent.click(
      await screen.findByText('Không cốt lõi', {
        selector: '.ant-select-item-option-content',
      }),
    );
    await waitFor(() => {
      const params = courseRequests(fetchMock).at(-1)!.searchParams;
      expect(params.get('isCore')).toBe('false');
      expect(params.get('page')).toBe('1');
      expect(params.get('knowledgeBlockId')).toBe('kb1');
    });
  });

  it('requires a knowledge block in the quick creation modal', async () => {
    allowed.add('course.edit');
    const fetchMock = mockFetch();
    renderPage();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Thêm học phần' }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    const block = dialog.getByLabelText('Khối kiến thức');
    fireEvent.click(dialog.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(block).toBeInvalid());
    await waitFor(() =>
      expect(dialog.getByText('Chọn khối kiến thức.')).toBeVisible(),
    );
    fireEvent.mouseDown(block);
    fireEvent.click(
      await screen.findByText('Cơ sở ngành (CSN)', {
        selector: '.ant-select-item-option-content',
      }),
    );
    await waitFor(() => expect(block).toBeValid());
    expect(courseRequests(fetchMock)).toHaveLength(1);
  });

  it('renders rows without the other-faculty tag/filter and hides the add button without course.edit', async () => {
    mockFetch();
    renderPage();
    expect(await screen.findByText('Nhập môn lập trình')).toBeInTheDocument();
    const row = screen.getByText('Giải tích').closest('tr')!;
    expect(screen.getByRole('columnheader', { name: 'Khoa' })).toBeVisible();
    expect(screen.queryByRole('columnheader', { name: 'Loại' })).toBeNull();
    expect(
      screen.queryByRole('columnheader', { name: 'Nhóm chuyên môn' }),
    ).toBeNull();
    expect(row).not.toHaveTextContent('Khoa khác');
    expect(
      screen.queryByRole('radio', { name: 'Của Khoa' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('radio', { name: 'Khoa khác' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Thêm học phần' }),
    ).not.toBeInTheDocument();
  });

  it('opens the create-course modal when clicking Thêm học phần with course.edit', async () => {
    allowed.add('course.edit');
    mockFetch();
    renderPage();
    const button = await screen.findByRole('button', { name: 'Thêm học phần' });
    fireEvent.click(button);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    const codeInput = screen.getByLabelText('Mã học phần');
    expect(codeInput).toBeDisabled();
    expect(codeInput).toHaveValue('Tự sinh theo khoa phụ trách');
  });

  it('sends one search request after the debounce with q', async () => {
    const fetchMock = mockFetch();
    renderPage();
    await screen.findByText('Nhập môn lập trình');
    const before = courseRequests(fetchMock).length;
    fireEvent.change(screen.getByPlaceholderText('Tìm mã, tên học phần...'), {
      target: { value: 'IT0' },
    });
    expect(courseRequests(fetchMock)).toHaveLength(before);
    await waitFor(() =>
      expect(courseRequests(fetchMock).at(-1)?.searchParams.get('q')).toBe(
        'IT0',
      ),
    );
    expect(courseRequests(fetchMock)).toHaveLength(before + 1);
  });

  it('sorts by credits descending after two clicks on the header', async () => {
    const fetchMock = mockFetch();
    renderPage();
    await screen.findByText('Nhập môn lập trình');
    const header = screen.getByRole('columnheader', { name: /Tín chỉ/ });
    fireEvent.click(header);
    fireEvent.click(header);
    await waitFor(() => {
      const last = courseRequests(fetchMock).at(-1)!;
      expect(last.searchParams.get('sort')).toBe('credits');
      expect(last.searchParams.get('order')).toBe('desc');
    });
  });
});

describe('toCourseQuery', () => {
  const base = {
    page: 3,
    pageSize: 50,
    sort: 'courseName',
    order: 'desc',
  } as const;

  it('maps the sorter to sort and order and keeps the page', () => {
    expect(
      toCourseQuery(
        base,
        { current: 2, pageSize: 50 },
        {
          columnKey: 'credits',
          order: 'descend',
        },
      ),
    ).toMatchObject({ page: 2, pageSize: 50, sort: 'credits', order: 'desc' });
  });

  it('clears sort and order when the sort is cleared so backend default applies', () => {
    expect(toCourseQuery(base, { current: 3, pageSize: 50 }, {})).toMatchObject(
      { sort: undefined, order: undefined },
    );
  });
});

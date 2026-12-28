import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MajorsPage } from './MajorsPage';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

const MAJOR_PAGE = {
  items: [
    {
      id: 'm1',
      majorCode: '7480201',
      majorName: 'Công nghệ Thông tin',
      englishName: 'Information Technology',
      degreeGroup: 'CD01',
      faculty: { id: 'f1', unitCode: 'KHOA_CNTT', unitName: 'Khoa CNTT' },
      status: 'ACTIVE',
      programCount: 3,
      activeProgramCount: 2,
      createdAt: '2026-10-01T00:00:00.000Z',
      updatedAt: '2026-10-01T00:00:00.000Z',
    },
  ],
  total: 1,
  page: 1,
  pageSize: 20,
};

function renderPage(permissions: string[] = ['program.view', 'major.manage']) {
  const writes: { method: string; url: string; body: unknown }[] = [];
  const requestedUrls: string[] = [];

  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      requestedUrls.push(url);
      if (init?.method && init.method !== 'GET') {
        writes.push({
          method: init.method,
          url,
          body: init.body ? JSON.parse(String(init.body)) : undefined,
        });
        return Promise.resolve(json(MAJOR_PAGE.items[0]));
      }
      if (url === '/api/auth/me') {
        return Promise.resolve(
          json({
            id: 'u1',
            username: 'admin',
            userCode: 'AD',
            fullName: 'Quản trị',
            email: null,
            mustChangePassword: false,
            orgUnit: null,
            roles: [],
            permissions,
          }),
        );
      }
      if (url === '/api/org-units') {
        return Promise.resolve(
          json([
            {
              id: 'f1',
              unitCode: 'KHOA_CNTT',
              unitName: 'Khoa CNTT',
              unitType: 'FACULTY',
              isExternal: false,
              parentUnitId: null,
              status: 'ACTIVE',
            },
          ]),
        );
      }
      if (url.startsWith('/api/majors')) {
        return Promise.resolve(json(MAJOR_PAGE));
      }
      return Promise.resolve(json({}));
    }),
  );

  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
          },
        })
      }
    >
      <App>
        <MemoryRouter>
          <MajorsPage />
        </MemoryRouter>
      </App>
    </QueryClientProvider>,
  );

  return { writes, requestedUrls };
}

afterEach(() => vi.unstubAllGlobals());

describe('MajorsPage', () => {
  it('renders national majors with quick-nav links, counts, and read-only actions', async () => {
    renderPage(['program.view']);
    const codeLink = (await screen.findByText('7480201')).closest('a');
    expect(codeLink).toHaveAttribute('href', '/majors/m1');

    const nameLink = screen.getByText('Công nghệ Thông tin').closest('a');
    expect(nameLink).toHaveAttribute('href', '/majors/m1');

    expect(screen.getByText('Đại học')).toBeInTheDocument();

    const facultyLink = screen.getByText('Khoa CNTT').closest('a');
    expect(facultyLink).toHaveAttribute('href', '/programs?facultyId=f1');

    const programCountLink = screen
      .getByText('3 (2 đang đào tạo)')
      .closest('a');
    expect(programCountLink).toHaveAttribute(
      'href',
      '/programs?majorId=m1&status=ALL',
    );

    expect(screen.queryByText(/Sinh viên/)).not.toBeInTheDocument();

    expect(
      screen.queryByRole('link', { name: 'Danh sách CTĐT' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Báo cáo so sánh' }),
    ).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Thao tác ngành 7480201' }),
    );
    expect(
      await screen.findByRole('link', { name: 'Chi tiết' }),
    ).toHaveAttribute('href', '/majors/m1');
    expect(screen.getByRole('link', { name: 'CTĐT' })).toHaveAttribute(
      'href',
      '/programs?majorId=m1&status=ALL',
    );
    expect(
      screen.queryByRole('button', { name: /Thêm ngành/ }),
    ).not.toBeInTheDocument();
  });

  it('defaults to active majors with programs and removes hasPrograms when toggling off', async () => {
    const { requestedUrls } = renderPage(['program.view']);
    await screen.findByText('7480201');

    const initialMajorUrl = requestedUrls.find((u) =>
      u.startsWith('/api/majors'),
    );
    expect(initialMajorUrl).toContain('status=ACTIVE');
    expect(initialMajorUrl).toContain('hasPrograms=true');

    const toggle = screen.getByRole('switch');
    expect(toggle).toBeChecked();
    fireEvent.click(toggle);

    await waitFor(() => {
      const latestMajorUrl = requestedUrls
        .filter((u) => u.startsWith('/api/majors'))
        .at(-1);
      expect(latestMajorUrl).toContain('status=ACTIVE');
      expect(latestMajorUrl).not.toContain('hasPrograms=true');
    });
  });

  it('creates a new major when permitted', async () => {
    const { writes } = renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Thêm ngành/ }));
    fireEvent.change(await screen.findByLabelText('Mã ngành'), {
      target: { value: '7480106' },
    });
    fireEvent.change(screen.getByLabelText('Tên ngành'), {
      target: { value: 'Kỹ thuật Máy tính' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo ngành' }));
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toEqual({
      method: 'POST',
      url: '/api/majors',
      body: expect.objectContaining({
        majorCode: '7480106',
        majorName: 'Kỹ thuật Máy tính',
      }),
    });
  });

  it('allows omitting majorCode when degreeGroup is selected for auto-generation', async () => {
    const { writes } = renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Thêm ngành/ }));
    fireEvent.mouseDown(await screen.findByLabelText('Bậc đào tạo'));
    fireEvent.click(
      await screen.findByText('Đại học (7xxxxxx)', {
        selector: '.ant-select-item-option-content',
      }),
    );
    fireEvent.change(screen.getByLabelText('Tên ngành'), {
      target: { value: 'Khoa học Dữ liệu' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo ngành' }));
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toEqual({
      method: 'POST',
      url: '/api/majors',
      body: {
        majorName: 'Khoa học Dữ liệu',
        englishName: null,
        degreeGroup: 'CD01',
        facultyId: null,
      },
    });
  });

  it('blocks saving when manual majorCode prefix mismatches selected degreeGroup', async () => {
    const { writes } = renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Thêm ngành/ }));
    fireEvent.mouseDown(await screen.findByLabelText('Bậc đào tạo'));
    fireEvent.click(
      await screen.findByText('Đại học (7xxxxxx)', {
        selector: '.ant-select-item-option-content',
      }),
    );
    fireEvent.change(screen.getByLabelText('Mã ngành'), {
      target: { value: '8480106' },
    });
    fireEvent.change(screen.getByLabelText('Tên ngành'), {
      target: { value: 'Ngành sai bậc' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo ngành' }));
    expect(
      await screen.findByText(
        'Mã ngành bậc Đại học phải bắt đầu bằng "7" (7xxxxxx).',
      ),
    ).toBeInTheDocument();
    expect(writes).toHaveLength(0);
  });
});

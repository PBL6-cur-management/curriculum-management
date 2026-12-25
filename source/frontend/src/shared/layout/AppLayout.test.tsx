import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { App, ConfigProvider } from 'antd';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ROUTES } from '../../routes';
import { AppLayout } from './AppLayout';
import { rememberLocation, resolveBackTarget } from './navigationMemory';

afterEach(() => vi.unstubAllGlobals());

describe('AppLayout', () => {
  it('avoids notification requests and role changes while a password change is required', () => {
    const client = new QueryClient();
    const roles = [
      { roleCode: 'R1', roleName: 'Phòng Đào tạo' },
      { roleCode: 'R5', roleName: 'Giảng viên' },
    ];
    client.setQueryData(['auth', 'me'], {
      mustChangePassword: true,
      fullName: 'Cán bộ đào tạo',
      availableRoles: roles,
      roles,
      permissions: [],
    });
    renderStaffLayout(ROUTES.home, client);
    expect(screen.getByText('Cán bộ đào tạo')).toBeInTheDocument();
    expect(screen.queryByLabelText('Chuyển đổi vai trò')).toBeNull();
    expect(screen.queryByLabelText('Thông báo')).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Đăng xuất' })).toBeVisible();
  });

  it('keeps navigation and account controls accessible with the sidebar collapsed', async () => {
    const accountName = 'Nguyễn Thị Thuý An';
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const endpoint = String(input);
      if (endpoint === '/api/auth/me')
        return Response.json({
          fullName: accountName,
          roles: [{ roleCode: 'R5', roleName: 'Giảng viên' }],
          permissions: [],
        });
      if (endpoint === '/api/notifications/unread-count')
        return Response.json({ count: 3 });
      return new Response(null, { status: 204 });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <Routes>
            <Route element={<AppLayout />}>
              <Route path={ROUTES.home} element={<h1>Trang làm việc</h1>} />
            </Route>
            <Route path={ROUTES.login} element={<h1>Đăng nhập</h1>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveTextContent('Trang làm việc');
    expect(screen.getByText('Quản lý').closest('a')).toHaveAttribute(
      'href',
      ROUTES.home,
    );
    expect(screen.getByText('Chương trình đào tạo')).toBeInTheDocument();
    expect(
      await screen.findByRole('link', { name: accountName }),
    ).toHaveAttribute('href', ROUTES.account);
    expect(await screen.findByText('3')).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Thu gọn thanh điều hướng' }),
    );

    const expand = screen.getByRole('button', { name: 'Mở thanh điều hướng' });
    expect(expand).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByLabelText('Giảng viên')).not.toHaveTextContent('R5');
    expect(expand).toHaveAttribute(
      'aria-controls',
      screen.getByRole('navigation').id,
    );
    expect(screen.queryByText('Quản lý')).not.toBeInTheDocument();
    expect(screen.queryByText('Chương trình đào tạo')).not.toBeInTheDocument();
    const logo = document.querySelector('img[src="/logo-dut.webp"]');
    expect(logo).toBeVisible();
    expect(logo).toHaveAttribute('width', '32');
    expect(logo).toHaveAttribute('height', '32');
    expect(logo?.closest('a')).toHaveAttribute('href', ROUTES.home);
    expect(screen.getByRole('link', { name: accountName })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Thông báo' }),
    ).toBeInTheDocument();
    fireEvent.click(expand);
    expect(screen.getByText('Quản lý')).toBeInTheDocument();
    expect(screen.getByText('Chương trình đào tạo')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }));
    expect(
      await screen.findByRole('heading', { name: 'Đăng nhập' }),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/logout',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('opens one navigation group at a time and follows the selected route', async () => {
    renderStaffLayout(ROUTES.users);
    const navigation = within(screen.getByRole('navigation'));
    const admin = await navigation.findByText('Quản trị');
    const programs = navigation.getByText('Chương trình đào tạo');
    const expanded = (label: HTMLElement) => label.closest('[aria-expanded]');

    expect(expanded(admin)).toHaveAttribute('aria-expanded', 'true');
    expect(expanded(programs)).toHaveAttribute('aria-expanded', 'false');
    await waitFor(() =>
      expect(navigation.getByText('Khối kiến thức & Quy định duyệt')).toBeVisible(),
    );

    fireEvent.click(programs);
    expect(expanded(programs)).toHaveAttribute('aria-expanded', 'true');
    expect(expanded(admin)).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(programs);
    expect(expanded(programs)).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(admin);
    fireEvent.click(
      await navigation.findByRole('link', {
        name: 'Khối kiến thức & Quy định duyệt',
      }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Khối kiến thức' }),
    ).toBeVisible();
    fireEvent.click(navigation.getByRole('link', { name: 'Trang chính' }));
    await waitFor(() =>
      expect(expanded(programs)).toHaveAttribute('aria-expanded', 'true'),
    );
    expect(expanded(admin)).toHaveAttribute('aria-expanded', 'false');
  });

  it('drops the previous role’s data and filters without refetching the old screen', async () => {
    const client = new QueryClient();
    const loadStaff = vi.fn(async () => ['staff']);
    function StaffList() {
      const { data } = useQuery({ queryKey: ['users'], queryFn: loadStaff });
      return <h1>{data?.[0]}</h1>;
    }
    client.setQueryData(['courses'], ['R1 only']);
    rememberLocation(ROUTES.courses, '?page=50');
    renderStaffLayout(ROUTES.users, client, <StaffList />);
    await screen.findByRole('heading', { name: 'staff' });
    fireEvent.click(
      await screen.findByRole('button', { name: 'Chuyển đổi vai trò' }),
    );
    fireEvent.click(
      await screen.findByRole('menuitem', { name: /Giảng viên/ }),
    );
    await screen.findByRole('heading', { name: 'Trang làm việc' });
    expect(loadStaff).toHaveBeenCalledTimes(1);
    expect(client.getQueryData(['users'])).toBeUndefined();
    expect(client.getQueryData(['courses'])).toBeUndefined();
    expect(resolveBackTarget(ROUTES.courses)).toBe(ROUTES.courses);
    expect(
      screen.getByRole('button', { name: 'Chuyển đổi vai trò' }),
    ).toHaveTextContent('Giảng viên');
    expect(screen.queryByText('Quản trị')).not.toBeInTheDocument();
  });

  it('uses the full role name and hides the tooltip while the role menu is open', async () => {
    renderStaffLayout();
    const trigger = await screen.findByRole('button', {
      name: 'Chuyển đổi vai trò',
    });
    expect(trigger).toHaveTextContent('Phòng Đào tạo và Bảo đảm chất lượng');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    fireEvent.mouseEnter(trigger);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Phòng Đào tạo và Bảo đảm chất lượng',
    );
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() =>
      expect(screen.getByText('Chuyển vai trò làm việc')).toBeVisible(),
    );
    await waitFor(() =>
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole('menuitem', { name: /Phòng Đào tạo/ }));
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen
        .getByRole('button', { name: 'Đăng xuất' })
        .querySelector('[aria-label="logout"]'),
    ).toBeInTheDocument();
  });
});

function renderStaffLayout(
  initialPath: string = ROUTES.home,
  client = new QueryClient(),
  staffList = <h1>Danh sách tài khoản</h1>,
) {
  const roleName = 'Phòng Đào tạo và Bảo đảm chất lượng';
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === '/api/auth/active-role')
        return Response.json({
          fullName: 'Cán bộ đào tạo',
          activeRoleCode: 'R5',
          availableRoles: [
            { roleCode: 'R1', roleName },
            { roleCode: 'R5', roleName: 'Giảng viên' },
          ],
          roles: [{ roleCode: 'R5', roleName: 'Giảng viên' }],
          permissions: ['course.view'],
        });
      if (String(input) === '/api/auth/me')
        return Response.json({
          fullName: 'Cán bộ đào tạo',
          activeRoleCode: 'R1',
          availableRoles: [
            { roleCode: 'R1', roleName },
            { roleCode: 'R5', roleName: 'Giảng viên' },
          ],
          roles: [{ roleCode: 'R1', roleName }],
          permissions: ['user.manage', 'program.view', 'orgUnit.manage'],
        });
      if (String(input) === '/api/notifications/unread-count')
        return Response.json({ count: 0 });
      return new Response(null, { status: 204 });
    }),
  );
  return render(
    <QueryClientProvider client={client}>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <App>
          <MemoryRouter initialEntries={[initialPath]}>
            <Routes>
              <Route element={<AppLayout />}>
                <Route path={ROUTES.home} element={<h1>Trang làm việc</h1>} />
                <Route path={ROUTES.users} element={staffList} />
                <Route
                  path={ROUTES.knowledgeBlocks}
                  element={<h1>Khối kiến thức</h1>}
                />
              </Route>
            </Routes>
          </MemoryRouter>
        </App>
      </ConfigProvider>
    </QueryClientProvider>,
  );
}

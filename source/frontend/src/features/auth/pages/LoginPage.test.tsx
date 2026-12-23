import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from 'antd';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { ROUTES } from '../../../routes';
import { meQueryKey } from '../../../shared/auth/me';
import {
  rememberLocation,
  resolveBackTarget,
} from '../../../shared/layout/navigationMemory';
import { AccountPage } from './AccountPage';
import { LoginPage } from './LoginPage';

function renderLogin(
  fetchMock: ReturnType<typeof vi.fn>,
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  from?: string,
) {
  vi.stubGlobal('fetch', fetchMock);
  const router = createMemoryRouter(
    [
      { path: ROUTES.login, element: <LoginPage /> },
      { path: ROUTES.account, element: <AccountPage /> },
      { path: ROUTES.studentProgress, element: <div>progress marker</div> },
      { path: ROUTES.home, element: <div>home marker</div> },
    ],
    {
      initialEntries: [
        from ? { pathname: ROUTES.login, state: { from } } : ROUTES.login,
      ],
    },
  );
  return render(
    <QueryClientProvider client={client}>
      <App>
        <RouterProvider router={router} />
      </App>
    </QueryClientProvider>,
  );
}

describe('LoginPage', () => {
  it('changes a temporary password and refreshes the session before returning to the requested page', async () => {
    const client = new QueryClient();
    const student = {
      id: 'student',
      username: 'student',
      userCode: 'SV01',
      fullName: 'Sinh viên',
      email: null,
      mustChangePassword: true,
    };
    const updated = { ...student, mustChangePassword: false };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('{}', { status: 401 }))
      .mockResolvedValueOnce(Response.json(student))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json(updated));
    renderLogin(fetchMock, client, ROUTES.studentProgress);
    fireEvent.change(await screen.findByLabelText('Tên đăng nhập'), {
      target: { value: student.username },
    });
    fireEvent.change(screen.getByLabelText('Mật khẩu'), {
      target: { value: 'Temporary1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    fireEvent.change(await screen.findByLabelText('Mật khẩu hiện tại'), {
      target: { value: 'Temporary1' },
    });
    for (const label of ['Mật khẩu mới', 'Nhập lại mật khẩu mới']) {
      fireEvent.change(screen.getByLabelText(label), {
        target: { value: 'Newpass123' },
      });
    }
    fireEvent.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));
    expect(await screen.findByText('progress marker')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/auth/change-password',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          currentPassword: 'Temporary1',
          newPassword: 'Newpass123',
        }),
      }),
    );
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/auth/me',
      expect.objectContaining({ method: 'GET' }),
    );
    expect(client.getQueryData(meQueryKey)).toEqual(updated);
  });

  it('sends an already authenticated pending session to the account form', async () => {
    renderLogin(
      vi
        .fn()
        .mockResolvedValueOnce(Response.json({ mustChangePassword: true })),
    );
    expect(
      await screen.findByLabelText('Mật khẩu hiện tại'),
    ).toBeInTheDocument();
    expect(screen.queryByText('home marker')).not.toBeInTheDocument();
  });
  it('drops cached data from an expired session before opening the new account', async () => {
    const client = new QueryClient();
    const previous = ['subject-groups', 'detail', 'private-group'];
    client.setQueryData(previous, { groupName: 'Nhóm riêng' });
    rememberLocation(ROUTES.users, '?q=old-session');
    const next = { id: 'new-user', activeRoleCode: 'R5' };
    renderLogin(
      vi
        .fn()
        .mockResolvedValueOnce(new Response('{}', { status: 401 }))
        .mockResolvedValueOnce(Response.json(next)),
      client,
    );
    fireEvent.change(await screen.findByLabelText('Tên đăng nhập'), {
      target: { value: 'lecturer' },
    });
    fireEvent.change(screen.getByLabelText('Mật khẩu'), {
      target: { value: 'password' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    await screen.findByText('home marker');
    expect(client.getQueryData(previous)).toBeUndefined();
    expect(resolveBackTarget(ROUTES.users)).toBe(ROUTES.users);
    expect(client.getQueryData(['auth', 'me'])).toEqual(next);
  });
  it('logs in and navigates home', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('{}', { status: 401 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: '1',
            username: 'a',
            userCode: '1',
            fullName: 'A',
            email: null,
            mustChangePassword: false,
          }),
        ),
      );
    renderLogin(fetchMock);
    fireEvent.change(await screen.findByLabelText('Tên đăng nhập'), {
      target: { value: 'admin' },
    });
    fireEvent.change(screen.getByLabelText('Mật khẩu'), {
      target: { value: 'password' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(await screen.findByText('home marker')).toBeInTheDocument();
  });
  it.each([
    ['INVALID_CREDENTIALS', 'Tên đăng nhập hoặc mật khẩu không đúng.'],
    [
      'ACCOUNT_DISABLED',
      'Tài khoản đã bị vô hiệu hóa. Vui lòng liên hệ Phòng Đào tạo và Bảo đảm chất lượng.',
    ],
  ])('shows server login error %s', async (code, message) => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('{}', { status: 401 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code, message }), {
          status: code === 'ACCOUNT_DISABLED' ? 403 : 401,
        }),
      );
    renderLogin(fetchMock);
    fireEvent.change(await screen.findByLabelText('Tên đăng nhập'), {
      target: { value: 'admin' },
    });
    fireEvent.change(screen.getByLabelText('Mật khẩu'), {
      target: { value: 'wrong' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(await screen.findByText(message)).toBeInTheDocument();
  });
  it('never renders a one-click demo login button even when VITE_DEMO_LOGIN is set', async () => {
    vi.stubEnv('VITE_DEMO_LOGIN', 'demo:demo');
    renderLogin(vi.fn().mockResolvedValue(new Response('{}', { status: 401 })));
    await screen.findByLabelText('Tên đăng nhập');
    expect(
      screen.queryByRole('button', { name: 'Dùng tài khoản demo' }),
    ).not.toBeInTheDocument();
    vi.unstubAllEnvs();
  });
  it('validates an empty username', async () => {
    renderLogin(vi.fn());
    fireEvent.click(await screen.findByRole('button', { name: 'Đăng nhập' }));
    expect(await screen.findByText('Nhập tên đăng nhập')).toBeInTheDocument();
  });
  it('switches showcase scenes via pill tabs without React key warnings', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    renderLogin(vi.fn().mockResolvedValue(new Response('{}', { status: 401 })));
    await screen.findByLabelText('Tên đăng nhập');
    const approvalTab = screen.getByRole('tab', {
      name: /Luồng đề xuất & phê duyệt 4 cấp/,
    });
    fireEvent.click(approvalTab);
    expect(approvalTab).toHaveAttribute('aria-selected', 'true');
    expect(
      screen.getByText('Luồng đề xuất & phê duyệt 4 cấp minh bạch'),
    ).toBeInTheDocument();
    const keyWarnings = errorSpy.mock.calls.filter((args) =>
      String(args[0]).includes('same key'),
    );
    expect(keyWarnings).toHaveLength(0);
    errorSpy.mockRestore();
  });
});

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { App, ConfigProvider } from 'antd';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { UserDetailPage } from './UserDetailPage';

const account = {
  id: 'u1',
  username: 'gv01',
  userCode: 'GV01',
  fullName: 'Nguyễn An',
  email: null,
  orgUnit: null,
  status: 'ACTIVE',
  activeRoleCodes: [],
  mustChangePassword: false,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};
function renderPage(
  fetchMock: ReturnType<typeof vi.fn>,
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
) {
  vi.stubGlobal('fetch', fetchMock);
  const router = createMemoryRouter(
    [{ path: '/users/:userId', element: <UserDetailPage /> }],
    { initialEntries: ['/users/u1'] },
  );
  return render(
    <QueryClientProvider client={client}>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <App>
          <RouterProvider router={router} />
        </App>
      </ConfigProvider>
    </QueryClientProvider>,
  );
}
function responseFor(url: string, method?: string) {
  if (url.includes('/auth/me'))
    return { id: 'admin', permissions: ['user.manage', 'orgUnit.manage'] };
  if (url.endsWith('/role-assignments')) return [];
  if (url.includes('/subject-group-memberships')) return [];
  if (url.endsWith('/roles')) return [];
  if (url.endsWith('/reset-password')) return { temporaryPassword: 'Temp1234' };
  if (url.endsWith('/disable') || method === 'POST')
    return { ...account, status: 'DISABLED' };
  return account;
}

describe('UserDetailPage', () => {
  it('refreshes both the account list and faculty personnel after revocation', async () => {
    const client = new QueryClient();
    const personnel = ['org-units', 'personnel', 'faculty'];
    const users = ['users', 'list', { roleCode: 'R2' }];
    client.setQueryData(personnel, { leaders: ['u1'] });
    client.setQueryData(users, { items: [account] });
    let revoked = false;
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const assignment = {
          id: 'leader',
          role: { roleCode: 'R2', roleName: 'Ban lãnh đạo khoa' },
          scopeType: 'UNIT',
          validFrom: '2026-01-01',
          validTo: null,
        };
        if (url.endsWith('/leader/revoke') && init?.method === 'POST') {
          revoked = true;
          return Response.json({ ...assignment, state: 'REVOKED' });
        }
        if (url.endsWith('/role-assignments'))
          return Response.json([
            { ...assignment, state: revoked ? 'REVOKED' : 'ACTIVE' },
          ]);
        return Response.json(responseFor(url));
      },
    );
    renderPage(fetchMock, client);
    const trigger = await screen.findByRole('button', { name: 'Thu hồi' });
    fireEvent.click(trigger);
    await screen.findByText('Thu hồi vai trò Ban lãnh đạo khoa?');
    const confirm = screen
      .getAllByRole('button', { name: 'Thu hồi' })
      .find((button) => button !== trigger);
    fireEvent.click(confirm!);
    await waitFor(() =>
      expect(client.getQueryState(personnel)?.isInvalidated).toBe(true),
    );
    expect(client.getQueryState(users)?.isInvalidated).toBe(true);
    expect(await screen.findByText('Đã thu hồi vai trò')).toBeInTheDocument();
  });

  it('does not offer self-revocation for an active manual assignment', async () => {
    renderPage(
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('/auth/me'))
          return Response.json({ id: 'u1', permissions: ['user.manage'] });
        if (url.endsWith('/role-assignments'))
          return Response.json([
            {
              id: 'own',
              role: {
                roleCode: 'R1',
                roleName: 'Phòng Đào tạo và Bảo đảm chất lượng',
              },
              state: 'ACTIVE',
              scopeType: 'SYSTEM',
              validFrom: '2026-01-01',
              validTo: null,
            },
          ]);
        return Response.json(responseFor(url));
      }),
    );
    await screen.findByText(/Phòng Đào tạo/);
    expect(screen.queryByRole('button', { name: 'Thu hồi' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Gán vai trò' })).toBeNull();
  });

  it('links revoked R2 appointments to organization management', async () => {
    renderPage(
      vi.fn((input: RequestInfo | URL) =>
        Promise.resolve(
          new Response(
            JSON.stringify(
              String(input).endsWith('/role-assignments')
                ? [
                    {
                      id: 'r2-revoked',
                      role: { roleCode: 'R2', roleName: 'Ban lãnh đạo khoa' },
                      scopeType: 'UNIT',
                      scopeUnit: { unitName: 'Khoa CNTT' },
                      state: 'REVOKED',
                      validFrom: '2026-01-01',
                      validTo: null,
                    },
                  ]
                : responseFor(String(input)),
            ),
          ),
        ),
      ),
    );
    expect(
      await screen.findByRole('link', {
        name: 'Quản lý bổ nhiệm LĐ Khoa tại Đơn vị →',
      }),
    ).toHaveAttribute('href', '/org-units');
  });

  it('asks for confirmation before disabling and then calls the endpoint', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
      Promise.resolve(
        new Response(JSON.stringify(responseFor(String(input), init?.method))),
      ),
    );
    renderPage(fetchMock);
    expect(await screen.findByText('Nguyễn An')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Vô hiệu hóa' }));
    expect(
      await screen.findByText(/Người này sẽ bị đăng xuất/),
    ).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).endsWith('/disable')),
    ).toBe(false);
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Vô hiệu hóa',
      }),
    );
    await vi.waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([url]) => String(url).endsWith('/disable')),
      ).toBe(true),
    );
  });

  it('shows the reset temporary password and hides disable for the current user', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/auth/me'))
        return Promise.resolve(
          new Response(
            JSON.stringify({ id: 'u1', permissions: ['user.manage'] }),
          ),
        );
      return Promise.resolve(
        new Response(JSON.stringify(responseFor(url, init?.method))),
      );
    });
    renderPage(fetchMock);
    expect(await screen.findByText('Nguyễn An')).toBeInTheDocument();
    // The account and the session load independently; the button is hidden only once both are in.
    await vi.waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Vô hiệu hóa' }),
      ).not.toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Đặt lại mật khẩu' }));
    expect(
      fetchMock.mock.calls.some(([url]) =>
        String(url).endsWith('/reset-password'),
      ),
    ).toBe(false);
    fireEvent.click(await screen.findByRole('button', { name: 'Đặt lại' }));
    expect(await screen.findByText('Temp1234')).toBeInTheDocument();
    const dialog = screen.getByRole('dialog');
    fireEvent.keyDown(dialog, { key: 'Escape', keyCode: 27 });
    await waitFor(() =>
      expect(
        within(dialog).getByRole('button', { name: 'Tôi đã lưu mật khẩu' }),
      ).toBeVisible(),
    );
  });
});

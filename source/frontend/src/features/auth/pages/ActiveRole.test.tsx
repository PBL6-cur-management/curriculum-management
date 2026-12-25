import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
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
import { ROUTES } from '../../../routes';
import { meQueryKey } from '../../../shared/auth/me';
import { AppLayout } from '../../../shared/layout/AppLayout';

const admin = {
  roleCode: 'R1',
  roleName: 'Phòng Đào tạo và Bảo đảm chất lượng',
};
const lecturer = { roleCode: 'R5', roleName: 'Giảng viên' };
const account = {
  id: 'u1',
  fullName: 'Nguyễn An',
  availableRoles: [admin, lecturer],
  roles: [admin],
  activeRoleCode: 'R1',
  permissions: ['user.manage', 'permission.view', 'changeRequest.view'],
  canApprove: true,
};

afterEach(() => vi.unstubAllGlobals());

describe('Active role', () => {
  it.each([true, false])(
    'changes menus only on a successful switch (success=%s)',
    async (success) => {
      const client = new QueryClient();
      client.setQueryData(meQueryKey, account);
      const previousRows = ['users', 'list', { page: 1 }];
      client.setQueryData(previousRows, [{ id: 'admin-only' }]);
      const fetchMock = vi.fn(async (url: RequestInfo | URL) => {
        if (String(url) === '/api/auth/active-role') {
          if (!success)
            return Response.json(
              { message: 'Vai trò đã bị thu hồi.' },
              { status: 403 },
            );
          return Response.json({
            ...account,
            roles: [lecturer],
            activeRoleCode: 'R5',
            permissions: ['course.view', 'changeRequest.view'],
            canApprove: false,
          });
        }
        if (String(url) === '/api/auth/me') return Response.json(account);
        return Response.json({ count: 0 });
      });
      vi.stubGlobal('fetch', fetchMock);
      render(
        <QueryClientProvider client={client}>
          <ConfigProvider theme={{ token: { motion: false } }}>
            <App>
              <MemoryRouter initialEntries={[ROUTES.users]}>
                <Routes>
                  <Route element={<AppLayout />}>
                    <Route
                      path={ROUTES.home}
                      element={<div>Trang làm việc</div>}
                    />
                    <Route
                      path={ROUTES.users}
                      element={<div>Danh sách tài khoản</div>}
                    />
                  </Route>
                </Routes>
              </MemoryRouter>
            </App>
          </ConfigProvider>
        </QueryClientProvider>,
      );
      const nav = within(screen.getByRole('navigation'));
      expect(await nav.findByText('Ma trận quyền')).toBeVisible();
      const switcher = screen.getByRole('button', {
        name: 'Chuyển đổi vai trò',
      });
      fireEvent.click(switcher);
      fireEvent.click(
        await screen.findByRole('menuitem', { name: /Giảng viên/ }),
      );
      await waitFor(() =>
        expect(fetchMock).toHaveBeenCalledWith(
          '/api/auth/active-role',
          expect.objectContaining({
            method: 'POST',
            body: JSON.stringify({ roleCode: 'R5' }),
          }),
        ),
      );
      if (!success) {
        expect(await screen.findByText('Vai trò đã bị thu hồi.')).toBeVisible();
        expect(nav.getByText('Ma trận quyền')).toBeVisible();
        expect(client.getQueryData(meQueryKey)).toEqual(account);
        expect(client.getQueryData(previousRows)).toEqual([
          { id: 'admin-only' },
        ]);
        return;
      }
      expect(await screen.findByText('Trang làm việc')).toBeVisible();
      expect(switcher).toHaveTextContent('Giảng viên');
      expect(client.getQueryData(previousRows)).toBeUndefined();
      await waitFor(() => expect(nav.queryByText('Quản trị')).toBeNull());
      expect(await nav.findByText('Học phần')).toBeVisible();
      fireEvent.click(nav.getByText('Đề xuất và phê duyệt'));
      expect(await nav.findByText('Đề xuất thay đổi')).toBeVisible();
      expect(nav.queryByText('Chờ tôi duyệt')).toBeNull();
    },
  );
});

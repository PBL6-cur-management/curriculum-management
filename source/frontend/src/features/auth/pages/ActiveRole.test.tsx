import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { App, ConfigProvider } from 'antd';
import {
  createMemoryRouter,
  MemoryRouter,
  Route,
  RouterProvider,
  Routes,
} from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ROUTES } from '../../../routes';
import { meQueryKey } from '../../../shared/auth/me';
import { useSelectActiveRole } from '../../../shared/auth/useSelectActiveRole';
import { AppLayout } from '../../../shared/layout/AppLayout';
import { registerUnsavedGuard } from '../../../shared/layout/unsavedChangesGuard';
import {
  CHANGE_REQUEST_QUERY_KEYS,
  useRequestMutation,
} from '../../change-requests/hooks/useChangeRequests';
import type { ChangeRequestDetail } from '../../change-requests/api/changeRequests';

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

  it('ignores late-resolving R1 mutation setQueryData after switching active role to R5 (P0-3)', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    client.setQueryData(meQueryKey, account);
    let resolveR1Mutation!: (value: ChangeRequestDetail) => void;
    const r1MutationPromise = new Promise<ChangeRequestDetail>((resolve) => {
      resolveR1Mutation = resolve;
    });
    const fetchMock = vi.fn(async (url: RequestInfo | URL) => {
      if (String(url) === '/api/auth/active-role') {
        return Response.json({
          ...account,
          roles: [lecturer],
          activeRoleCode: 'R5',
          permissions: ['course.view', 'changeRequest.view'],
          canApprove: false,
        });
      }
      return Response.json({});
    });
    vi.stubGlobal('fetch', fetchMock);

    function Harness() {
      const requestMutation = useRequestMutation(() => r1MutationPromise);
      const selectRole = useSelectActiveRole();
      return (
        <>
          <button
            type="button"
            onClick={() => requestMutation.mutate(undefined)}
          >
            Start R1 Mutation
          </button>
          <button type="button" onClick={() => selectRole.mutate('R5')}>
            Switch to R5
          </button>
        </>
      );
    }

    render(
      <QueryClientProvider client={client}>
        <Harness />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Start R1 Mutation' }));
    fireEvent.click(screen.getByRole('button', { name: 'Switch to R5' }));
    await waitFor(() =>
      expect(
        (client.getQueryData(meQueryKey) as typeof account)?.activeRoleCode,
      ).toBe('R5'),
    );

    // Now the stale R1 mutation resolves after role has switched to R5.
    await act(async () => {
      resolveR1Mutation({ id: 'req-r1-secret' } as ChangeRequestDetail);
      await r1MutationPromise;
    });

    // R5 cache must NOT receive R1's detail payload.
    expect(
      client.getQueryData(CHANGE_REQUEST_QUERY_KEYS.detail('req-r1-secret')),
    ).toBeUndefined();
  });

  it('prompts before switching role when an editor has unsaved changes and keeps role on cancel (P1-3)', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    client.setQueryData(meQueryKey, account);
    const fetchMock = vi.fn(async (url: RequestInfo | URL) => {
      if (String(url) === '/api/auth/active-role') {
        return Response.json({
          ...account,
          roles: [lecturer],
          activeRoleCode: 'R5',
          permissions: ['course.view'],
          canApprove: false,
        });
      }
      if (String(url) === '/api/auth/me') return Response.json(account);
      return Response.json({ count: 0 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const onDiscard = vi.fn();
    const unregister = registerUnsavedGuard({
      isDirty: () => true,
      prompt: {
        title: 'Có thay đổi chưa lưu',
        content: 'Rời trang sẽ bỏ các thay đổi chưa lưu.',
        okText: 'Bỏ thay đổi',
        cancelText: 'Ở lại',
      },
      onDiscard,
    });

    try {
      const router = createMemoryRouter(
        [
          {
            element: <AppLayout />,
            children: [
              { path: ROUTES.home, element: <div>Trang chủ mới</div> },
              {
                path: '/courses/c1/syllabus/edit',
                element: <div>Đang soạn đề cương</div>,
              },
            ],
          },
        ],
        { initialEntries: ['/courses/c1/syllabus/edit'] },
      );

      render(
        <QueryClientProvider client={client}>
          <ConfigProvider theme={{ token: { motion: false } }}>
            <App>
              <RouterProvider router={router} />
            </App>
          </ConfigProvider>
        </QueryClientProvider>,
      );

      expect(await screen.findByText('Đang soạn đề cương')).toBeVisible();
      const switcher = screen.getByRole('button', {
        name: 'Chuyển đổi vai trò',
      });
      fireEvent.click(switcher);
      fireEvent.click(
        await screen.findByRole('menuitem', { name: /Giảng viên/ }),
      );

      // Must prompt BEFORE calling /api/auth/active-role
      const dialog = await screen.findByRole('dialog', {
        name: 'Có thay đổi chưa lưu',
      });
      expect(fetchMock).not.toHaveBeenCalledWith(
        '/api/auth/active-role',
        expect.anything(),
      );

      // Choosing "Ở lại" keeps role R1 and editor content intact
      fireEvent.click(within(dialog).getByRole('button', { name: 'Ở lại' }));
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );
      expect(fetchMock).not.toHaveBeenCalledWith(
        '/api/auth/active-role',
        expect.anything(),
      );
      expect(screen.getByText('Đang soạn đề cương')).toBeVisible();
      expect(onDiscard).not.toHaveBeenCalled();

      // Now switch again and confirm discard
      fireEvent.click(switcher);
      fireEvent.click(
        await screen.findByRole('menuitem', { name: /Giảng viên/ }),
      );
      const confirmDialog = await screen.findByRole('dialog', {
        name: 'Có thay đổi chưa lưu',
      });
      fireEvent.click(
        within(confirmDialog).getByRole('button', { name: 'Bỏ thay đổi' }),
      );
      expect(await screen.findByText('Trang chủ mới')).toBeVisible();
      expect(onDiscard).toHaveBeenCalledOnce();
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/auth/active-role',
        expect.objectContaining({ method: 'POST' }),
      );
    } finally {
      unregister();
    }
  });
});

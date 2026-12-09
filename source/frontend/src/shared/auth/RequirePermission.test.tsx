import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RequirePermission } from './RequirePermission';
import { PERMISSIONS } from './permissions';
import { ROUTES } from '../../routes';

const useMe = vi.hoisted(() => vi.fn());
vi.mock('./useMe', () => ({ useMe }));

describe('RequirePermission', () => {
  beforeEach(() => useMe.mockReset());

  it('renders children when permission is held', () => {
    useMe.mockReturnValue({ data: { permissions: [PERMISSIONS.userManage] } });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <RequirePermission code={PERMISSIONS.userManage}>
            Nội dung
          </RequirePermission>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByText('Nội dung')).toBeInTheDocument();
  });

  it('shows forbidden when permission is missing', () => {
    useMe.mockReturnValue({ data: { permissions: [] } });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <RequirePermission code={PERMISSIONS.userManage}>
            Nội dung
          </RequirePermission>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(
      screen.getByText('Bạn không có quyền truy cập trang này'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Bạn đang dùng vai trò/)).not.toBeInTheDocument();
    expect(screen.queryByText('Nội dung')).not.toBeInTheDocument();
  });

  it('returns home from the forbidden page', async () => {
    useMe.mockReturnValue({ data: { permissions: [] } });
    render(
      <MemoryRouter initialEntries={['/restricted']}>
        <Routes>
          <Route path={ROUTES.home} element={<h1>Trang chính</h1>} />
          <Route
            path="/restricted"
            element={
              <RequirePermission code={PERMISSIONS.userManage}>
                Nội dung
              </RequirePermission>
            }
          />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Về trang chính' }));
    expect(
      await screen.findByRole('heading', { name: 'Trang chính' }),
    ).toBeVisible();
  });

  it('names the active role and explains where to switch for multi-role users', () => {
    useMe.mockReturnValue({
      data: {
        permissions: [],
        activeRoleCode: 'R5',
        availableRoles: [
          { roleCode: 'R1', roleName: 'Phòng Đào tạo và Bảo đảm chất lượng' },
          { roleCode: 'R5', roleName: 'Giảng viên' },
        ],
      },
    });
    render(
      <MemoryRouter>
        <RequirePermission code={PERMISSIONS.userManage}>
          Nội dung
        </RequirePermission>
      </MemoryRouter>,
    );
    expect(
      screen.getByText(
        'Bạn đang dùng vai trò Giảng viên. Bạn có thể đổi vai trò ở cuối thanh điều hướng bên trái.',
      ),
    ).toBeVisible();
  });
});

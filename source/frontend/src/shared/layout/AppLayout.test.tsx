import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ROUTES } from '../../routes';
import { AppLayout } from './AppLayout';

afterEach(() => vi.unstubAllGlobals());

describe('AppLayout', () => {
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
    expect(screen.getByLabelText('Giảng viên')).toHaveTextContent('R5');
    expect(expand).toHaveAttribute(
      'aria-controls',
      screen.getByRole('navigation').id,
    );
    expect(screen.queryByText('Quản lý')).not.toBeInTheDocument();
    expect(screen.queryByText('Chương trình đào tạo')).not.toBeInTheDocument();
    expect(
      document.querySelector('img[src="/logo-dut.webp"]'),
    ).not.toBeInTheDocument();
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
});

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { it, expect, vi, afterEach } from 'vitest';
import { HomePage } from './HomePage';
import { meQueryKey } from '../../../shared/auth/me';
import { NOTIFICATION_QUERY_KEYS } from '../../../shared/notifications/useNotifications';

afterEach(() => vi.unstubAllGlobals());

function renderHome(permissions: string[], canApprove = false) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30000 } },
  });
  client.setQueryData(meQueryKey, { permissions, roles: [], canApprove });
  client.setQueryData(NOTIFICATION_QUERY_KEYS.unreadCount, { count: 7 });
  const api = vi.fn(async (input: string) => {
    const url = new URL(input, 'http://localhost');
    if (url.pathname === '/api/approval-queue')
      return Response.json(
        Array.from({ length: 6 }, (_, i) => ({
          requestId: 'r' + i,
          requestCode: 'DX' + i,
          title: 'Nội dung ' + i,
          daysWaiting: i,
        })),
      );
    if (url.pathname === '/api/programs')
      return Response.json({
        total: 1,
        items: [
          {
            id: 'p1',
            releasedVersions: [
              { id: 'old', status: 'ACTIVE' },
              { id: 'new', status: 'PENDING' },
            ],
          },
        ],
      });
    if (url.pathname === '/api/change-requests')
      return Response.json({ total: 9, items: [] });
    return Response.json({}, { status: 404 });
  });
  vi.stubGlobal('fetch', api);
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return api;
}

it('uses existing filters and links the first five pending requests and first pending version', async () => {
  const api = renderHome(
    [
      'program.view',
      'changeRequest.view',
      'semester.manage',
      'version.assignCohort',
    ],
    true,
  );
  expect(
    await screen.findByRole('link', { name: 'Đề xuất chờ tôi duyệt 6' }),
  ).toHaveAttribute('href', '/approval-queue');
  expect(screen.getAllByRole('link', { name: /DX\d/ })).toHaveLength(5);
  expect(screen.getByRole('link', { name: /DX0/ })).toHaveAttribute(
    'href',
    '/change-requests/r0',
  );
  expect(
    await screen.findByRole('link', { name: 'Đề xuất nháp của tôi 9' }),
  ).toHaveAttribute('href', '/change-requests?mine=true&status=DRAFT');
  expect(
    await screen.findByRole('link', {
      name: 'Phiên bản chờ hiệu lực kỳ tới 1',
    }),
  ).toHaveAttribute('href', '/programs/p1/versions/new');
  expect(screen.getByText('Nhân bản')).toBeVisible();
  expect(
    screen.getByRole('link', { name: 'chỉnh lịch gán từng ngành' }),
  ).toHaveAttribute('href', '/cohort-versions');
  const calls = api.mock.calls.map(([url]) => url);
  expect(calls).toContain(
    '/api/change-requests?mine=true&status=DRAFT&page=1&pageSize=1',
  );
  expect(calls).toContain('/api/programs?status=ACTIVE&page=1&pageSize=100');
});

it('reuses unread count without loading restricted data or exposing disabled shortcuts', () => {
  const api = renderHome(['integrationClient.manage', 'backup.view'], true);
  expect(
    screen.getByRole('link', { name: 'Thông báo chưa đọc 7' }),
  ).toHaveAttribute('href', '/notifications');
  expect(api).not.toHaveBeenCalled();
  expect(
    screen.queryByText(/Dữ liệu & Tích hợp|Nhân bản|Đề xuất chờ tôi duyệt/),
  ).toBeNull();
});
it('loads only drafts for a non-approving lecturer', async () => {
  const api = renderHome(['changeRequest.view']);
  expect(
    await screen.findByRole('link', { name: 'Đề xuất nháp của tôi 9' }),
  ).toBeVisible();
  expect(api).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(/chờ tôi duyệt/i)).toBeNull();
});

import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NotificationBell } from './NotificationBell';
import { renderWithNotifications } from './notificationTestRender';

const NOTE = {
  id: 'n1',
  notificationType: 'REQUEST_AWAITING_YOU',
  content: 'Đề xuất DX-2026-0001 đang chờ bạn duyệt.',
  changeRequestId: 'r1',
  readStatus: 'UNREAD',
  createdAt: '2026-10-19T03:00:00.000Z',
  readAt: null,
};
const PAGE = { items: [NOTE], total: 1, page: 1, pageSize: 5 };

function renderBell() {
  const reads = {
    '/api/auth/me': { permissions: ['changeRequest.view'] },
    '/api/notifications/unread-count': { count: 3 },
    '/api/notifications?page=1&pageSize=5': PAGE,
  };
  const rendered = renderWithNotifications({
    element: <NotificationBell />,
    reads,
    writes: {
      '/api/notifications/n1/read': { ...NOTE, readStatus: 'READ' },
      '/api/notifications/read-all': { count: 0 },
    },
  });
  return { ...rendered, reads };
}

afterEach(() => vi.unstubAllGlobals());

describe('NotificationBell', () => {
  it('renders graduation conclusion changes as content-only notices without a fake request link', async () => {
    const note = {
      ...NOTE,
      notificationType: 'GRADUATION_CONCLUSION_CHANGED',
      content:
        'Kết luận tốt nghiệp SYN001 — chương trình tổng hợp đã thay đổi.',
      changeRequestId: null,
    };
    const { calls, router } = renderWithNotifications({
      element: <NotificationBell />,
      reads: {
        '/api/notifications/unread-count': { count: 1 },
        '/api/notifications?page=1&pageSize=5': { ...PAGE, items: [note] },
      },
      writes: { '/api/notifications/n1/read': { ...note, readStatus: 'READ' } },
    });
    await screen.findByText('1');
    fireEvent.click(screen.getByRole('button', { name: 'Thông báo' }));
    fireEvent.click(await screen.findByText(note.content));
    await waitFor(() =>
      expect(
        calls.some(
          (call) =>
            call.method === 'POST' && call.url === '/api/notifications/n1/read',
        ),
      ).toBe(true),
    );
    expect(router.state.location.pathname).toBe('/');
    expect(
      screen.queryByRole('link', { name: /SYN001/ }),
    ).not.toBeInTheDocument();
  });
  it('shows the unread count as a badge', async () => {
    renderBell();
    expect(await screen.findByText('3')).toBeInTheDocument();
  });

  it('marks all notifications read from the popover and leaves the full list link available', async () => {
    const { calls, reads } = renderBell();
    await screen.findByText('3');
    fireEvent.click(screen.getByRole('button', { name: 'Thông báo' }));
    const note = await screen.findByText(NOTE.content);
    expect(note.tagName).toBe('STRONG');
    expect(screen.getByRole('img', { name: 'Chưa đọc' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Xem tất cả' })).toHaveAttribute(
      'href',
      '/notifications',
    );
    const markAll = screen.getByRole('button', {
      name: 'Đánh dấu tất cả đã đọc',
    });
    expect(markAll).toBeEnabled();
    reads['/api/notifications/unread-count'] = { count: 0 };
    reads['/api/notifications?page=1&pageSize=5'] = {
      ...PAGE,
      items: [{ ...NOTE, readStatus: 'READ' }],
    };
    fireEvent.click(markAll);
    await waitFor(() => {
      expect(markAll).toBeDisabled();
      expect(
        screen
          .getByRole('button', { name: 'Thông báo' })
          .closest('.ant-badge')
          ?.querySelector('.ant-badge-count[data-show="true"]'),
      ).toBeNull();
      expect(
        screen.queryByRole('img', { name: 'Chưa đọc' }),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByText(NOTE.content)).toHaveClass(
      'ant-typography-secondary',
    );
    expect(calls).toContainEqual({
      method: 'POST',
      url: '/api/notifications/read-all',
    });
  });

  it('does not load the preview until the popover opens', async () => {
    const { calls } = renderBell();
    await screen.findByText('3');
    expect(
      calls.some((call) => call.url === '/api/notifications?page=1&pageSize=5'),
    ).toBe(false);
  });

  it('asks again for the count when the page changes', async () => {
    const { calls, router } = renderBell();
    await screen.findByText('3');
    const countCalls = () =>
      calls.filter((call) => call.url.endsWith('/unread-count')).length;
    expect(countCalls()).toBe(1);
    await router.navigate('/elsewhere');
    await waitFor(() => expect(countCalls()).toBe(2));
  });

  it('supports keyboard activation without navigating to a denied request', async () => {
    const { router } = renderWithNotifications({
      element: <NotificationBell />,
      reads: {
        '/api/auth/me': { permissions: [] },
        '/api/notifications/unread-count': { count: 1 },
        '/api/notifications?page=1&pageSize=5': PAGE,
      },
      writes: {
        '/api/notifications/n1/read': { ...NOTE, readStatus: 'READ' },
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Thông báo' }));
    const item = await screen.findByRole('button', { name: /DX-2026/ });
    expect(item.tabIndex).toBe(0);
    fireEvent.keyDown(item, { key: ' ' });
    expect(
      await screen.findByText(/không có quyền mở nội dung/),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });

  it('marks an unread item read and opens its request (US-068 AC4)', async () => {
    const { calls, router } = renderBell();
    await screen.findByText('3');
    fireEvent.click(screen.getByRole('button', { name: 'Thông báo' }));
    fireEvent.click(await screen.findByText(NOTE.content));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/change-requests/r1'),
    );
    expect(
      calls.some(
        (call) =>
          call.method === 'POST' && call.url === '/api/notifications/n1/read',
      ),
    ).toBe(true);
  });
});

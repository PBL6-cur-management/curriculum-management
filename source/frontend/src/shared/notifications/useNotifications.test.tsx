import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NOTIFICATION_POLL_MS } from './notificationConstants';
import {
  NOTIFICATION_QUERY_KEYS,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useUnreadCount,
} from './useNotifications';

function wrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { Wrapper, client };
}

describe('notification hooks', () => {
  let count: number;
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    count = 2;
    fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) =>
      Promise.resolve(
        new Response(
          JSON.stringify(init?.method === 'POST' ? { id: 'n1' } : { count }),
        ),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('polls the unread count every minute (F14-10)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { Wrapper } = wrapper();
    const { result } = renderHook(() => useUnreadCount(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.data?.count).toBe(2));
    count = 5;
    await act(() => vi.advanceTimersByTimeAsync(NOTIFICATION_POLL_MS + 100));
    await waitFor(() => expect(result.current.data?.count).toBe(5));
  });

  it('refreshes the count after a notification is marked read', async () => {
    const { Wrapper } = wrapper();
    const { result } = renderHook(
      () => ({ unread: useUnreadCount(), mark: useMarkNotificationRead() }),
      { wrapper: Wrapper },
    );
    await waitFor(() => expect(result.current.unread.data?.count).toBe(2));
    count = 1;
    await act(() => result.current.mark.mutateAsync('n1'));
    await waitFor(() => expect(result.current.unread.data?.count).toBe(1));
  });

  it.each([false, true])(
    'updates all cached lists before the write settles (mark all: %s)',
    async (all) => {
      let reply!: (response: Response) => void;
      const pending = new Promise<Response>((resolve) => {
        reply = resolve;
      });
      fetchMock.mockImplementationOnce(() =>
        Promise.resolve(new Response(JSON.stringify({ count: 2 }))),
      );
      fetchMock.mockImplementationOnce(() => pending);
      const { Wrapper, client } = wrapper();
      const { result } = renderHook(
        () => ({
          unread: useUnreadCount(),
          mark: useMarkNotificationRead(),
          markAll: useMarkAllNotificationsRead(),
        }),
        { wrapper: Wrapper },
      );
      await waitFor(() => expect(result.current.unread.data?.count).toBe(2));
      const keys = [
        NOTIFICATION_QUERY_KEYS.list({ page: 1, pageSize: 5 }),
        NOTIFICATION_QUERY_KEYS.list({ page: 1, pageSize: 20, unread: true }),
      ];
      const items = [
        { id: 'n1', readStatus: 'UNREAD' },
        { id: 'n2', readStatus: 'UNREAD' },
      ];
      for (const key of keys) client.setQueryData(key, { items });

      act(() => {
        if (all) result.current.markAll.mutate();
        else result.current.mark.mutate('n1');
      });
      await waitFor(() =>
        expect(result.current.unread.data?.count).toBe(all ? 0 : 1),
      );
      expect(
        all ? result.current.markAll.isPending : result.current.mark.isPending,
      ).toBe(true);
      for (const key of keys)
        expect(client.getQueryData(key)).toEqual({
          items: [
            { id: 'n1', readStatus: 'READ' },
            { id: 'n2', readStatus: all ? 'READ' : 'UNREAD' },
          ],
        });

      count = 3;
      reply(new Response(JSON.stringify(all ? { count: 0 } : { id: 'n1' })));
      await waitFor(() => expect(result.current.unread.data?.count).toBe(3));
      for (const key of keys)
        expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    },
  );
});

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  getRoleGeneration,
  isSameRoleGeneration,
} from '../auth/roleSession';
import {
  NOTIFICATION_POLL_MS,
  NOTIFICATION_QUERY_ROOT,
} from './notificationConstants';
import {
  getNotificationPreferences,
  getUnreadCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  updateNotificationPreferences,
} from './notificationsApi';
import type { NotificationPage, NotificationQuery, UnreadCount } from './types';

const NOTIFICATION_LIST_KEY = [...NOTIFICATION_QUERY_ROOT, 'list'] as const;
const MARK_READ_KEY = [...NOTIFICATION_QUERY_ROOT, 'mark-read'] as const;

export const NOTIFICATION_QUERY_KEYS = {
  all: NOTIFICATION_QUERY_ROOT,
  unreadCount: [...NOTIFICATION_QUERY_ROOT, 'unread-count'] as const,
  preferences: [...NOTIFICATION_QUERY_ROOT, 'preferences'] as const,
  list: (query: NotificationQuery) =>
    [...NOTIFICATION_LIST_KEY, query] as const,
};

// refetchIntervalInBackground stays off: a hidden tab stops polling, so a tab left for an hour ends on the login page.
export function useUnreadCount() {
  return useQuery({
    queryKey: NOTIFICATION_QUERY_KEYS.unreadCount,
    queryFn: getUnreadCount,
    refetchInterval: NOTIFICATION_POLL_MS,
  });
}

export function useNotifications(query: NotificationQuery, enabled = true) {
  return useQuery({
    queryKey: NOTIFICATION_QUERY_KEYS.list(query),
    queryFn: () => listNotifications(query),
    enabled,
    placeholderData: keepPreviousData,
  });
}

function useReadMutation<TVariables, TResult>(
  mutationFn: (variables: TVariables) => Promise<TResult>,
  notificationId?: (variables: TVariables) => string,
) {
  const queryClient = useQueryClient();
  const lists = { queryKey: NOTIFICATION_LIST_KEY };
  return useMutation({
    mutationFn,
    mutationKey: MARK_READ_KEY,
    scope: { id: 'notification-read' },
    onMutate: async (variables) => {
      const startedGeneration = getRoleGeneration();
      await queryClient.cancelQueries({ queryKey: NOTIFICATION_QUERY_ROOT });
      if (!isSameRoleGeneration(startedGeneration)) return startedGeneration;
      const id = notificationId?.(variables);
      const alreadyRead =
        id !== undefined &&
        queryClient
          .getQueriesData<NotificationPage>(lists)
          .some(([, page]) =>
            page?.items.some(
              (item) => item.id === id && item.readStatus === 'READ',
            ),
          );

      queryClient.setQueryData<UnreadCount>(
        NOTIFICATION_QUERY_KEYS.unreadCount,
        (previous) =>
          id === undefined
            ? { count: 0 }
            : previous && {
                count: Math.max(0, previous.count - (alreadyRead ? 0 : 1)),
              },
      );
      queryClient.setQueriesData<NotificationPage>(
        lists,
        (previous) =>
          previous && {
            ...previous,
            items: previous.items.map((item) =>
              item.readStatus === 'UNREAD' &&
              (id === undefined || item.id === id)
                ? { ...item, readStatus: 'READ' }
                : item,
            ),
          },
      );
      return startedGeneration;
    },
    onSettled: (_data, _error, _variables, startedGeneration) => {
      if (
        startedGeneration !== undefined &&
        !isSameRoleGeneration(startedGeneration)
      ) {
        return;
      }
      return queryClient.invalidateQueries({
        queryKey: NOTIFICATION_QUERY_ROOT,
        // Wait for the last queued write before refetching over optimistic changes.
        refetchType:
          queryClient.isMutating({ mutationKey: MARK_READ_KEY }) > 1
            ? 'none'
            : 'active',
      });
    },
  });
}

export const useMarkNotificationRead = () =>
  useReadMutation(markNotificationRead, (id) => id);
// F-25 US-115 AC3: the personal email switch; in-app notifications are never turned off.
export function useNotificationPreferences() {
  return useQuery({
    queryKey: NOTIFICATION_QUERY_KEYS.preferences,
    queryFn: getNotificationPreferences,
  });
}

export function useUpdateNotificationPreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateNotificationPreferences,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: NOTIFICATION_QUERY_ROOT }),
  });
}
export const useMarkAllNotificationsRead = () =>
  useReadMutation(markAllNotificationsRead);

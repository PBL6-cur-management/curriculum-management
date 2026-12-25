import { hasPermission, PERMISSIONS } from '../auth/permissions';
import { useQueryClient } from '@tanstack/react-query';
import { fetchMe, meQueryKey } from '../auth/me';
import { palette } from '../design-system/tokens';
import { App, Flex, List, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { generatePath, matchPath, useNavigate } from 'react-router';
import { ROUTES } from '../../routes';
import { useMarkNotificationRead } from './useNotifications';
import type { Notification, NotificationEmailStatus } from './types';

// Only the outcomes worth a glance; NOT_REQUESTED (email off or in-app only) shows nothing.
const EMAIL_TAGS: Partial<
  Record<NotificationEmailStatus, { label: string; color: string }>
> = {
  PENDING: { label: 'Đang gửi email', color: 'processing' },
  SENDING: { label: 'Đang gửi email', color: 'processing' },
  SENT: { label: 'Đã gửi email', color: 'success' },
  FAILED: { label: 'Gửi email lỗi', color: 'error' },
  SKIPPED: { label: 'Không gửi email', color: 'default' },
  UNKNOWN: { label: 'Chưa rõ email', color: 'warning' },
};

const DATE_TIME_FORMAT = 'DD/MM/YYYY HH:mm';

interface NotificationItemProps {
  notification: Notification;
  onOpen?: () => void;
  showEmail?: boolean;
}

// Opening marks it read before navigating, so the badge has dropped by the time the detail renders (US-068 AC4).
export function NotificationItem({
  notification,
  onOpen,
  showEmail = false,
}: NotificationItemProps) {
  const client = useQueryClient();
  const { message } = App.useApp();
  const destination =
    notification.link ??
    (notification.changeRequestId
      ? generatePath(ROUTES.changeRequestDetail, {
          requestId: notification.changeRequestId,
        })
      : null);

  const navigate = useNavigate();
  const markRead = useMarkNotificationRead();
  const unread = notification.readStatus === 'UNREAD';
  const email = EMAIL_TAGS[notification.emailStatus];

  async function open() {
    if (markRead.isPending) return;
    if (unread)
      await markRead
        .mutateAsync(notification.id)
        .catch(
          () =>
            void message.error('Không thể đánh dấu đã đọc. Vui lòng thử lại.'),
        );
    onOpen?.();
    if (!destination) return;
    const me = await client
      .ensureQueryData({ queryKey: meQueryKey, queryFn: fetchMe })
      .catch(() => null);
    const allowed =
      destination === ROUTES.approvalDelegations
        ? me?.canApprove || hasPermission(me, PERMISSIONS.delegationManage)
        : matchPath(ROUTES.changeRequestDetail, destination) &&
          hasPermission(me, PERMISSIONS.changeRequestView);
    if (allowed) void navigate(destination);
    else
      void message.warning('Vai trò hiện tại không có quyền mở nội dung này.');
  }

  return (
    <List.Item
      role="button"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          if (!event.repeat) void open();
        }
      }}
      onClick={() => void open()}
      style={{
        cursor: 'pointer',
        background: unread ? palette.infoSoft : undefined,
        paddingInline: 14,
      }}
    >
      <List.Item.Meta
        title={
          <Flex align="baseline" style={{ position: 'relative' }}>
            {unread && (
              <span
                role="img"
                aria-label="Chưa đọc"
                style={{
                  position: 'absolute',
                  insetInlineStart: 0,
                  top: '0.55em',
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  background: palette.brand,
                }}
              />
            )}
            <Typography.Text
              strong={unread}
              type={unread ? undefined : 'secondary'}
              style={{ marginInlineStart: 14 }}
            >
              {notification.content}
            </Typography.Text>
          </Flex>
        }
        description={
          <Flex
            gap="small"
            align="center"
            wrap
            style={{ paddingInlineStart: 14 }}
          >
            {dayjs(notification.createdAt).format(DATE_TIME_FORMAT)}
            {showEmail && email && <Tag color={email.color}>{email.label}</Tag>}
          </Flex>
        }
      />
    </List.Item>
  );
}

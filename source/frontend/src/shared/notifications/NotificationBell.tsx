import { BellOutlined } from '@ant-design/icons';
import { palette } from '../design-system/tokens';
import { App, Badge, Button, Flex, List, Popover } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { ROUTES } from '../../routes';
import { BELL_PREVIEW_SIZE } from './notificationConstants';
import { NotificationItem } from './NotificationItem';
import {
  useMarkAllNotificationsRead,
  useNotifications,
  useUnreadCount,
} from './useNotifications';

// Unread count in the header; the count polls, the preview loads only while the popover is open.
export function NotificationBell() {
  const { message } = App.useApp();
  const { pathname } = useLocation();
  const { data, refetch } = useUnreadCount();
  const markAll = useMarkAllNotificationsRead();
  const count = data?.count ?? 0;
  const [open, setOpen] = useState(false);
  const preview = useNotifications(
    { page: 1, pageSize: BELL_PREVIEW_SIZE },
    open,
  );

  // A page change is the moment a user looks up; the interval only covers a page left open.
  const previousPath = useRef(pathname);
  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    void refetch();
  }, [pathname, refetch]);

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger="click"
      placement="rightBottom"
      content={
        <List
          style={{
            width: 360,
            maxHeight: 'calc(100dvh - 64px)',
            overflowY: 'auto',
            maxWidth: 'calc(100vw - 48px)',
          }}
          loading={preview.isLoading}
          dataSource={preview.data?.items}
          locale={{ emptyText: 'Không có thông báo.' }}
          renderItem={(notification) => (
            <NotificationItem
              notification={notification}
              onOpen={() => setOpen(false)}
            />
          )}
          footer={
            <Flex justify="space-between" align="center" gap="small" wrap>
              <Link to={ROUTES.notifications} onClick={() => setOpen(false)}>
                Xem tất cả
              </Link>
              <Button
                size="small"
                type="text"
                disabled={count === 0}
                loading={markAll.isPending}
                onClick={() =>
                  markAll.mutate(undefined, {
                    onError: () =>
                      void message.error(
                        'Không thể đánh dấu tất cả đã đọc. Vui lòng thử lại.',
                      ),
                  })
                }
              >
                Đánh dấu tất cả đã đọc
              </Button>
            </Flex>
          }
        />
      }
    >
      <Badge count={count} size="small">
        <Button
          type="text"
          icon={<BellOutlined />}
          style={{ color: palette.slate700 }}
          aria-label="Thông báo"
        />
      </Badge>
    </Popover>
  );
}

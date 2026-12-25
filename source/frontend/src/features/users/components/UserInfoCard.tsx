import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import { useState } from 'react';
import { App, Button, Card, Descriptions, Popconfirm, Space, Tag } from 'antd';
import { useMe } from '../../../shared/auth/useMe';
import type { UserDetail } from '../api/users';
import {
  useDisableUser,
  useEnableUser,
  useResetUserPassword,
} from '../hooks/useUsers';
import {
  USER_STATUS_COLORS,
  USER_STATUS_LABELS,
} from '../constants/userLabels';
import { UserFormModal } from './UserFormModal';
import { TemporaryPasswordModal } from './TemporaryPasswordModal';

interface UserInfoCardProps {
  user: UserDetail;
}

export function UserInfoCard({ user }: UserInfoCardProps) {
  const { data: me } = useMe();
  const { message, modal } = App.useApp();
  const [editing, setEditing] = useState(false);
  const [password, setPassword] = useState<string | null>(null);
  const disable = useDisableUser();
  const enable = useEnableUser();
  const reset = useResetUserPassword();
  async function perform(
    action: () => Promise<unknown>,
    success: string,
    failure: string,
  ) {
    try {
      await action();
      void message.success(success);
    } catch (error) {
      void message.error(errorMessage(error, failure));
      throw error;
    }
  }
  async function confirmDisable() {
    await modal.confirm({
      title: 'Vô hiệu hóa tài khoản?',
      content:
        'Người này sẽ bị đăng xuất ở lần thao tác tiếp theo và không đăng nhập được nữa. Dữ liệu và lịch sử của họ vẫn giữ nguyên.',
      okText: 'Vô hiệu hóa',
      cancelText: 'Hủy',
      okButtonProps: { danger: true },
      onOk: () =>
        perform(
          () => disable.mutateAsync(user.id),
          'Đã vô hiệu hóa tài khoản.',
          'Không thể vô hiệu hóa tài khoản.',
        ),
    });
  }
  return (
    <Card
      title="Thông tin tài khoản"
      extra={
        <Space>
          <Button onClick={() => setEditing(true)}>Sửa</Button>
          <Popconfirm
            title="Đặt lại mật khẩu?"
            description={`Mật khẩu hiện tại của ${user.username} sẽ mất hiệu lực ngay. Hãy lưu mật khẩu tạm thời để bàn giao cho người dùng.`}
            okText="Đặt lại"
            cancelText="Hủy"
            okButtonProps={{ danger: true }}
            onConfirm={() =>
              perform(
                async () => {
                  const result = await reset.mutateAsync(user.id);
                  setPassword(result.temporaryPassword);
                },
                'Đã đặt lại mật khẩu.',
                'Không thể đặt lại mật khẩu.',
              )
            }
          >
            <Button loading={reset.isPending}>Đặt lại mật khẩu</Button>
          </Popconfirm>
          {user.status === 'ACTIVE' && me?.id !== user.id && (
            <Button danger loading={disable.isPending} onClick={confirmDisable}>
              Vô hiệu hóa
            </Button>
          )}
          {user.status === 'DISABLED' && (
            <Popconfirm
              title="Kích hoạt lại tài khoản?"
              okText="Kích hoạt lại"
              cancelText="Hủy"
              onConfirm={() =>
                perform(
                  () => enable.mutateAsync(user.id),
                  'Đã kích hoạt lại tài khoản.',
                  'Không thể kích hoạt lại tài khoản.',
                )
              }
            >
              <Button loading={enable.isPending}>Kích hoạt lại</Button>
            </Popconfirm>
          )}
        </Space>
      }
    >
      <Descriptions column={2}>
        <Descriptions.Item label="Tên đăng nhập">
          {user.username}
        </Descriptions.Item>
        <Descriptions.Item label="Mã người dùng">
          {user.userCode}
        </Descriptions.Item>
        <Descriptions.Item label="Họ tên">{user.fullName}</Descriptions.Item>
        <Descriptions.Item label="Email">{user.email ?? '—'}</Descriptions.Item>
        <Descriptions.Item label="Đơn vị">
          {user.orgUnit?.unitName ?? '—'}
        </Descriptions.Item>
        <Descriptions.Item label="Trạng thái">
          <Tag color={USER_STATUS_COLORS[user.status]}>
            {USER_STATUS_LABELS[user.status]}
          </Tag>
        </Descriptions.Item>
      </Descriptions>
      <UserFormModal
        open={editing}
        mode="edit"
        initial={user}
        onClose={() => setEditing(false)}
        onSaved={() => setEditing(false)}
      />
      <TemporaryPasswordModal
        username={user.username}
        temporaryPassword={password}
        onClose={() => setPassword(null)}
      />
    </Card>
  );
}

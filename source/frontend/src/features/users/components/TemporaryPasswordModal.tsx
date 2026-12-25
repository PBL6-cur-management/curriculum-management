import { Descriptions, Modal, Typography } from 'antd';

interface TemporaryPasswordModalProps {
  username: string;
  userCode?: string;
  temporaryPassword: string | null;
  onClose: () => void;
}

export function TemporaryPasswordModal({
  username,
  userCode,
  temporaryPassword,
  onClose,
}: TemporaryPasswordModalProps) {
  return (
    <Modal
      open={temporaryPassword !== null}
      title={`Thông tin tài khoản — ${username}`}
      onOk={onClose}
      keyboard={false}
      closable={false}
      mask={{ closable: false }}
      okText="Tôi đã lưu mật khẩu"
      footer={(_, { OkBtn }) => <OkBtn />}
    >
      <Typography.Paragraph>
        Mật khẩu tạm thời chỉ hiển thị một lần. Vui lòng lưu lại để bàn giao cho
        người dùng.
      </Typography.Paragraph>
      <Descriptions column={1} size="small" bordered>
        <Descriptions.Item label="Tên đăng nhập">
          <Typography.Text copyable code>
            {username}
          </Typography.Text>
        </Descriptions.Item>
        {userCode && (
          <Descriptions.Item label="Mã người dùng">
            <Typography.Text copyable code>
              {userCode}
            </Typography.Text>
          </Descriptions.Item>
        )}
        <Descriptions.Item label="Mật khẩu tạm thời">
          {temporaryPassword && (
            <Typography.Text copyable code>
              {temporaryPassword}
            </Typography.Text>
          )}
        </Descriptions.Item>
      </Descriptions>
    </Modal>
  );
}

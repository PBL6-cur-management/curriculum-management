import { modalLock } from '../../../shared/design-system/modalLock';
import { useEffect } from 'react';
import { App, Form, Input, Modal, Select } from 'antd';
import {
  applyFieldErrors,
  errorMessage,
} from '../../../shared/forms/applyFieldErrors';
import { OrgUnitSelect } from '../../../shared/org-units/OrgUnitSelect';
import { useRoles } from '../hooks/useRoleAssignments';
import { useCreateUser, useUpdateUser } from '../hooks/useUsers';
import type { CreatedUser, UserDetail } from '../api/users';
import {
  EMAIL_RULES,
  FULL_NAME_RULES,
  OPTIONAL_USER_CODE_RULES,
  OPTIONAL_USERNAME_RULES,
  USER_CODE_RULES,
} from '../schema/userRules';

interface UserFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initial?: UserDetail;
  onClose: () => void;
  onSaved: (result: CreatedUser | UserDetail) => void;
}

export function UserFormModal({
  open,
  mode,
  initial,
  onClose,
  onSaved,
}: UserFormModalProps) {
  const [form] = Form.useForm();
  const { message } = App.useApp();
  const create = useCreateUser();
  const update = useUpdateUser();
  const { data: roles } = useRoles();
  const assignableRoles = (Array.isArray(roles) ? roles : []).filter(
    (role) => role.roleCode === 'R5' || !role.isSystemRole,
  );
  useEffect(() => {
    if (open)
      form.setFieldsValue({
        username: initial?.username,
        userCode: initial?.userCode,
        fullName: initial?.fullName,
        email: initial?.email ?? undefined,
        orgUnitId: initial?.orgUnit?.id,
      });
  }, [form, initial, open]);
  async function submit(values: Record<string, string | null | undefined>) {
    try {
      const trimmedUsername = values.username?.trim();
      const trimmedUserCode = values.userCode?.trim();
      const result =
        mode === 'create'
          ? await create.mutateAsync({
              fullName: values.fullName ?? '',
              ...(trimmedUsername ? { username: trimmedUsername } : {}),
              ...(trimmedUserCode ? { userCode: trimmedUserCode } : {}),
              ...(values.email ? { email: values.email } : {}),
              ...(values.orgUnitId ? { orgUnitId: values.orgUnitId } : {}),
              ...(values.roleId ? { roleId: values.roleId } : {}),
            })
          : await update.mutateAsync({
              userId: initial?.id ?? '',
              body: {
                userCode: values.userCode ?? undefined,
                fullName: values.fullName ?? undefined,
                email: values.email,
                orgUnitId: values.orgUnitId,
              },
            });
      void message.success(
        mode === 'create' ? 'Đã tạo tài khoản.' : 'Đã cập nhật tài khoản.',
      );
      onSaved(result);
    } catch (error) {
      if (!applyFieldErrors(form, error))
        void message.error(errorMessage(error, 'Không lưu được tài khoản.'));
    }
  }
  return (
    <Modal
      open={open}
      afterClose={() => form.resetFields()}
      title={mode === 'create' ? 'Thêm tài khoản' : 'Sửa tài khoản'}
      {...modalLock(create.isPending || update.isPending, onClose)}
      onOk={() => form.submit()}
      confirmLoading={create.isPending || update.isPending}
    >
      <Form form={form} layout="vertical" onFinish={submit}>
        <Form.Item name="fullName" label="Họ tên" rules={FULL_NAME_RULES}>
          <Input placeholder="Ví dụ: Nguyễn Văn An" />
        </Form.Item>
        {mode === 'create' ? (
          <Form.Item
            name="username"
            label="Tên đăng nhập"
            rules={OPTIONAL_USERNAME_RULES}
            extra="Để trống để hệ thống tự sinh theo Mã khoa + chữ cái đầu họ tên (ví dụ: 102ntt)."
          >
            <Input placeholder="Để trống để hệ thống tự sinh" />
          </Form.Item>
        ) : (
          <Form.Item label="Tên đăng nhập">
            <Input value={initial?.username} disabled />
          </Form.Item>
        )}
        <Form.Item
          name="userCode"
          label="Mã người dùng"
          rules={mode === 'create' ? OPTIONAL_USER_CODE_RULES : USER_CODE_RULES}
          extra={
            mode === 'create'
              ? 'Để trống để hệ thống tự cấp mã tự động (hoặc nhập mã cán bộ có sẵn).'
              : undefined
          }
        >
          <Input
            placeholder={
              mode === 'create' ? 'Để trống để hệ thống tự sinh' : undefined
            }
          />
        </Form.Item>
        <Form.Item name="email" label="Email" rules={EMAIL_RULES}>
          <Input />
        </Form.Item>
        <Form.Item name="orgUnitId" label="Đơn vị">
          <OrgUnitSelect />
        </Form.Item>
        {mode === 'create' && (
          <Form.Item name="roleId" label="Vai trò">
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="Chọn vai trò (tùy chọn)"
              options={assignableRoles.map((role) => ({
                value: role.id,
                label: role.roleName,
              }))}
            />
          </Form.Item>
        )}
      </Form>
    </Modal>
  );
}

import { modalLock } from '../../../shared/design-system/modalLock';
import { App, DatePicker, Form, Modal, Radio, Select } from 'antd';
import dayjs from 'dayjs';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import { OrgUnitSelect } from '../../../shared/org-units/OrgUnitSelect';
import { ISO_DAY_FORMAT } from '../../../shared/validity/validity';
import { useAssignRole, useRoles } from '../hooks/useRoleAssignments';

interface AssignRoleModalProps {
  userId: string;
  open: boolean;
  onClose: () => void;
}

export function AssignRoleModal({
  userId,
  open,
  onClose,
}: AssignRoleModalProps) {
  const [form] = Form.useForm();
  const { message } = App.useApp();
  const { data: roles } = useRoles();
  const assign = useAssignRole(userId);
  const scopeType = Form.useWatch('scopeType', form);
  const assignableRoles = (Array.isArray(roles) ? roles : []).filter(
    (role) => role.roleCode === 'R5' || !role.isSystemRole,
  );
  async function submit(values: {
    roleId: string;
    scopeType: 'SYSTEM' | 'UNIT';
    scopeUnitId?: string;
    validFrom: dayjs.Dayjs;
    validTo?: dayjs.Dayjs;
  }) {
    try {
      await assign.mutateAsync({
        roleId: values.roleId,
        scopeType: values.scopeType,
        ...(values.scopeType === 'UNIT'
          ? { scopeUnitId: values.scopeUnitId }
          : {}),
        validFrom: values.validFrom.format(ISO_DAY_FORMAT),
        ...(values.validTo
          ? { validTo: values.validTo.format(ISO_DAY_FORMAT) }
          : {}),
      });
      void message.success('Đã gán vai trò');
      onClose();
    } catch (error) {
      void message.error(
        errorMessage(error, 'Không gán được vai trò. Vui lòng thử lại.'),
      );
    }
  }
  return (
    <Modal
      open={open}
      title="Gán vai trò"
      afterClose={() => form.resetFields()}
      {...modalLock(assign.isPending, onClose)}
      onOk={() => form.submit()}
      confirmLoading={assign.isPending}
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={submit}
        initialValues={{ scopeType: 'SYSTEM', validFrom: dayjs() }}
      >
        <Form.Item
          name="roleId"
          label="Vai trò"
          rules={[{ required: true, message: 'Chọn vai trò' }]}
        >
          <Select
            showSearch
            optionFilterProp="label"
            placeholder="Chọn vai trò cần gán"
            options={assignableRoles.map((role) => ({
              value: role.id,
              label: role.roleName,
            }))}
          />
        </Form.Item>
        <Form.Item name="scopeType" label="Phạm vi">
          <Radio.Group
            options={[
              { value: 'SYSTEM', label: 'Toàn hệ thống' },
              { value: 'UNIT', label: 'Đơn vị' },
            ]}
          />
        </Form.Item>
        {scopeType === 'UNIT' && (
          <Form.Item
            name="scopeUnitId"
            label="Đơn vị"
            rules={[{ required: true, message: 'Chọn đơn vị' }]}
          >
            <OrgUnitSelect placeholder="Chọn đơn vị" />
          </Form.Item>
        )}
        <Form.Item
          name="validFrom"
          label="Có hiệu lực từ"
          rules={[{ required: true }]}
        >
          <DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item
          name="validTo"
          label="Có hiệu lực đến"
          dependencies={['validFrom']}
          rules={[
            ({ getFieldValue }) => ({
              validator(_, value?: dayjs.Dayjs) {
                return !value ||
                  !getFieldValue('validFrom') ||
                  !value.isBefore(getFieldValue('validFrom'), 'day')
                  ? Promise.resolve()
                  : Promise.reject(
                      new Error('Ngày kết thúc không trước ngày bắt đầu'),
                    );
              },
            }),
          ]}
        >
          <DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} />
        </Form.Item>
      </Form>
    </Modal>
  );
}

import { Form, Input, Modal } from 'antd';
import { useEffect } from 'react';
import { REMARK_MAX } from '../constants/approvalLimits';
import { REMARK_RULES } from '../schema/remarkRules';

interface RemarkModalProps {
  open: boolean;
  title: string;
  danger?: boolean;
  pending: boolean;
  onCancel: () => void;
  onSubmit: (remark: string) => Promise<unknown>;
}

// Return and Reject need a written reason (BR-28).
export function RemarkModal({
  open,
  title,
  danger = false,
  pending,
  onCancel,
  onSubmit,
}: RemarkModalProps) {
  const [form] = Form.useForm<{ remark: string }>();
  useEffect(() => {
    if (!open) form.resetFields();
  }, [open, form]);
  return (
    <Modal
      open={open}
      title={title}
      okText="Xác nhận"
      cancelText="Hủy"
      confirmLoading={pending}
      okButtonProps={{ danger }}
      closable={!pending}
      mask={{ closable: !pending }}
      keyboard={!pending}
      cancelButtonProps={{ disabled: pending }}
      onCancel={() => {
        if (!pending) onCancel();
      }}
      onOk={() => form.submit()}
      destroyOnHidden
    >
      <Form
        form={form}
        clearOnDestroy
        layout="vertical"
        onFinish={({ remark }) => onSubmit(remark.trim())}
      >
        <Form.Item name="remark" label="Lý do" rules={REMARK_RULES}>
          <Input.TextArea rows={4} maxLength={REMARK_MAX} showCount />
        </Form.Item>
      </Form>
    </Modal>
  );
}

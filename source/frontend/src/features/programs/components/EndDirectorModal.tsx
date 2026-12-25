import dayjs from 'dayjs';
import { Alert, App, DatePicker, Form, Modal } from 'antd';
import { useState } from 'react';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import { ISO_DAY_FORMAT } from '../../../shared/validity/validity';
import type { ProgramDirector } from '../api/programs';
import { useEndDirector } from '../hooks/usePrograms';

interface EndDirectorModalProps {
  programId: string;
  row: ProgramDirector;
  onClose: () => void;
}

interface EndValues {
  validTo: dayjs.Dayjs;
}

// Ending only shortens the period; extending means a new assignment (US-020).
export function EndDirectorModal({
  programId,
  row,
  onClose,
}: EndDirectorModalProps) {
  const { message } = App.useApp();
  const [form] = Form.useForm<EndValues>();
  const end = useEndDirector();
  const [error, setError] = useState<string | null>(null);
  const minDate = dayjs(row.validFrom).startOf('day');
  const maxExclusive = row.validTo ? dayjs(row.validTo).startOf('day') : null;
  const isDateDisabled = (date: dayjs.Dayjs) =>
    date.isBefore(minDate, 'day') ||
    (maxExclusive !== null && !date.isBefore(maxExclusive, 'day'));
  const today = dayjs().startOf('day');
  const initialValidTo = isDateDisabled(today) ? undefined : today;

  const onFinish = (values: EndValues) => {
    setError(null);
    end.mutate(
      {
        programId,
        assignmentId: row.id,
        validTo: values.validTo.format(ISO_DAY_FORMAT),
      },
      {
        onSuccess: () => {
          void message.success('Đã kết thúc phân công Giám đốc CTĐT.');
          onClose();
        },
        onError: (reason) =>
          setError(errorMessage(reason, 'Không kết thúc được phân công.')),
      },
    );
  };
  return (
    <Modal
      open
      destroyOnHidden
      title={`Kết thúc phân công — ${row.director.fullName}`}
      okText="Kết thúc"
      cancelText="Hủy"
      okButtonProps={{ danger: true }}
      cancelButtonProps={{ disabled: end.isPending }}
      closable={!end.isPending}
      keyboard={!end.isPending}
      mask={{ closable: !end.isPending }}
      onCancel={() => !end.isPending && onClose()}
      onOk={() => form.submit()}
      confirmLoading={end.isPending}
    >
      <Form<EndValues>
        form={form}
        layout="vertical"
        onFinish={onFinish}
        initialValues={
          initialValidTo ? { validTo: initialValidTo } : undefined
        }
      >
        <Form.Item
          name="validTo"
          label="Ngày kết thúc"
          rules={[
            { required: true, message: 'Chọn ngày kết thúc.' },
            {
              validator(_rule, value: dayjs.Dayjs | undefined) {
                if (!value) return Promise.resolve();
                if (value.isBefore(minDate, 'day')) {
                  return Promise.reject(
                    new Error(
                      'Ngày kết thúc không được trước ngày bắt đầu phân công.',
                    ),
                  );
                }
                if (
                  maxExclusive !== null &&
                  !value.isBefore(maxExclusive, 'day')
                ) {
                  return Promise.reject(
                    new Error(
                      'Ngày kết thúc mới phải trước ngày kết thúc hiện tại.',
                    ),
                  );
                }
                return Promise.resolve();
              },
            },
          ]}
        >
          <DatePicker
            format={ISO_DAY_FORMAT}
            style={{ width: '100%' }}
            disabledDate={isDateDisabled}
          />
        </Form.Item>
        {error && <Alert type="error" showIcon title={error} />}
      </Form>
    </Modal>
  );
}

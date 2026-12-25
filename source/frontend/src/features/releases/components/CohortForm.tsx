import { App, Form, Input, InputNumber, Modal } from 'antd';
import { ApiError } from '../../../shared/api/client';
import {
  applyFieldErrors,
  errorMessage,
} from '../../../shared/forms/applyFieldErrors';
import type { Cohort } from '../../../shared/releases/semesters';
import { useCreateCohort, useUpdateCohort } from '../hooks/useReleases';

interface CohortFormProps {
  cohort?: Cohort;
  onClose: () => void;
}

interface Values {
  cohortCode?: string;
  intakeYear: number;
}

const YEAR_MIN = 1900;
const YEAR_MAX = 2200;
const CODE_MAX = 30;

export function CohortForm({ cohort, onClose }: CohortFormProps) {
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const intakeYear = Form.useWatch('intakeYear', form);
  const create = useCreateCohort();
  const update = useUpdateCohort();
  const pending = create.isPending || update.isPending;
  const editing = Boolean(cohort);
  const codePreview =
    typeof intakeYear === 'number' && Number.isFinite(intakeYear)
      ? `K${intakeYear}`
      : null;

  async function submit(values: Values) {
    const manualCode = values.cohortCode?.trim().toUpperCase();
    const body = {
      ...(manualCode ? { cohortCode: manualCode } : {}),
      intakeYear: values.intakeYear,
    };
    try {
      const saved = cohort
        ? await update.mutateAsync({ id: cohort.id, body })
        : await create.mutateAsync(body);
      void message.success(
        cohort
          ? 'Đã lưu khóa tuyển sinh.'
          : `Đã thêm khóa tuyển sinh ${saved.cohortCode}.`,
      );
      onClose();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'COHORT_EXISTS') {
        form.setFields([{ name: 'cohortCode', errors: [error.message] }]);
      } else if (!applyFieldErrors(form, error)) {
        void message.error(errorMessage(error, 'Không lưu được khóa.'));
      }
    }
  }

  return (
    <Modal
      open
      title={cohort ? 'Sửa khóa tuyển sinh' : 'Thêm khóa tuyển sinh'}
      okText="Lưu"
      cancelText="Hủy"
      confirmLoading={pending}
      closable={!pending}
      keyboard={!pending}
      mask={{ closable: !pending }}
      cancelButtonProps={{ disabled: pending }}
      onOk={() => form.submit()}
      onCancel={() => !pending && onClose()}
      destroyOnHidden
    >
      <Form<Values>
        form={form}
        layout="vertical"
        onFinish={submit}
        initialValues={cohort}
      >
        <Form.Item
          name="intakeYear"
          label="Năm tuyển sinh"
          rules={[{ required: true, message: 'Nhập năm tuyển sinh.' }]}
        >
          <InputNumber
            min={YEAR_MIN}
            max={YEAR_MAX}
            precision={0}
            placeholder="2027"
            style={{ width: '100%' }}
          />
        </Form.Item>
        <Form.Item
          name="cohortCode"
          label="Mã khóa"
          normalize={(value: string) => value?.toUpperCase() ?? ''}
          rules={[
            ...(editing
              ? [{ required: true, whitespace: true, message: 'Nhập mã khóa.' }]
              : []),
            { max: CODE_MAX, message: `Mã khóa tối đa ${CODE_MAX} ký tự.` },
          ]}
          extra={
            editing
              ? undefined
              : codePreview
                ? `Để trống để tự sinh mã: ${codePreview}`
                : 'Để trống để hệ thống tự sinh theo năm tuyển sinh (vd: K2027).'
          }
        >
          <Input
            placeholder={
              editing
                ? 'K2026'
                : codePreview
                  ? `Tự sinh (${codePreview}) nếu để trống`
                  : 'Tự sinh (vd: K2027) nếu để trống'
            }
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}

import { useEffect, useMemo } from 'react';
import { App, Form, Input, Modal, Select } from 'antd';
import { ApiError } from '../../../shared/api/client';
import {
  applyFieldErrors,
  errorMessage,
} from '../../../shared/forms/applyFieldErrors';
import type { Cohort } from '../../../shared/releases/semesters';
import { useCreateCohort, useUpdateCohort } from '../hooks/useReleases';

interface CohortFormProps {
  cohort?: Cohort;
  existingCohorts?: readonly Cohort[];
  onClose: () => void;
}

interface Values {
  cohortCode: string;
  intakeYear: number;
}

const FUTURE_YEARS_AHEAD = 6;
const CURRENT_YEAR = new Date().getFullYear();

export function CohortForm({
  cohort,
  existingCohorts = [],
  onClose,
}: CohortFormProps) {
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const create = useCreateCohort();
  const update = useUpdateCohort();
  const pending = create.isPending || update.isPending;
  const editing = Boolean(cohort);

  const existingYears = useMemo(
    () => new Set(existingCohorts.map((c) => c.intakeYear)),
    [existingCohorts],
  );

  const yearOptions = useMemo(() => {
    if (editing && cohort) {
      return [{ value: cohort.intakeYear, label: String(cohort.intakeYear) }];
    }
    const maxExisting = existingCohorts.reduce(
      (max, c) => (c.intakeYear > max ? c.intakeYear : max),
      0,
    );
    const startYear = maxExisting > 0 ? maxExisting + 1 : CURRENT_YEAR;
    const opts: { value: number; label: string }[] = [];
    for (let y = startYear; y < startYear + FUTURE_YEARS_AHEAD; y += 1) {
      if (!existingYears.has(y)) {
        opts.push({ value: y, label: String(y) });
      }
    }
    return opts;
  }, [editing, cohort, existingCohorts, existingYears]);

  const defaultIntakeYear = editing
    ? (cohort?.intakeYear ?? CURRENT_YEAR)
    : (yearOptions[0]?.value ?? CURRENT_YEAR);

  const intakeYear = Form.useWatch('intakeYear', form) ?? defaultIntakeYear;
  const computedCode = editing
    ? (cohort?.cohortCode ?? `K${intakeYear}`)
    : `K${intakeYear}`;

  useEffect(() => {
    if (editing) return;
    const nextCode = `K${intakeYear}`;
    if (form.getFieldValue('cohortCode') !== nextCode) {
      form.setFieldValue('cohortCode', nextCode);
    }
  }, [editing, intakeYear, form]);

  async function submit(values: Values) {
    const body = {
      cohortCode: editing
        ? (values.cohortCode?.trim().toUpperCase() || computedCode)
        : computedCode,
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
        initialValues={{
          intakeYear: defaultIntakeYear,
          cohortCode: editing
            ? cohort?.cohortCode
            : `K${defaultIntakeYear}`,
        }}
      >
        <Form.Item
          name="intakeYear"
          label="Năm tuyển sinh"
          rules={[{ required: true, message: 'Chọn năm tuyển sinh.' }]}
        >
          <Select
            disabled={editing}
            placeholder="Chọn năm tuyển sinh"
            options={yearOptions}
          />
        </Form.Item>
        <Form.Item
          name="cohortCode"
          label="Mã khóa"
          extra={editing ? undefined : 'Tự động sinh theo năm tuyển sinh.'}
        >
          <Input readOnly disabled value={computedCode} />
        </Form.Item>
      </Form>
    </Modal>
  );
}

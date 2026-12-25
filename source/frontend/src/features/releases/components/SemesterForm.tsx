import { Alert, App, DatePicker, Form, Input, Modal, Select } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { ApiError } from '../../../shared/api/client';
import {
  applyFieldErrors,
  errorMessage,
} from '../../../shared/forms/applyFieldErrors';
import type { Semester } from '../../../shared/releases/semesters';
import { useCreateSemester, useUpdateSemester } from '../hooks/useReleases';
import { API_DATE_FORMAT } from '../utils/format';

interface SemesterFormProps {
  // Absent = a new semester.
  semester?: Semester;
  onClose: () => void;
}

interface Values {
  semesterCode?: string;
  academicYear: string;
  termInYear: number;
  startDate: Dayjs | null;
}

const TERM_MIN = 1;
const CODE_MAX = 30;

const TERM_OPTIONS = [
  { value: 1, label: 'Học kỳ 1' },
  { value: 2, label: 'Học kỳ 2' },
  { value: 3, label: 'Học kỳ Hè' },
];

const TERM_SUFFIX: Record<number, string> = {
  1: '10',
  2: '20',
  3: '21',
  4: '30',
};

function academicYearOptions(
  current?: string,
): { value: string; label: string }[] {
  const baseYear = new Date().getFullYear();
  const years = new Set<string>();
  for (let y = baseYear - 5; y <= baseYear + 5; y += 1) {
    years.add(`${y}-${y + 1}`);
  }
  if (current) years.add(current);
  return [...years]
    .sort((a, b) => b.localeCompare(a))
    .map((year) => ({ value: year, label: year }));
}

function previewSemesterCode(
  academicYear?: string,
  termInYear?: number,
): string | null {
  const match = academicYear?.match(/(\d{4})/);
  if (!match || !termInYear) return null;
  const yy = match[1].slice(-2);
  const suffix = TERM_SUFFIX[termInYear] ?? `${termInYear}0`;
  return `${yy}${suffix}`;
}

// MH-10: a semester has a code, an academic year, a term and (optionally) the day it starts. The start date can wait.
export function SemesterForm({ semester, onClose }: SemesterFormProps) {
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const academicYear = Form.useWatch('academicYear', form);
  const termInYear = Form.useWatch('termInYear', form);
  const create = useCreateSemester();
  const update = useUpdateSemester();
  const pending = create.isPending || update.isPending;
  const editing = Boolean(semester);
  const codePreview = previewSemesterCode(academicYear, termInYear);
  const yearOptions = academicYearOptions(semester?.academicYear);

  async function submit(values: Values) {
    const manualCode = values.semesterCode?.trim();
    const startDate = values.startDate?.format(API_DATE_FORMAT) ?? null;
    try {
      const saved = semester
        ? await update.mutateAsync({
            id: semester.id,
            body: { startDate },
          })
        : await create.mutateAsync({
            ...(manualCode ? { semesterCode: manualCode } : {}),
            academicYear: values.academicYear,
            termInYear: values.termInYear,
            startDate,
          });
      void message.success(
        semester ? 'Đã lưu học kỳ.' : `Đã thêm học kỳ ${saved.semesterCode}.`,
      );
      onClose();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'SEMESTER_EXISTS') {
        form.setFields([{ name: 'semesterCode', errors: [error.message] }]);
      } else if (
        error instanceof ApiError &&
        error.code === 'SEMESTER_IN_USE'
      ) {
        form.setFields([{ name: 'startDate', errors: [error.message] }]);
      } else if (!applyFieldErrors(form, error)) {
        void message.error(errorMessage(error, 'Không lưu được học kỳ.'));
      }
    }
  }

  return (
    <Modal
      open
      title={semester ? 'Sửa học kỳ' : 'Thêm học kỳ'}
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
      {editing && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          title="Chỉ có thể sửa ngày bắt đầu. Hãy kiểm tra lịch hiệu lực của các phiên bản CTĐT và lịch áp dụng cho từng khóa trước khi lưu."
        />
      )}
      <Form<Values>
        form={form}
        layout="vertical"
        onFinish={submit}
        initialValues={{
          semesterCode: semester?.semesterCode,
          academicYear: semester?.academicYear,
          termInYear: semester?.termInYear ?? TERM_MIN,
          startDate: semester?.startDate
            ? dayjs(semester.startDate, API_DATE_FORMAT)
            : null,
        }}
      >
        <Form.Item
          name="academicYear"
          label="Năm học"
          rules={[{ required: true, message: 'Chọn năm học.' }]}
        >
          <Select
            showSearch
            disabled={editing}
            placeholder="Chọn năm học (vd: 2026-2027)"
            options={yearOptions}
          />
        </Form.Item>
        <Form.Item
          name="termInYear"
          label="Học kỳ trong năm"
          rules={[{ required: true, message: 'Chọn học kỳ trong năm.' }]}
        >
          <Select
            disabled={editing}
            options={TERM_OPTIONS}
            placeholder="Chọn học kỳ"
          />
        </Form.Item>
        <Form.Item
          name="semesterCode"
          label="Mã học kỳ"
          rules={[
            {
              max: CODE_MAX,
              message: `Mã học kỳ tối đa ${CODE_MAX} ký tự.`,
            },
          ]}
          extra={
            editing
              ? undefined
              : codePreview
                ? `Để trống để tự sinh mã: ${codePreview}`
                : 'Để trống để hệ thống tự sinh theo năm học và học kỳ (vd: 2610, 2621).'
          }
        >
          <Input
            disabled={editing}
            placeholder={
              editing
                ? '2610'
                : codePreview
                  ? `Tự sinh (${codePreview}) nếu để trống`
                  : 'Tự sinh (vd: 2610) nếu để trống'
            }
          />
        </Form.Item>
        <Form.Item
          name="startDate"
          label="Ngày bắt đầu"
          extra={
            semester?.startDateEstimated
              ? 'Ngày hiện tại là ngày ước lượng vì lịch của Trường không có ngày cho học kỳ này. Lưu sẽ ghi nhận ngày trong ô là ngày chính thức.'
              : 'Có thể để trống; chưa có ngày thì chưa chọn được để ban hành.'
          }
        >
          <DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} />
        </Form.Item>
      </Form>
    </Modal>
  );
}

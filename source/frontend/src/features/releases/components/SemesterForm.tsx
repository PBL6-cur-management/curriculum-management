import { useCallback, useEffect, useMemo } from 'react';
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
  existingSemesters?: readonly Semester[];
  onClose: () => void;
}

interface Values {
  semesterCode: string;
  academicYear: string;
  termInYear: number;
  startDate: Dayjs | null;
}

const TERM_OPTIONS = [
  { value: 1, label: 'Học kỳ 1' },
  { value: 2, label: 'Học kỳ 2' },
  { value: 3, label: 'Học kỳ Hè' },
] as const;

const TERM_SUFFIX: Record<number, string> = {
  1: '10',
  2: '20',
  3: '21',
  4: '30',
};

const FUTURE_YEARS_AHEAD = 5;
const CURRENT_YEAR = new Date().getFullYear();

function parseStartYear(academicYear?: string): number | null {
  const match = academicYear?.match(/^(\d{4})/);
  return match ? Number(match[1]) : null;
}

function semesterOrderKey(academicYear: string, termInYear: number): number {
  const startYear = parseStartYear(academicYear) ?? 0;
  return startYear * 10 + termInYear;
}

function previewSemesterCode(
  academicYear?: string,
  termInYear?: number,
): string {
  const match = academicYear?.match(/(\d{4})/);
  if (!match || !termInYear) return '';
  const yy = match[1].slice(-2);
  const suffix = TERM_SUFFIX[termInYear] ?? `${termInYear}0`;
  return `${yy}${suffix}`;
}

function termDateBounds(
  academicYear?: string,
  termInYear?: number,
): { min: Dayjs; max: Dayjs; defaultMonth: Dayjs } | null {
  const startYear = parseStartYear(academicYear);
  if (startYear === null || !termInYear) return null;
  if (termInYear === 1) {
    return {
      min: dayjs(`${startYear}-07-01`, API_DATE_FORMAT),
      max: dayjs(`${startYear}-12-31`, API_DATE_FORMAT),
      defaultMonth: dayjs(`${startYear}-08-01`, API_DATE_FORMAT),
    };
  }
  if (termInYear === 2) {
    return {
      min: dayjs(`${startYear}-12-01`, API_DATE_FORMAT),
      max: dayjs(`${startYear + 1}-06-30`, API_DATE_FORMAT),
      defaultMonth: dayjs(`${startYear + 1}-01-01`, API_DATE_FORMAT),
    };
  }
  return {
    min: dayjs(`${startYear + 1}-05-01`, API_DATE_FORMAT),
    max: dayjs(`${startYear + 1}-08-31`, API_DATE_FORMAT),
    defaultMonth: dayjs(`${startYear + 1}-06-01`, API_DATE_FORMAT),
  };
}

// MH-10: strict chronological semester creator/editor — only valid future academic years, terms, and start dates are selectable.
export function SemesterForm({
  semester,
  existingSemesters = [],
  onClose,
}: SemesterFormProps) {
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const create = useCreateSemester();
  const update = useUpdateSemester();
  const pending = create.isPending || update.isPending;
  const editing = Boolean(semester);

  const existingPairSet = useMemo(() => {
    const set = new Set<string>();
    for (const s of existingSemesters) {
      set.add(`${s.academicYear}|${s.termInYear}`);
    }
    return set;
  }, [existingSemesters]);

  const latestExisting = useMemo(() => {
    let best: Semester | null = null;
    for (const s of existingSemesters) {
      if (
        !best ||
        semesterOrderKey(s.academicYear, s.termInYear) >
          semesterOrderKey(best.academicYear, best.termInYear)
      ) {
        best = s;
      }
    }
    return best;
  }, [existingSemesters]);

  // Only allow (academicYear, termInYear) strictly after the latest existing semester.
  const allowedByYear = useMemo(() => {
    const map = new Map<string, (typeof TERM_OPTIONS)[number][]>();
    const latestKey = latestExisting
      ? semesterOrderKey(latestExisting.academicYear, latestExisting.termInYear)
      : -1;
    const minStartYear = latestExisting
      ? (parseStartYear(latestExisting.academicYear) ?? CURRENT_YEAR)
      : CURRENT_YEAR;
    const maxStartYear = Math.max(
      minStartYear + FUTURE_YEARS_AHEAD,
      CURRENT_YEAR + FUTURE_YEARS_AHEAD,
    );
    for (let y = minStartYear; y <= maxStartYear; y += 1) {
      const ay = `${y}-${y + 1}`;
      const terms = TERM_OPTIONS.filter(
        (opt) =>
          semesterOrderKey(ay, opt.value) > latestKey &&
          !existingPairSet.has(`${ay}|${opt.value}`),
      );
      if (terms.length > 0) {
        map.set(ay, terms);
      }
    }
    return map;
  }, [existingPairSet, latestExisting]);

  const defaultAcademicYear = useMemo(() => {
    if (semester) return semester.academicYear;
    const first = allowedByYear.keys().next().value;
    return first ?? `${CURRENT_YEAR}-${CURRENT_YEAR + 1}`;
  }, [semester, allowedByYear]);

  const defaultTermInYear = useMemo(() => {
    if (semester) return semester.termInYear;
    const terms = allowedByYear.get(defaultAcademicYear);
    return terms?.[0]?.value ?? 1;
  }, [semester, allowedByYear, defaultAcademicYear]);

  const academicYear = Form.useWatch('academicYear', form) ?? defaultAcademicYear;
  const termInYear = Form.useWatch('termInYear', form) ?? defaultTermInYear;

  const yearOptions = useMemo(() => {
    if (editing && semester) {
      return [{ value: semester.academicYear, label: semester.academicYear }];
    }
    return [...allowedByYear.keys()].map((ay) => ({ value: ay, label: ay }));
  }, [editing, semester, allowedByYear]);

  const termOptions = useMemo(() => {
    if (editing && semester) {
      const matched = TERM_OPTIONS.find((t) => t.value === semester.termInYear);
      return matched
        ? [matched]
        : [{ value: semester.termInYear, label: `Học kỳ ${semester.termInYear}` }];
    }
    return allowedByYear.get(academicYear) ?? [...TERM_OPTIONS];
  }, [editing, semester, allowedByYear, academicYear]);

  const computedCode = editing
    ? (semester?.semesterCode ?? '')
    : previewSemesterCode(academicYear, termInYear);

  // Sync valid term & readonly auto-generated code whenever academicYear / termInYear changes.
  useEffect(() => {
    if (editing) return;
    const allowed = allowedByYear.get(academicYear);
    if (allowed && !allowed.some((t) => t.value === termInYear)) {
      const nextTerm = allowed[0].value;
      form.setFieldsValue({
        termInYear: nextTerm,
        semesterCode: previewSemesterCode(academicYear, nextTerm),
      });
      return;
    }
    const nextCode = previewSemesterCode(academicYear, termInYear);
    if (form.getFieldValue('semesterCode') !== nextCode) {
      form.setFieldValue('semesterCode', nextCode);
    }
  }, [editing, academicYear, termInYear, allowedByYear, form]);

  // Strict chronological date bounds: must fall after previous semester, before next semester, and inside the term window.
  const dateBounds = useMemo(() => {
    const targetKey = semesterOrderKey(academicYear, termInYear);
    let prevStart: Dayjs | null = null;
    let nextStart: Dayjs | null = null;
    for (const s of existingSemesters) {
      if (semester && s.id === semester.id) continue;
      if (!s.startDate) continue;
      const k = semesterOrderKey(s.academicYear, s.termInYear);
      const d = dayjs(s.startDate, API_DATE_FORMAT);
      if (k < targetKey && (!prevStart || d.isAfter(prevStart, 'day'))) {
        prevStart = d;
      }
      if (k > targetKey && (!nextStart || d.isBefore(nextStart, 'day'))) {
        nextStart = d;
      }
    }
    const window = termDateBounds(academicYear, termInYear);
    let minDate: Dayjs | null = window?.min ?? null;
    if (prevStart) {
      const afterPrev = prevStart.add(1, 'day');
      minDate = !minDate || afterPrev.isAfter(minDate, 'day') ? afterPrev : minDate;
    }
    let maxDate: Dayjs | null = window?.max ?? null;
    if (nextStart) {
      const beforeNext = nextStart.subtract(1, 'day');
      maxDate = !maxDate || beforeNext.isBefore(maxDate, 'day') ? beforeNext : maxDate;
    }
    const defaultPickerValue =
      minDate && window && minDate.isAfter(window.defaultMonth, 'day')
        ? minDate
        : (window?.defaultMonth ?? minDate ?? dayjs());
    return { minDate, maxDate, defaultPickerValue };
  }, [academicYear, termInYear, existingSemesters, semester]);

  const isDateDisabled = useCallback(
    (current: Dayjs): boolean => {
      if (!current) return false;
      if (dateBounds.minDate && current.isBefore(dateBounds.minDate, 'day')) {
        return true;
      }
      if (dateBounds.maxDate && current.isAfter(dateBounds.maxDate, 'day')) {
        return true;
      }
      return false;
    },
    [dateBounds.minDate, dateBounds.maxDate],
  );

  // Clear startDate if switching year/term made the previous pick invalid.
  useEffect(() => {
    if (editing) return;
    const picked = form.getFieldValue('startDate') as Dayjs | null | undefined;
    if (picked && isDateDisabled(picked)) {
      form.setFieldValue('startDate', null);
    }
  }, [editing, academicYear, termInYear, isDateDisabled, form]);

  const todayDisabled = isDateDisabled(dayjs());

  async function submit(values: Values) {
    const startDate = values.startDate?.format(API_DATE_FORMAT) ?? null;
    try {
      const saved = semester
        ? await update.mutateAsync({
            id: semester.id,
            body: { startDate },
          })
        : await create.mutateAsync({
            semesterCode: computedCode,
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
          semesterCode:
            semester?.semesterCode ??
            previewSemesterCode(defaultAcademicYear, defaultTermInYear),
          academicYear: defaultAcademicYear,
          termInYear: defaultTermInYear,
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
            disabled={editing}
            placeholder="Chọn năm học"
            options={yearOptions}
            onChange={(nextYear: string) => {
              const firstTerm = allowedByYear.get(nextYear)?.[0]?.value ?? 1;
              form.setFieldsValue({
                termInYear: firstTerm,
                semesterCode: previewSemesterCode(nextYear, firstTerm),
              });
            }}
          />
        </Form.Item>
        <Form.Item
          name="termInYear"
          label="Học kỳ trong năm"
          rules={[{ required: true, message: 'Chọn học kỳ trong năm.' }]}
        >
          <Select
            disabled={editing}
            options={termOptions}
            placeholder="Chọn học kỳ"
          />
        </Form.Item>
        <Form.Item
          name="semesterCode"
          label="Mã học kỳ"
          extra={
            editing
              ? undefined
              : 'Tự động sinh theo năm học và học kỳ trong năm.'
          }
        >
          <Input readOnly disabled value={computedCode} />
        </Form.Item>
        <Form.Item
          name="startDate"
          label="Ngày bắt đầu"
          rules={[
            {
              validator: (_, value: Dayjs | null) => {
                if (value && isDateDisabled(value)) {
                  return Promise.reject(
                    new Error(
                      'Ngày bắt đầu không nằm trong khoảng hợp lệ của học kỳ này.',
                    ),
                  );
                }
                return Promise.resolve();
              },
            },
          ]}
          extra="Có thể để trống; chưa có ngày thì chưa chọn được để ban hành."
        >
          <DatePicker
            format="DD/MM/YYYY"
            style={{ width: '100%' }}
            disabledDate={isDateDisabled}
            defaultPickerValue={dateBounds.defaultPickerValue}
            showToday={!todayDisabled}
            inputReadOnly
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}

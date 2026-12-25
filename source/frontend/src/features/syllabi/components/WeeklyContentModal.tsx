import { App, Form, Input, Modal, Select } from 'antd';
import { RichTextEditor } from '../../../shared/components/rich-text/RichTextEditor';
import {
  applyFieldErrors,
  errorMessage,
} from '../../../shared/forms/applyFieldErrors';
import type { Clo, WeeklyContent } from '../api/syllabi';
import {
  CONTENT_REQUIRED,
  NO_CLOS,
  WEEK_LABEL_MAX,
  WEEK_LABEL_REQUIRED,
} from '../constants/syllabusLabels';
import { useCreateWeek, useUpdateWeek } from '../hooks/useSyllabus';

interface WeeklyContentModalProps {
  courseId: string;
  syllabusId: string;
  clos: Clo[];
  // null = a new row.
  week: WeeklyContent | null;
  onClose: () => void;
}

interface WeeklyFormValues {
  weekLabel?: string;
  content?: string | null;
  teachingActivities?: string | null;
  assessmentRefs?: string | null;
  cloIds?: string[];
}

const LABELS = {
  weekLabel: 'Tuần / Buổi',
  content: 'Nội dung chi tiết',
  teachingActivities: 'Hoạt động dạy và học',
  assessmentRefs: 'Bài đánh giá',
  cloIds: 'CLO đạt được',
} as const;

const hasVisibleRichText = (html: string | null | undefined): boolean =>
  Boolean(
    html &&
      html
        .replace(/<[^>]*>/g, '')
        .replace(/&nbsp;|&#160;/gi, ' ')
        .trim() !== '',
  );

export function WeeklyContentModal({
  courseId,
  syllabusId,
  clos,
  week,
  onClose,
}: WeeklyContentModalProps) {
  const { message } = App.useApp();
  const [form] = Form.useForm<WeeklyFormValues>();
  const create = useCreateWeek(courseId);
  const update = useUpdateWeek(courseId);

  const submit = (values: WeeklyFormValues) => {
    const body = {
      weekLabel: values.weekLabel?.trim() ?? '',
      content: values.content ?? '',
      teachingActivities: values.teachingActivities ?? null,
      assessmentRefs: values.assessmentRefs?.trim() || null,
      cloIds: values.cloIds ?? [],
    };
    const options = {
      onSuccess: onClose,
      onError: (reason: unknown) => {
        if (!applyFieldErrors(form, reason))
          void message.error(errorMessage(reason, 'Không lưu được dòng tuần.'));
      },
    };
    if (week) update.mutate({ weeklyContentId: week.id, body }, options);
    else create.mutate({ syllabusId, body }, options);
  };

  const saving = create.isPending || update.isPending;

  return (
    <Modal
      open
      centered
      width={760}
      title={week ? `Sửa ${week.weekLabel}` : 'Thêm tuần'}
      okText="Lưu"
      cancelText="Hủy"
      closable={!saving}
      mask={{ closable: !saving }}
      keyboard={!saving}
      cancelButtonProps={{ disabled: saving }}
      onCancel={() => {
        if (!saving) onClose();
      }}
      onOk={() => form.submit()}
      confirmLoading={saving}
      styles={{
        body: {
          maxHeight: 'calc(100vh - 200px)',
          overflowY: 'auto',
          paddingInlineEnd: 4,
        },
      }}
      destroyOnHidden
    >
      <Form<WeeklyFormValues>
        form={form}
        layout="vertical"
        initialValues={{
          weekLabel: week?.weekLabel,
          content: week?.content ?? null,
          teachingActivities: week?.teachingActivities ?? null,
          assessmentRefs: week?.assessmentRefs ?? null,
          cloIds: week?.cloIds ?? [],
        }}
        onFinish={submit}
      >
        <Form.Item
          name="weekLabel"
          label={LABELS.weekLabel}
          rules={[
            { required: true, whitespace: true, message: WEEK_LABEL_REQUIRED },
            { max: WEEK_LABEL_MAX },
          ]}
        >
          <Input />
        </Form.Item>
        <Form.Item
          name="content"
          label={LABELS.content}
          rules={[
            {
              validator: (_rule, value: string | null | undefined) =>
                hasVisibleRichText(value)
                  ? Promise.resolve()
                  : Promise.reject(new Error(CONTENT_REQUIRED)),
            },
          ]}
        >
          <RichTextEditor aria-label={LABELS.content} />
        </Form.Item>
        <Form.Item name="teachingActivities" label={LABELS.teachingActivities}>
          <RichTextEditor aria-label={LABELS.teachingActivities} />
        </Form.Item>
        <Form.Item
          name="assessmentRefs"
          label={LABELS.assessmentRefs}
          rules={[{ max: 200 }]}
        >
          <Input placeholder="VD: A1.1, A1.2" />
        </Form.Item>
        <Form.Item name="cloIds" label={LABELS.cloIds}>
          <Select
            mode="multiple"
            allowClear
            aria-label={LABELS.cloIds}
            showSearch={{ optionFilterProp: 'label' }}
            placeholder={clos.length === 0 ? NO_CLOS : undefined}
            options={clos.map((clo) => ({
              value: clo.id,
              label: clo.cloCode,
              title: clo.description,
            }))}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}

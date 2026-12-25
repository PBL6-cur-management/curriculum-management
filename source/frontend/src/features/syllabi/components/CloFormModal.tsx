import { App, AutoComplete, Form, Input, Modal } from 'antd';
import {
  applyFieldErrors,
  errorMessage,
} from '../../../shared/forms/applyFieldErrors';
import type { Clo } from '../api/syllabi';
import {
  CLO_CODE_MAX,
  CLO_CODE_REQUIRED,
  CLO_DESCRIPTION_REQUIRED,
  CLO_TEXT_MAX,
  COGNITIVE_LEVEL_MAX,
  COGNITIVE_LEVEL_SUGGESTIONS,
} from '../constants/syllabusLabels';
import { useCreateClo, useUpdateClo } from '../hooks/useSyllabus';

interface CloFormModalProps {
  courseId: string;
  syllabusId: string;
  // null = a new CLO.
  clo: Clo | null;
  onClose: () => void;
}

interface CloFormValues {
  cloCode?: string;
  description: string;
  cognitiveLevel?: string | null;
  knowledgeLevel?: string | null;
  skillLevel?: string | null;
  autonomyLevel?: string | null;
  piIndicators?: string | null;
}

const COGNITIVE_OPTIONS = COGNITIVE_LEVEL_SUGGESTIONS.map((value) => ({
  value,
}));

export function CloFormModal({
  courseId,
  syllabusId,
  clo,
  onClose,
}: CloFormModalProps) {
  const { message } = App.useApp();
  const [form] = Form.useForm<CloFormValues>();
  const create = useCreateClo(courseId, syllabusId);
  const update = useUpdateClo(courseId);

  const submit = (values: CloFormValues) => {
    const manualCode = values.cloCode?.trim();
    const body = {
      ...(manualCode ? { cloCode: manualCode } : {}),
      description: values.description.trim(),
      englishDescription: clo?.englishDescription ?? null,
      cognitiveLevel: values.cognitiveLevel?.trim() || null,
      knowledgeLevel: values.knowledgeLevel?.trim() || null,
      skillLevel: values.skillLevel?.trim() || null,
      autonomyLevel: values.autonomyLevel?.trim() || null,
      piIndicators: values.piIndicators?.trim() || null,
    };
    const options = {
      onSuccess: onClose,
      onError: (reason: unknown) => {
        if (!applyFieldErrors(form, reason))
          void message.error(errorMessage(reason, 'Không lưu được CLO.'));
      },
    };
    if (clo) update.mutate({ cloId: clo.id, body }, options);
    else create.mutate(body, options);
  };

  const saving = create.isPending || update.isPending;

  return (
    <Modal
      open
      centered
      title={clo ? `Sửa ${clo.cloCode}` : 'Thêm CLO'}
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
      <Form<CloFormValues>
        form={form}
        layout="vertical"
        initialValues={{
          cloCode: clo?.cloCode,
          description: clo?.description,
          cognitiveLevel: clo?.cognitiveLevel,
          knowledgeLevel: clo?.knowledgeLevel,
          skillLevel: clo?.skillLevel,
          autonomyLevel: clo?.autonomyLevel,
          piIndicators: clo?.piIndicators,
        }}
        onFinish={submit}
      >
        <Form.Item
          name="cloCode"
          label="Mã CLO"
          rules={[
            ...(clo
              ? [
                  {
                    required: true,
                    whitespace: true,
                    message: CLO_CODE_REQUIRED,
                  },
                ]
              : []),
            { max: CLO_CODE_MAX },
          ]}
          extra={
            clo ? undefined : 'Để trống để hệ thống tự sinh (CLO1, CLO2, ...).'
          }
        >
          <Input
            placeholder={
              clo ? undefined : 'Tự sinh (CLO1, CLO2...) nếu để trống'
            }
          />
        </Form.Item>
        <Form.Item
          name="description"
          label="Mô tả"
          rules={[
            {
              required: true,
              whitespace: true,
              message: CLO_DESCRIPTION_REQUIRED,
            },
            { max: CLO_TEXT_MAX },
          ]}
        >
          <Input.TextArea rows={3} />
        </Form.Item>
        <Form.Item
          name="cognitiveLevel"
          label="Mức nhận thức"
          rules={[{ max: COGNITIVE_LEVEL_MAX }]}
        >
          <AutoComplete options={COGNITIVE_OPTIONS} allowClear />
        </Form.Item>
        <Form.Item
          name="knowledgeLevel"
          label="Kiến thức (cột 2 ĐCCT)"
          rules={[{ max: 120 }]}
        >
          <Input placeholder="VD: a2 Hiểu, a5 Đánh giá" />
        </Form.Item>
        <Form.Item
          name="skillLevel"
          label="Kỹ năng (cột 3 ĐCCT)"
          rules={[{ max: 120 }]}
        >
          <Input placeholder="VD: b2 Vận dụng, b4 Thành thạo" />
        </Form.Item>
        <Form.Item
          name="autonomyLevel"
          label="Mức tự chủ và trách nhiệm (cột 4 ĐCCT)"
          rules={[{ max: 120 }]}
        >
          <Input placeholder="VD: c4 Tổ chức" />
        </Form.Item>
        <Form.Item
          name="piIndicators"
          label="Chỉ số PI thuộc PLO (cột 5 ĐCCT)"
          rules={[{ max: 200 }]}
        >
          <Input placeholder="VD: PI 1.1, PI 2.2" />
        </Form.Item>
      </Form>
    </Modal>
  );
}

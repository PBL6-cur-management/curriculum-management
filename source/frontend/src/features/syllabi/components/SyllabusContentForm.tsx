import { App, Button, Card, Col, Flex, Form, Input, InputNumber, Row } from 'antd';
import { useState } from 'react';
import { RichTextEditor } from '../../../shared/components/rich-text/RichTextEditor';
import {
  applyFieldErrors,
  errorMessage,
} from '../../../shared/forms/applyFieldErrors';
import type {
  Syllabus,
  SyllabusApprovalSigners,
  SyllabusSectionField,
  SyllabusTimeAllocation,
  UpdateSyllabusRequest,
} from '../api/syllabi';
import {
  DEFAULT_ACADEMIC_ETHICS_HTML,
  NOTHING_CHANGED,
  SAVE_SECTIONS,
  SAVED,
  SECTION_LABELS,
} from '../constants/syllabusLabels';
import { useUpdateSyllabus } from '../hooks/useSyllabus';
import type { EditorTabProps } from '../types';
import {
  changedSections,
  SYLLABUS_SECTION_FIELDS,
} from '../utils/syllabusSectionChanges';

type ContentValues = Partial<Record<SyllabusSectionField, string | null>> & {
  timeAllocation?: SyllabusTimeAllocation | null;
  approvalSigners?: SyllabusApprovalSigners | null;
};

const toContentValues = (syllabus: Syllabus): ContentValues => ({
  ...Object.fromEntries(
    SYLLABUS_SECTION_FIELDS.map((field) => [field, syllabus[field]]),
  ),
  timeAllocation: syllabus.timeAllocation ?? {},
  approvalSigners: syllabus.approvalSigners ?? {},
});

const cleanTimeAllocation = (
  value?: SyllabusTimeAllocation | null,
): SyllabusTimeAllocation | null => {
  if (!value) return null;
  const entries = Object.entries(value).filter(
    ([, v]) => typeof v === 'number' && !Number.isNaN(v),
  );
  return entries.length > 0
    ? (Object.fromEntries(entries) as SyllabusTimeAllocation)
    : null;
};

const cleanApprovalSigners = (
  value?: SyllabusApprovalSigners | null,
): SyllabusApprovalSigners | null => {
  if (!value) return null;
  const cleaned: SyllabusApprovalSigners = {};
  if (value.facultyDean?.trim()) cleaned.facultyDean = value.facultyDean.trim();
  if (value.programDirector?.trim())
    cleaned.programDirector = value.programDirector.trim();
  if (value.compiler?.trim()) cleaned.compiler = value.compiler.trim();
  return Object.keys(cleaned).length > 0 ? cleaned : null;
};

// Saves only the sections the user changed (D7). The form keeps its own values after a save: the baseline moves to what the
// server stored, so a refetch caused by another tab (weekly rows, files) never overwrites text the user is still typing.
export function SyllabusContentForm({ courseId, syllabus }: EditorTabProps) {
  const { message } = App.useApp();
  const [form] = Form.useForm<ContentValues>();
  const update = useUpdateSyllabus(courseId);
  const [baseline, setBaseline] = useState(syllabus);

  const save = (values: ContentValues) => {
    const body: UpdateSyllabusRequest = { ...changedSections(baseline, values) };
    const nextTime = cleanTimeAllocation(values.timeAllocation);
    const prevTime = cleanTimeAllocation(baseline.timeAllocation);
    if (JSON.stringify(nextTime) !== JSON.stringify(prevTime)) {
      body.timeAllocation = nextTime;
    }
    const nextSigners = cleanApprovalSigners(values.approvalSigners);
    const prevSigners = cleanApprovalSigners(baseline.approvalSigners);
    if (JSON.stringify(nextSigners) !== JSON.stringify(prevSigners)) {
      body.approvalSigners = nextSigners;
    }
    if (Object.keys(body).length === 0) {
      void message.info(NOTHING_CHANGED);
      return;
    }
    update.mutate(
      { syllabusId: syllabus.id, body },
      {
        onSuccess: (stored) => {
          void message.success(SAVED);
          const sentText = (Object.keys(body) as Array<keyof UpdateSyllabusRequest>).filter(
            (key): key is SyllabusSectionField =>
              key !== 'timeAllocation' && key !== 'approvalSigners',
          );
          const storedValues: ContentValues = {
            ...Object.fromEntries(
              sentText.map((field) => [field, stored[field]]),
            ),
            ...(body.timeAllocation !== undefined
              ? { timeAllocation: stored.timeAllocation ?? {} }
              : {}),
            ...(body.approvalSigners !== undefined
              ? { approvalSigners: stored.approvalSigners ?? {} }
              : {}),
          };
          setBaseline((previous) => ({
            ...previous,
            ...Object.fromEntries(
              sentText.map((field) => [field, stored[field]]),
            ),
            ...(body.timeAllocation !== undefined
              ? { timeAllocation: stored.timeAllocation }
              : {}),
            ...(body.approvalSigners !== undefined
              ? { approvalSigners: stored.approvalSigners }
              : {}),
          }));
          form.setFieldsValue(storedValues);
        },
        onError: (reason) => {
          if (!applyFieldErrors(form, reason))
            void message.error(
              errorMessage(reason, 'Không lưu được đề cương.'),
            );
        },
      },
    );
  };

  return (
    <Form<ContentValues>
      form={form}
      layout="vertical"
      initialValues={toContentValues(syllabus)}
      onFinish={save}
    >
      <Card
        size="small"
        title="4. Phân bố thời gian (số tiết)"
        style={{ marginBottom: 16 }}
      >
        <Row gutter={12}>
          <Col xs={12} md={4}>
            <Form.Item name={['timeAllocation', 'theory']} label="Lý thuyết">
              <InputNumber min={0} max={500} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col xs={12} md={4}>
            <Form.Item name={['timeAllocation', 'pbl']} label="Dự án PBL">
              <InputNumber min={0} max={500} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col xs={12} md={4}>
            <Form.Item
              name={['timeAllocation', 'practice']}
              label="Thực hành/TN"
            >
              <InputNumber min={0} max={500} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col xs={12} md={4}>
            <Form.Item name={['timeAllocation', 'internship']} label="Thực tập">
              <InputNumber min={0} max={500} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col xs={12} md={4}>
            <Form.Item name={['timeAllocation', 'project']} label="Đồ án">
              <InputNumber min={0} max={500} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col xs={12} md={4}>
            <Form.Item name={['timeAllocation', 'selfStudy']} label="Tự học">
              <InputNumber min={0} max={500} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
        </Row>
      </Card>

      {SYLLABUS_SECTION_FIELDS.map((field) => (
        <Form.Item
          key={field}
          name={field}
          label={
            field === 'academicEthics' ? (
              <Flex gap="small" align="center">
                <span>{SECTION_LABELS[field]}</span>
                <Button
                  size="small"
                  type="link"
                  onClick={() =>
                    form.setFieldValue('academicEthics', DEFAULT_ACADEMIC_ETHICS_HTML)
                  }
                >
                  Điền mẫu chuẩn ĐHBK
                </Button>
              </Flex>
            ) : (
              SECTION_LABELS[field]
            )
          }
        >
          <RichTextEditor aria-label={SECTION_LABELS[field]} />
        </Form.Item>
      ))}

      <Card
        size="small"
        title="19. Cấp phê duyệt"
        style={{ marginBottom: 16 }}
      >
        <Row gutter={12}>
          <Col xs={24} md={8}>
            <Form.Item
              name={['approvalSigners', 'facultyDean']}
              label="Trưởng khoa"
            >
              <Input placeholder="VD: PGS.TS. Nguyễn Tấn Khôi" />
            </Form.Item>
          </Col>
          <Col xs={24} md={8}>
            <Form.Item
              name={['approvalSigners', 'programDirector']}
              label="Giám đốc CTĐT"
            >
              <Input placeholder="VD: TS. Nguyễn Văn Hiệu" />
            </Form.Item>
          </Col>
          <Col xs={24} md={8}>
            <Form.Item
              name={['approvalSigners', 'compiler']}
              label="Giảng viên biên soạn"
            >
              <Input placeholder="VD: TS. Lê Thị Mỹ Hạnh" />
            </Form.Item>
          </Col>
        </Row>
      </Card>

      <Flex justify="end">
        <Button type="primary" htmlType="submit" loading={update.isPending}>
          {SAVE_SECTIONS}
        </Button>
      </Flex>
    </Form>
  );
}

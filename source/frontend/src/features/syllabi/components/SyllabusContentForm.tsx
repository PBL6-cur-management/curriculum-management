import {
  App,
  Badge,
  Button,
  Card,
  Col,
  Flex,
  Form,
  Input,
  Row,
  theme,
} from 'antd';
import { useEffect, useState } from 'react';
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

const TIME_ALLOCATION_KEYS = [
  'theory',
  'pbl',
  'practice',
  'internship',
  'project',
  'selfStudy',
] as const satisfies readonly (keyof SyllabusTimeAllocation)[];

const TIME_ALLOCATION_PLACEHOLDER = 'VD: 30 tiết hoặc 2.0 TC (30 tiết)';

const NUMBERED_FIELDS_BEFORE_SIGNERS: readonly SyllabusSectionField[] = [
  'courseDescription',
  'englishDescription',
  'objectives',
  'studentDuties',
  'assessmentMethods',
  'primaryReferences',
  'references',
  'academicEthics',
];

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
  const cleaned: SyllabusTimeAllocation = {};
  for (const key of TIME_ALLOCATION_KEYS) {
    const raw = value[key];
    const text =
      typeof raw === 'string'
        ? raw.trim()
        : typeof raw === 'number' && !Number.isNaN(raw)
          ? String(raw)
          : '';
    if (text) cleaned[key] = text;
  }
  return Object.keys(cleaned).length > 0 ? cleaned : null;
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

const buildDiff = (
  baseline: Syllabus,
  values: ContentValues,
): UpdateSyllabusRequest => {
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
  return body;
};

// Saves only the sections the user changed (D7). The form keeps its own values after a save: the baseline moves to what the
// server stored, so a refetch caused by another tab (weekly rows, files) never overwrites text the user is still typing.
export function SyllabusContentForm({
  courseId,
  syllabus,
  onDirtyChange,
}: EditorTabProps) {
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const [form] = Form.useForm<ContentValues>();
  const update = useUpdateSyllabus(courseId);
  const [baseline, setBaseline] = useState(syllabus);
  const [dirty, setDirty] = useState(false);
  const syncDirty = (values: ContentValues) => {
    const nextDirty = Object.keys(buildDiff(baseline, values)).length > 0;
    setDirty(nextDirty);
    onDirtyChange?.(nextDirty);
  };

  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  const save = (values: ContentValues) => {
    const body = buildDiff(baseline, values);
    if (Object.keys(body).length === 0) {
      void message.info(NOTHING_CHANGED);
      return;
    }
    update.mutate(
      { syllabusId: syllabus.id, body },
      {
        onSuccess: (stored) => {
          void message.success(SAVED);
          const sentText = (
            Object.keys(body) as Array<keyof UpdateSyllabusRequest>
          ).filter(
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
          const nextBaseline: Syllabus = {
            ...baseline,
            ...Object.fromEntries(
              sentText.map((field) => [field, stored[field]]),
            ),
            ...(body.timeAllocation !== undefined
              ? { timeAllocation: stored.timeAllocation }
              : {}),
            ...(body.approvalSigners !== undefined
              ? { approvalSigners: stored.approvalSigners }
              : {}),
          };
          setBaseline(nextBaseline);
          form.setFieldsValue(storedValues);
          const mergedValues: ContentValues = {
            ...form.getFieldsValue(true),
            ...storedValues,
          };
          const nextDirty =
            Object.keys(buildDiff(nextBaseline, mergedValues)).length > 0;
          setDirty(nextDirty);
          onDirtyChange?.(nextDirty);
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

  const renderSectionField = (field: SyllabusSectionField, extra?: string) => (
    <Form.Item
      key={field}
      name={field}
      extra={extra}
      label={
        field === 'academicEthics' ? (
          <Flex gap="small" align="center">
            <span>{SECTION_LABELS[field]}</span>
            <Button
              size="small"
              type="link"
              onClick={() => {
                form.setFieldValue(
                  'academicEthics',
                  DEFAULT_ACADEMIC_ETHICS_HTML,
                );
                syncDirty(form.getFieldsValue(true));
              }}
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
  );

  return (
    <Form<ContentValues>
      form={form}
      layout="vertical"
      initialValues={toContentValues(syllabus)}
      onValuesChange={(_, allValues) => syncDirty(allValues)}
      onFinish={save}
    >
      <Card
        size="small"
        title="4. Phân bố thời gian"
        style={{ marginBottom: 16 }}
      >
        <Row gutter={12}>
          <Col xs={24} sm={12} md={8}>
            <Form.Item name={['timeAllocation', 'theory']} label="Lý thuyết">
              <Input placeholder={TIME_ALLOCATION_PLACEHOLDER} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12} md={8}>
            <Form.Item name={['timeAllocation', 'pbl']} label="Dự án PBL">
              <Input placeholder={TIME_ALLOCATION_PLACEHOLDER} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12} md={8}>
            <Form.Item
              name={['timeAllocation', 'practice']}
              label="Thực hành/Thí nghiệm"
            >
              <Input placeholder={TIME_ALLOCATION_PLACEHOLDER} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12} md={8}>
            <Form.Item name={['timeAllocation', 'internship']} label="Thực tập">
              <Input placeholder={TIME_ALLOCATION_PLACEHOLDER} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12} md={8}>
            <Form.Item name={['timeAllocation', 'project']} label="Đồ án">
              <Input placeholder={TIME_ALLOCATION_PLACEHOLDER} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12} md={8}>
            <Form.Item name={['timeAllocation', 'selfStudy']} label="Tự học">
              <Input placeholder={TIME_ALLOCATION_PLACEHOLDER} />
            </Form.Item>
          </Col>
        </Row>
      </Card>

      {NUMBERED_FIELDS_BEFORE_SIGNERS.map((field) => renderSectionField(field))}

      <Card size="small" title="19. Cấp phê duyệt" style={{ marginBottom: 16 }}>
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

      {renderSectionField('otherContent')}
      {renderSectionField(
        'teachingMethods',
        'Trường tùy chọn kế thừa từ mẫu cũ; theo Mẫu ĐCCT 2026, hoạt động dạy và học được khai báo theo tuần tại mục 15.',
      )}

      <Flex
        justify="space-between"
        align="center"
        gap="small"
        wrap
        style={{
          position: 'sticky',
          bottom: 0,
          zIndex: 10,
          background: token.colorBgContainer,
          borderTop: `1px solid ${token.colorBorderSecondary}`,
          padding: '12px 16px',
        }}
      >
        <span role="status">
          {dirty && <Badge status="warning" text="Có thay đổi chưa lưu" />}
        </span>
        <Button type="primary" htmlType="submit" loading={update.isPending}>
          {SAVE_SECTIONS}
        </Button>
      </Flex>
    </Form>
  );
}

import {
  App,
  Card,
  Collapse,
  Descriptions,
  Flex,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { RichTextView } from '../../../shared/components/rich-text/RichTextView';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import type {
  AttachmentRules,
  CourseSyllabus,
  Syllabus,
  SyllabusCourse,
  SyllabusSectionField,
} from '../api/syllabi';
import {
  ATTACHMENTS_SECTION_LABEL,
  CLO_SECTION_LABEL,
  EMPTY_SECTION,
  NOT_TRANSLATED,
  REQUEST_COPY_TAB_LABEL,
  SECTION_LABELS,
  WEEKLY_SECTION_LABEL,
  type SyllabusLanguage,
} from '../constants/syllabusLabels';
import { useDeleteAttachment } from '../hooks/useSyllabus';
import { formatDate, formatDateTime } from '../utils/formatDateTime';
import { translated } from '../utils/syllabusLanguage';
import { AttachmentList } from './AttachmentList';
import { AttachmentUploader } from './AttachmentUploader';
import { CloView } from './CloView';
import { GradeFormulaView } from './GradeFormulaView';
import { WeeklyContentView } from './WeeklyContentView';
import { SyllabusCloPloMatrixSection } from './SyllabusCloPloMatrixSection';

interface SyllabusSectionsProps {
  syllabus: Syllabus;
  course?: SyllabusCourse;
  programsUsing?: CourseSyllabus['programsUsing'];
  language: SyllabusLanguage;
  embedded?: boolean;
  // Set when the caller may add files (signed files on published revisions, or attachments on a CR working copy).
  attachTo?: {
    courseId: string;
    attachmentRules: AttachmentRules;
    allowDelete?: boolean;
  };
}

interface SectionProps {
  title: string;
  children: React.ReactNode;
  untranslated?: boolean;
}

function Section({ title, children, untranslated = false }: SectionProps) {
  return (
    <section>
      <Space>
        <Typography.Title level={5}>{title}</Typography.Title>
        {untranslated && <Tag>{NOT_TRANSLATED}</Tag>}
      </Space>
      {children}
    </section>
  );
}

const TIME_ALLOCATION_LABELS: Array<
  [keyof NonNullable<Syllabus['timeAllocation']>, string]
> = [
  ['theory', 'Lý thuyết'],
  ['pbl', 'Dự án PBL'],
  ['practice', 'Thực hành/Thí nghiệm'],
  ['internship', 'Thực tập'],
  ['project', 'Đồ án'],
  ['selfStudy', 'Tự học'],
];

const formatTimeAllocationValue = (value: string | number): string => {
  const text = String(value).trim();
  return /^\d+(?:[.,]\d+)?$/.test(text) ? `${text} tiết` : text;
};

const hasVisibleRichText = (html: string | null | undefined): boolean =>
  Boolean(html && html.replace(/<[^>]*>/g, '').trim() !== '');

// The course name, the description and each CLO have an English field (FR-48); the other sections show Vietnamese in both modes.
export function SyllabusSections({
  syllabus,
  course,
  programsUsing = [],
  language,
  embedded = false,
  attachTo,
}: SyllabusSectionsProps) {
  const { message } = App.useApp();
  const removeAttachment = useDeleteAttachment(attachTo?.courseId ?? '');
  const description = translated(
    language,
    syllabus.courseDescription,
    syllabus.englishDescription,
  );
  const plain = (field: SyllabusSectionField) => (
    <Section title={SECTION_LABELS[field]}>
      <RichTextView html={syllabus[field]} emptyText={EMPTY_SECTION} />
    </Section>
  );
  const timeEntries = TIME_ALLOCATION_LABELS.filter(([key]) => {
    const val = syllabus.timeAllocation?.[key];
    return val !== undefined && val !== null && String(val).trim() !== '';
  });
  const signers = syllabus.approvalSigners;
  const courseOverviewTitle =
    'Thông tin chung học phần (Mục 1 – 8 theo Mẫu ĐCCT 2026)';
  const courseOverview = course && (
    <Descriptions bordered size="small" column={{ xs: 1, md: 2 }}>
      <Descriptions.Item label="1. Mã học phần">
        {course.courseCode}
      </Descriptions.Item>
      <Descriptions.Item label="2. Ký hiệu học phần">
        {course.courseSymbol ?? '—'}
      </Descriptions.Item>
      <Descriptions.Item label="3. Số tín chỉ" span={2}>
        {course.credits} TC
      </Descriptions.Item>
      <Descriptions.Item label="4. Phân bố thời gian" span={2}>
        {timeEntries.length > 0 ? (
          <Space wrap size="small">
            {timeEntries.map(([key, label]) => (
              <Tag key={key}>
                {label}:{' '}
                {formatTimeAllocationValue(syllabus.timeAllocation![key]!)}
              </Tag>
            ))}
          </Space>
        ) : (
          <Typography.Text type="secondary">
            Chưa khai báo phân bố thời gian
          </Typography.Text>
        )}
      </Descriptions.Item>
      <Descriptions.Item label="5. Giảng viên phụ trách chính">
        {course.primaryLecturerName ?? 'Chưa gán'}
      </Descriptions.Item>
      <Descriptions.Item label="Giảng viên cùng giảng dạy">
        {course.coLecturerNames.length > 0
          ? course.coLecturerNames.join(', ')
          : '—'}
      </Descriptions.Item>
      <Descriptions.Item label="Nhóm chuyên môn phụ trách">
        {course.ownerGroupName ?? '—'}
      </Descriptions.Item>
      <Descriptions.Item label="Khoa phụ trách">
        {course.ownerFacultyName ?? '—'}
      </Descriptions.Item>
      <Descriptions.Item label="6. Điều kiện tham gia học phần" span={2}>
        <Flex vertical gap="small">
          <Typography.Text>
            Tiên quyết: {course.prerequisites?.join(', ') || 'Không có'}
          </Typography.Text>
          <Typography.Text>
            Học trước: {course.priorCourses?.join(', ') || 'Không có'}
          </Typography.Text>
          <Typography.Text>
            Song hành: {course.corequisites?.join(', ') || 'Không có'}
          </Typography.Text>
        </Flex>
      </Descriptions.Item>
      <Descriptions.Item label="7. Loại học phần" span={2}>
        {programsUsing.some((program) => program.isElective === true)
          ? programsUsing.some((program) => program.isElective === false)
            ? 'Bắt buộc / Tự chọn (tùy CTĐT)'
            : programsUsing.every((program) => program.isElective === true)
              ? 'Tự chọn'
              : 'Chưa xác định loại học phần theo CTĐT.'
          : programsUsing.length > 0 &&
              programsUsing.every((program) => program.isElective === false)
            ? 'Bắt buộc'
            : 'Chưa xác định loại học phần theo CTĐT.'}
      </Descriptions.Item>
      <Descriptions.Item label="8. Thuộc khối kiến thức" span={2}>
        {course.knowledgeBlockName ? (
          <Tag color="blue">{course.knowledgeBlockName}</Tag>
        ) : (
          'Chưa phân khối'
        )}
      </Descriptions.Item>
    </Descriptions>
  );
  return (
    <Flex vertical gap="middle">
      <Typography.Text type="secondary">
        {syllabus.revisionNumber !== null
          ? `Bản số ${syllabus.revisionNumber}`
          : REQUEST_COPY_TAB_LABEL}
        {` · Cập nhật lúc ${formatDateTime(syllabus.updatedAt)}`}
        {syllabus.publishedAt &&
          ` · Ban hành ngày ${formatDate(syllabus.publishedAt)}`}
        {syllabus.effectiveSemester &&
          ` · Học kỳ hiệu lực: ${syllabus.effectiveSemester.semesterCode}`}
        {syllabus.documentNumber &&
          ` · Văn bản phê duyệt: ${syllabus.documentNumber}`}
        {syllabus.signedDate &&
          ` · Ngày phê duyệt: ${formatDate(syllabus.signedDate)}`}
      </Typography.Text>

      {course &&
        (embedded ? (
          <Collapse
            size="small"
            items={[
              {
                key: 'course-overview',
                label: courseOverviewTitle,
                children: courseOverview,
              },
            ]}
          />
        ) : (
          <Card size="small" title={courseOverviewTitle}>
            {courseOverview}
          </Card>
        ))}

      <Section
        title={SECTION_LABELS.courseDescription}
        untranslated={description.missing}
      >
        <RichTextView html={description.text} emptyText={EMPTY_SECTION} />
      </Section>
      {plain('objectives')}
      <Section title={CLO_SECTION_LABEL}>
        <CloView clos={syllabus.clos} language={language} />
      </Section>
      <Section title="12. Mối liên hệ của CĐR học phần (CLOs) đến CĐR Chương trình đào tạo (PLOs)">
        <SyllabusCloPloMatrixSection
          syllabus={syllabus}
          programsUsing={programsUsing}
        />
      </Section>
      {plain('studentDuties')}
      <Section title="14. Đánh giá học phần">
        <Flex vertical gap="small">
          {syllabus.assessmentMethods && (
            <RichTextView
              html={syllabus.assessmentMethods}
              emptyText={EMPTY_SECTION}
            />
          )}
          <GradeFormulaView syllabus={syllabus} />
        </Flex>
      </Section>
      <Section title={WEEKLY_SECTION_LABEL}>
        <WeeklyContentView
          weeks={syllabus.weeklyContents}
          clos={syllabus.clos}
        />
      </Section>
      {hasVisibleRichText(syllabus.teachingMethods) && plain('teachingMethods')}
      <Section title="16. Tài liệu học tập">
        <Flex vertical gap="small">
          <div>
            <Typography.Text strong>
              {SECTION_LABELS.primaryReferences}
            </Typography.Text>
            <RichTextView
              html={syllabus.primaryReferences}
              emptyText={EMPTY_SECTION}
            />
          </div>
          <div>
            <Typography.Text strong>
              {SECTION_LABELS.references}
            </Typography.Text>
            <RichTextView
              html={syllabus.references}
              emptyText={EMPTY_SECTION}
            />
          </div>
        </Flex>
      </Section>
      {plain('academicEthics')}
      <Section title="18. Ngày phê duyệt">
        <Typography.Text>
          {syllabus.signedDate
            ? formatDate(syllabus.signedDate)
            : 'Chưa có ngày phê duyệt'}
        </Typography.Text>
      </Section>
      <Section title="19. Cấp phê duyệt">
        <Table
          size="small"
          pagination={false}
          bordered
          rowKey="key"
          dataSource={[
            {
              key: 'signers',
              dean: signers?.facultyDean || '—',
              programDirector: signers?.programDirector || '—',
              compiler: signers?.compiler || '—',
            },
          ]}
          columns={[
            { title: 'Trưởng khoa', dataIndex: 'dean', align: 'center' },
            {
              title: 'Giám đốc CTĐT',
              dataIndex: 'programDirector',
              align: 'center',
            },
            {
              title: 'Giảng viên biên soạn',
              dataIndex: 'compiler',
              align: 'center',
            },
          ]}
        />
      </Section>
      {plain('otherContent')}
      <Section title={ATTACHMENTS_SECTION_LABEL}>
        <Flex vertical gap="small">
          {attachTo && (
            <AttachmentUploader
              courseId={attachTo.courseId}
              syllabusId={syllabus.id}
              attachmentRules={attachTo.attachmentRules}
            />
          )}
          <AttachmentList
            attachments={syllabus.attachments}
            onDelete={
              attachTo?.allowDelete
                ? (attachment) =>
                    removeAttachment.mutate(attachment.id, {
                      onError: (reason) =>
                        void message.error(
                          errorMessage(reason, 'Không gỡ được tệp.'),
                        ),
                    })
                : undefined
            }
          />
        </Flex>
      </Section>
    </Flex>
  );
}

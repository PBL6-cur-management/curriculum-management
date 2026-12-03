import { Alert, Flex, List, Table, Tag, Typography } from 'antd';
import type {
  FinalApprovalProgram,
  FinalApprovalPreview as Preview,
} from '../api/changeRequests';
import { FINAL_KIND_LABELS, STALE_NOTE } from '../constants/approvalLabels';

interface FinalApprovalPreviewProps {
  preview: Preview;
}

const CONDITION_LABELS: Record<string, string> = {
  COURSE_DESCRIPTION_EMPTY: 'chưa có mô tả học phần',
  OBJECTIVES_EMPTY: 'chưa có mục tiêu học phần',
  ASSESSMENT_FORMULA_EMPTY: 'chưa khai báo công thức điểm',
  ASSESSMENT_WEIGHT_TOTAL_INVALID: 'tổng trọng số phải bằng 100%',
  ASSESSMENT_COMPONENT_INVALID: 'có thành phần đánh giá chưa hợp lệ',
  ASSESSMENT_CONDITION_THRESHOLD_REQUIRED:
    'thành phần điều kiện chưa có ngưỡng',
  ASSESSMENT_CLO_UNCOVERED: 'còn CLO chưa được đánh giá',
};
const SYLLABUS_ISSUE_LABELS: Record<
  FinalApprovalProgram['syllabusIssues'][number]['code'],
  string
> = {
  MISSING_SYLLABUS: 'Chưa có đề cương',
  SYLLABUS_INCOMPLETE: 'Đề cương chưa đủ điều kiện ban hành',
};

function syllabusIssueText(
  issue: FinalApprovalProgram['syllabusIssues'][number],
) {
  const details = issue.details
    .map((code) => CONDITION_LABELS[code] ?? code)
    .join('; ');
  return `${issue.courseCode}: ${SYLLABUS_ISSUE_LABELS[issue.code]}${details && ` — ${details}`}`;
}

// MH-43 preview: what the approval will do, program by program. Advisory; the approval recomputes it all.
export function FinalApprovalPreview({ preview }: FinalApprovalPreviewProps) {
  const totalPrograms = preview.affectedPrograms.length;
  const passedPrograms = preview.affectedPrograms.filter(
    (program) =>
      !program.consistencyIssues.some((issue) => issue.severity === 'ERROR') &&
      program.syllabusIssues.length === 0,
  ).length;
  return (
    <Flex vertical gap="middle">
      <Alert type="info" showIcon title={FINAL_KIND_LABELS[preview.kind]} />
      {preview.stale && <Alert type="error" showIcon title={STALE_NOTE} />}
      {preview.copyIssues.length > 0 && (
        <Alert
          type="warning"
          showIcon
          title="Cảnh báo đề cương được đề xuất (không chặn ban hành)"
          description={preview.copyIssues
            .map((code) => CONDITION_LABELS[code] ?? code)
            .join('; ')}
        />
      )}
      {totalPrograms > 0 && (
        <Flex vertical gap="small">
          <Typography.Text strong>
            {totalPrograms} CTĐT bị ảnh hưởng · {passedPrograms}/{totalPrograms}{' '}
            đạt kiểm tra nhất quán
          </Typography.Text>
          <Table<FinalApprovalProgram>
          rowKey="programId"
          size="small"
          pagination={false}
          dataSource={preview.affectedPrograms}
          columns={[
            { title: 'Chương trình', dataIndex: 'programCode' },
            {
              title: 'Phiên bản hiện tại',
              dataIndex: 'baseVersionNumber',
              render: (value: string | null) => value ?? '—',
            },
            { title: 'Số phiên bản mới', dataIndex: 'nextVersionNumber' },
            {
              title: 'Liên kết CLO–PLO sẽ mất',
              dataIndex: 'droppedCloLinks',
            },
            {
              title: 'Kiểm tra trước ban hành',
              key: 'issues',
              render: (_: unknown, program) => {
                const errors = program.consistencyIssues.filter(
                  (issue) => issue.severity === 'ERROR',
                );
                if (errors.length === 0 && program.syllabusIssues.length === 0)
                  return <Tag color="success">Đạt</Tag>;
                return (
                  <Flex vertical align="start" gap="small">
                    <Tag color="warning">Cảnh báo (không chặn)</Tag>
                    <List
                      size="small"
                      dataSource={[
                        ...errors.map((issue) => issue.message),
                        ...program.syllabusIssues.map(syllabusIssueText),
                      ]}
                      renderItem={(text) => <List.Item>{text}</List.Item>}
                    />
                  </Flex>
                );
              },
            },
          ]}
        />
        </Flex>
      )}
      {preview.authoredLabels.length > 0 && (
        <List
          size="small"
          bordered
          header="Thay đổi sẽ áp dụng"
          dataSource={preview.authoredLabels}
          renderItem={(label) => <List.Item>{label}</List.Item>}
        />
      )}
    </Flex>
  );
}

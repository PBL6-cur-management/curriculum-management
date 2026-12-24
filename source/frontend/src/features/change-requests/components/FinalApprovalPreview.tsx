import { Alert, Button, Flex, List, Modal, Table, Tag, Typography } from 'antd';
import { useState } from 'react';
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
  const [detailId, setDetailId] = useState<string | null>(null);
  const detail = preview.affectedPrograms.find((p) => p.programId === detailId);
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
            {totalPrograms} CTĐT bị ảnh hưởng ({passedPrograms}/{totalPrograms}{' '}
            đạt đủ kiểm tra)
          </Typography.Text>
          <Table<FinalApprovalProgram>
            rowKey="programId"
            size="small"
            pagination={
              totalPrograms > 10
                ? { pageSize: 10, showSizeChanger: false }
                : false
            }
            scroll={{ x: 810 }}
            dataSource={preview.affectedPrograms}
            columns={[
              { title: 'Chương trình', dataIndex: 'programCode' },
              {
                title: 'Phiên bản hiện tại',
                dataIndex: 'baseVersionNumber',
                render: (value: string | null) => value ?? '—',
              },
              { title: 'Phiên bản mới', dataIndex: 'nextVersionNumber' },
              {
                title: 'Liên kết CLO–PLO bị ảnh hưởng',
                dataIndex: 'droppedCloLinks',
              },
              {
                title: 'Kiểm tra trước ban hành',
                key: 'issues',
                render: (_: unknown, program) => {
                  const count =
                    program.consistencyIssues.length +
                    program.syllabusIssues.length;
                  if (!count) return <Tag color="success">Đạt</Tag>;
                  const passed =
                    !program.consistencyIssues.some(
                      (issue) => issue.severity === 'ERROR',
                    ) && !program.syllabusIssues.length;
                  return (
                    <Flex align="center" wrap gap={4}>
                      <Tag color={passed ? 'blue' : 'warning'}>
                        {passed ? 'Đạt, có lưu ý' : 'Cảnh báo (không chặn)'}
                      </Tag>
                      <Button
                        type="link"
                        size="small"
                        aria-label={`Xem ${count} mục của ${program.programCode}`}
                        onClick={() => setDetailId(program.programId)}
                      >
                        Xem {count} mục
                      </Button>
                    </Flex>
                  );
                },
              },
            ]}
          />
        </Flex>
      )}
      {detail && (
        <Modal
          open
          title={`Kiểm tra trước ban hành · ${detail.programCode}`}
          footer={null}
          onCancel={() => setDetailId(null)}
          styles={{ body: { maxHeight: '60vh', overflowY: 'auto' } }}
        >
          <ul>
            {detail.consistencyIssues.map((issue, index) => (
              <li key={`check-${index}`}>{issue.message}</li>
            ))}
            {detail.syllabusIssues.map((issue, index) => (
              <li key={`syllabus-${index}`}>{syllabusIssueText(issue)}</li>
            ))}
          </ul>
        </Modal>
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

export interface AssignmentPair {
  programId: string;
  programCode: string;
  cohortId: string;
  cohortCode: string;
}

interface AssignmentSummaryProps {
  pairs: AssignmentPair[];
  skipped: string[];
  semesterCode?: string;
  replacing: boolean;
}

export const RESTORE_INSTRUCTIONS =
  'Để khôi phục lịch cũ, trước tiên hãy vô hiệu hóa dòng mới ở cùng học kỳ, sau đó khôi phục dòng cũ.';

export function AssignmentSummary({
  pairs,
  skipped,
  semesterCode,
  replacing,
}: AssignmentSummaryProps) {
  return (
    <div aria-live="polite">
      <Typography.Paragraph strong>
        {!pairs.length
          ? 'Chỉ ban hành phiên bản mới, chưa gán khóa tuyển sinh.'
          : `Học kỳ ${semesterCode ?? 'chưa chọn'} · ${pairs.length} cặp CTĐT – khóa sẽ áp dụng`}
      </Typography.Paragraph>
      {pairs.length > 0 && (
        <ul style={{ maxHeight: 200, overflowY: 'auto' }}>
          {pairs.map((pair) => (
            <li key={`${pair.programId}:${pair.cohortId}`}>
              {pair.programCode} – {pair.cohortCode}
            </li>
          ))}
        </ul>
      )}
      {skipped.length > 0 && (
        <Typography.Paragraph type="warning">
          Bỏ qua {skipped.join(', ')} vì chưa có lịch áp dụng cho CTĐT nào bị
          ảnh hưởng tính đến học kỳ này.
        </Typography.Paragraph>
      )}
      {replacing && (
        <Typography.Paragraph>{RESTORE_INSTRUCTIONS}</Typography.Paragraph>
      )}
    </div>
  );
}

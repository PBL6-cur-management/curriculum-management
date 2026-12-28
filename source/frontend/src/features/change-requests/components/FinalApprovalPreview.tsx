import { Alert, Button, Flex, Modal, Tag, Typography } from 'antd';
import { ImpactTable } from '../../../shared/releases/ImpactTable';
import type { Semester } from '../../../shared/releases/semesters';
import {
  useSemesterDetail,
  useCohortVersions,
} from '../../releases/hooks/useReleases';
import { DroppedCloLinks } from './DroppedCloLinks';
import { useState } from 'react';
import type {
  FinalApprovalProgram,
  FinalApprovalPreview as Preview,
} from '../api/changeRequests';
import {
  COURSE_CHANGE_NOTICE,
  COURSE_CHANGE_TYPES,
} from '../constants/courseChangeNotice';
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
  const kindLabel = COURSE_CHANGE_TYPES.includes(preview.requestType)
    ? COURSE_CHANGE_NOTICE
    : preview.kind === 'AUTHORED' && totalPrograms === 0
      ? FINAL_KIND_LABELS.AUTHORED_NO_PROGRAMS
      : FINAL_KIND_LABELS[preview.kind];
  return (
    <Flex vertical gap="middle">
      <Alert type="info" showIcon title={kindLabel} />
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
          <ImpactTable
            label="Tìm CTĐT cần kiểm tra"
            rowKey="programId"
            width={810}
            searchText={(row) => row.programCode}
            rows={preview.affectedPrograms}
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
          centered
          width={680}
          title={`Kiểm tra trước ban hành · ${detail.programCode}`}
          footer={null}
          onCancel={() => setDetailId(null)}
          styles={{ body: { maxHeight: '65vh', overflowY: 'auto', paddingRight: 4 } }}
        >
          <ImpactTable
            label="Tìm nội dung cần kiểm tra"
            rows={[
              ...detail.consistencyIssues.map((issue) => issue.message),
              ...detail.syllabusIssues.map(syllabusIssueText),
            ].map((message, id) => ({ message, id }))}
            rowKey="id"
            searchText={(row) => row.message}
            columns={[{ title: 'Nội dung cần kiểm tra', dataIndex: 'message' }]}
          />
        </Modal>
      )}
      {preview.authoredLabels.length > 0 && (
        <ImpactTable
          label="Tìm thay đổi"
          rows={preview.authoredLabels.map((label, id) => ({ label, id }))}
          rowKey="id"
          searchText={(row) => row.label}
          columns={[{ title: 'Thay đổi sẽ áp dụng', dataIndex: 'label' }]}
        />
      )}
    </Flex>
  );
}

interface AssignmentPair {
  previousId?: string;
  programId: string;
  cohortId: string;
  cohortCode: string;
}

type AssignmentStart = NonNullable<Preview['assignmentStarts']>[number];
interface CohortTagsProps {
  programId: string;
  cohorts: (AssignmentPair & { conflicts: AssignmentStart[] })[];
  oldVersions: Map<string, string | null>;
  semesterCodes: Map<string, string>;
  loading: boolean;
  replacing: boolean;
}

// Semester details cover a limited cohort window. Look up missing conflicts
// only for programs on the visible page, using the exact assignment ID.
function CohortTags({
  programId,
  cohorts,
  oldVersions,
  semesterCodes,
  loading,
  replacing,
}: CohortTagsProps) {
  const missing = cohorts.some((pair) =>
    pair.conflicts.some((row) => !oldVersions.get(row.assignmentId)),
  );
  const schedule = useCohortVersions(!loading && missing ? programId : '');
  return (
    <Flex wrap gap={4}>
      {cohorts.map(({ cohortId, cohortCode, previousId, conflicts }) => {
        const previous = previousId && oldVersions.get(previousId);
        if (!conflicts.length)
          return (
            <Tag key={cohortId} color="blue">
              {cohortCode}
              {previous && ` · từ v${previous}`}
            </Tag>
          );
        return conflicts.map((conflict) => {
          const fallback = schedule.data?.assignments.find(
            (row) =>
              row.id === conflict.assignmentId &&
              !row.disabledAt &&
              row.cohort.id === cohortId,
          );
          const old =
            oldVersions.get(conflict.assignmentId) ??
            fallback?.version.versionNumber;
          const semester =
            semesterCodes.get(conflict.fromSemesterId) ??
            fallback?.fromSemester.semesterCode;
          return (
            <Tag
              key={conflict.assignmentId}
              color={replacing ? 'red' : 'orange'}
              style={{ whiteSpace: 'normal' }}
            >
              <strong>
                {cohortCode} · {replacing ? 'Đổi sang bản mới' : 'Đang học'}
              </strong>{' '}
              {old
                ? `v${old}`
                : loading || schedule.isFetching
                  ? 'Đang tra cứu…'
                  : 'bản cũ'}{' '}
              ({semester ? `từ HK ${semester}` : `từ ${conflict.startDate}`})
            </Tag>
          );
        });
      })}
    </Flex>
  );
}

interface AssignmentSummaryProps {
  requestId: string;
  affectedPrograms: FinalApprovalProgram[];
  pairs: AssignmentPair[];
  conflicts: NonNullable<Preview['assignmentStarts']>;
  skipped: string[];
  effectiveSemester: Semester;
  semesters: Semester[];
  semesterStarted: boolean;
  canAllowPast: boolean;
  replacing: boolean;
  showRiskNote?: boolean;
}

export const RESTORE_INSTRUCTIONS =
  'Để khôi phục lịch cũ, trước tiên hãy vô hiệu hóa dòng mới ở cùng học kỳ, sau đó khôi phục dòng cũ.';

export function AssignmentSummary({
  requestId,
  affectedPrograms,
  pairs,
  conflicts,
  skipped,
  effectiveSemester,
  semesters,
  semesterStarted,
  canAllowPast,
  replacing,
  showRiskNote = false,
}: AssignmentSummaryProps) {
  const [detailId, setDetailId] = useState<string>();
  const detailProgram = affectedPrograms.find(
    (row) => row.programId === detailId && row.droppedCloLinks > 0,
  );
  const { semesterCode, startDate } = effectiveSemester;
  // The program's base version may differ from the cohort's actual assignment.
  const detail = useSemesterDetail(pairs.length ? effectiveSemester.id : '');
  const oldVersions = new Map(
    detail.data?.cohortAssignments.map((row) => [row.id, row.versionNumber]),
  );
  const semesterCodes = new Map(
    semesters.map((row) => [row.id, row.semesterCode]),
  );
  semesterCodes.set(effectiveSemester.id, semesterCode);
  const byPair = new Map<string, AssignmentStart[]>();
  for (const row of conflicts) {
    const key = `${row.programId}:${row.cohortId}`;
    const group = byPair.get(key) ?? [];
    group.push(row);
    byPair.set(key, group);
  }
  const byProgram = new Map<string, AssignmentPair[]>();
  for (const pair of pairs) {
    const group = byProgram.get(pair.programId) ?? [];
    group.push(pair);
    byProgram.set(pair.programId, group);
  }
  const rows = affectedPrograms.map((program) => {
    const cohorts = (byProgram.get(program.programId) ?? []).map((pair) => ({
      ...pair,
      conflicts: byPair.get(`${pair.programId}:${pair.cohortId}`) ?? [],
    }));
    return {
      ...program,
      cohorts,
      count: cohorts.reduce((sum, row) => sum + row.conflicts.length, 0),
    };
  });
  const dropped = rows.reduce((sum, row) => sum + row.droppedCloLinks, 0);
  const immediate = semesterStarted && canAllowPast;
  return (
    <Flex vertical gap={12} style={{ marginBottom: 16 }}>
      <Flex wrap gap={6} aria-live="polite">
        <Tag color="blue">
          <strong>{rows.length} CTĐT nâng phiên bản</strong>
        </Tag>
        <Tag color={pairs.length ? 'green' : 'default'}>
          <strong>
            {pairs.length
              ? `${pairs.length} cặp CTĐT – Khóa áp dụng`
              : 'Chỉ ban hành phiên bản, chưa gán khóa'}
          </strong>
        </Tag>
        {conflicts.length > 0 && (
          <Tag color={replacing ? 'red' : 'orange'}>
            <strong>
              {conflicts.length}{' '}
              {replacing
                ? 'lịch cũ sẽ được thay thế'
                : `khóa đang học bản cũ ở HK ${semesterCode}`}
            </strong>
          </Tag>
        )}
        {skipped.length > 0 && (
          <Tag color="gold">
            {skipped.length} khóa bỏ qua (không học CTĐT ảnh hưởng)
          </Tag>
        )}
        <Tag color={semesterStarted ? 'red' : 'gold'}>
          <strong>
            {semesterStarted
              ? immediate
                ? 'Hiệu lực NGAY LẬP TỨC'
                : 'Không thể áp dụng kỳ đã bắt đầu'
              : `Chờ hiệu lực từ HK ${semesterCode}`}
          </strong>
        </Tag>
      </Flex>
      {rows.length > 0 && (
        <ImpactTable
          label="Tìm theo mã CTĐT hoặc khóa áp dụng"
          width={640}
          rowKey="programId"
          rows={rows}
          searchText={(row) =>
            [row.programCode, ...row.cohorts.map((c) => c.cohortCode)].join(' ')
          }
          columns={[
            {
              title: 'Chương trình đào tạo',
              width: '19%',
              render: (_, row) => <strong>{row.programCode}</strong>,
            },
            {
              title: 'Phiên bản',
              width: '21%',
              render: (_, row) => (
                <Flex align="center" wrap gap={4}>
                  <Tag>{row.baseVersionNumber ?? 'Nháp'}</Tag>→
                  <Tag color="blue">
                    <strong>{row.nextVersionNumber}</strong>
                  </Tag>
                </Flex>
              ),
            },
            {
              title: `Khóa áp dụng (từ HK ${semesterCode})`,
              width: '32%',
              render: (_, row) =>
                row.cohorts.length ? (
                  <CohortTags
                    programId={row.programId}
                    cohorts={row.cohorts}
                    oldVersions={oldVersions}
                    semesterCodes={semesterCodes}
                    loading={detail.isFetching}
                    replacing={replacing}
                  />
                ) : (
                  <Typography.Text type="secondary">
                    Không gán khóa
                  </Typography.Text>
                ),
            },
            {
              title: 'Tác động & Lưu ý',
              render: (_, row) => (
                <Flex vertical gap={4}>
                  {row.cohorts.some((pair) => !pair.conflicts.length) && (
                    <Typography.Text strong>
                      Gán mới từ HK {semesterCode}
                    </Typography.Text>
                  )}
                  {row.count > 0 && (
                    <Typography.Text strong type="warning">
                      {replacing
                        ? `Thay lịch cũ bằng v${row.nextVersionNumber} từ HK ${semesterCode}`
                        : `Đang gán bản cũ tại HK ${semesterCode} — cần tick xác nhận thay thế bên dưới`}
                    </Typography.Text>
                  )}
                  {!row.cohorts.length && (
                    <Typography.Text type="secondary">
                      Chỉ ban hành
                    </Typography.Text>
                  )}
                  {row.droppedCloLinks > 0 && (
                    <Flex vertical align="start">
                      <Typography.Text strong type="danger">
                        Mất {row.droppedCloLinks} liên kết CLO–PLO
                      </Typography.Text>
                      <Button
                        size="small"
                        type="link"
                        aria-label={`Xem liên kết sẽ mất của ${row.programCode}`}
                        onClick={() => setDetailId(row.programId)}
                      >
                        Xem liên kết
                      </Button>
                    </Flex>
                  )}
                </Flex>
              ),
            },
          ]}
        />
      )}
      {detailProgram && (
        <DroppedCloLinks
          requestId={requestId}
          program={detailProgram}
          onClose={() => setDetailId(undefined)}
        />
      )}
      {skipped.length > 0 && (
        <Alert
          type="warning"
          showIcon
          title={
            skipped.length <= 5
              ? `Bỏ qua ${skipped.join(', ')}`
              : `Bỏ qua ${skipped.length} khóa`
          }
          description={
            <>
              Các khóa này chưa có lịch theo học CTĐT nào bị ảnh hưởng tính đến
              học kỳ {semesterCode}.
              {skipped.length > 5 && (
                <ImpactTable
                  label="Tìm khóa bỏ qua"
                  rowKey="code"
                  rows={skipped.map((code) => ({ code }))}
                  searchText={(row) => row.code}
                  columns={[{ title: 'Khóa bỏ qua', dataIndex: 'code' }]}
                />
              )}
            </>
          }
        />
      )}
      {showRiskNote && (
        <Alert
          showIcon
          type={semesterStarted || replacing || dropped > 0 ? 'warning' : 'info'}
          title={<strong>Tác động và rủi ro</strong>}
          description={
            <Flex vertical gap={4}>
              <span>
                {semesterStarted ? (
                  immediate ? (
                    <strong>
                      Hiệu lực NGAY LẬP TỨC. Kết quả tra cứu từ HK{' '}
                      {semesterCode} có thể thay đổi.
                    </strong>
                  ) : (
                    <strong>Hãy chọn học kỳ chưa bắt đầu.</strong>
                  )
                ) : (
                  <>
                    <strong>Chờ hiệu lực.</strong> Bản hiện tại giữ nguyên tới
                    ngày khai giảng {startDate}.
                  </>
                )}
              </span>
              <span>
                <strong>Không thể xóa sau khi ban hành.</strong> Có thể{' '}
                <strong>Đính chính</strong> hoặc{' '}
                <strong>Đổi học kỳ hiệu lực</strong> khi bản mới còn đang chờ.
              </span>
              {replacing && (
                <span>
                  <strong>
                    {conflicts.length} lịch cũ sẽ bị vô hiệu hóa và vẫn được
                    lưu.
                  </strong>{' '}
                  {RESTORE_INSTRUCTIONS}
                </span>
              )}
              {dropped > 0 && (
                <Typography.Text strong type="danger">
                  Tổng cộng {dropped} liên kết CLO–PLO sẽ mất ở các phiên bản
                  mới.
                </Typography.Text>
              )}
            </Flex>
          }
        />
      )}
    </Flex>
  );
}

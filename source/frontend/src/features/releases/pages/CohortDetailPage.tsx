import {
  StopOutlined,
  ThunderboltOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import { useState } from 'react';
import {
  Button,
  Card,
  Flex,
  Result,
  Space,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { TableColumnsType } from 'antd';
import { generatePath, Link, useParams } from 'react-router';
import { ROUTES } from '../../../routes';
import { ApiError, withQuery } from '../../../shared/api/client';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { useCan } from '../../../shared/auth/useCan';
import { RequestStatusTag } from '../../../shared/change-requests/RequestStatusTag';
import { versionLabel } from '../../../shared/constants/versionLabels';
import {
  BackLink,
  formatEmpty,
  PageHeader,
  PageSkeleton,
  StatusTag,
  SummaryStrip,
} from '../../../shared/design-system';
import type {
  CohortDetailSummary,
  CohortProgramVersion,
  CohortSemesterItem,
  CohortVersionAssignment,
  SemesterChangeRequest,
} from '../api/releases';
import { BulkAssignCohortProgramsModal } from '../components/BulkAssignCohortProgramsModal';
import tableStyles from '../components/CohortVersionAssignmentsTable.module.css';
import { CohortVersionStatusModal } from '../components/CohortVersionStatusModal';
import { SemesterStartDate } from '../components/SemesterStartDate';
import {
  ASSIGNMENT_STATUS_COLORS,
  ASSIGNMENT_STATUS_LABELS,
} from '../constants/releaseLabels';
import { useCohortDetail } from '../hooks/useReleases';

const REQUEST_TYPE_LABELS: Record<string, string> = {
  GRADING_FORMULA: 'Công thức tính điểm',
  OUTCOME: 'Chuẩn đầu ra (PLO/CLO)',
  SYLLABUS_CONTENT: 'Nội dung đề cương',
  CURRICULUM: 'Khung chương trình',
  COURSE_RELATION: 'Thông tin và quan hệ học phần',
  PROGRAM_INFO: 'Thông tin chương trình',
  ORGANIZATION: 'Tổ chức',
};

const TERM_DURATION_DAYS = 140;

function resolveSemesterTimeStatus(startDate: string | null): {
  label: string;
  color: string;
} {
  if (!startDate) return { label: 'Chưa xếp lịch', color: 'default' };
  const start = new Date(`${startDate}T00:00:00`);
  if (Number.isNaN(start.getTime())) {
    return { label: 'Chưa xếp lịch', color: 'default' };
  }
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(start.getTime() + TERM_DURATION_DAYS * 86_400_000);
  if (today < start) return { label: 'Sắp tới', color: 'blue' };
  if (today <= end) return { label: 'Đang diễn ra', color: 'green' };
  return { label: 'Đã qua', color: 'default' };
}

function toStatusAssignment(
  cohort: CohortDetailSummary,
  row: CohortProgramVersion,
): CohortVersionAssignment {
  const fromSemester = {
    id: row.fromSemesterId,
    semesterCode: row.fromSemesterCode,
    academicYear: row.fromAcademicYear,
    termInYear: 1,
    startDate: row.fromSemesterStartDate,
    startDateEstimated: false,
  };
  return {
    id: row.id,
    cohort: {
      id: cohort.id,
      cohortCode: cohort.cohortCode,
      intakeYear: cohort.intakeYear,
    },
    version: {
      id: row.versionId,
      versionNumber: versionLabel(row),
      status: row.versionStatus === 'DRAFT' ? 'ACTIVE' : row.versionStatus,
      decisionNumber: row.decisionNumber,
      effectiveSemester: fromSemester,
    },
    fromSemester,
    createdAt: '',
    disabledAt: row.disabledAt,
  };
}

export function CohortDetailPage() {
  const { cohortId = '' } = useParams();
  const query = useCohortDetail(cohortId);
  const canAssign = useCan(PERMISSIONS.versionAssignCohort);
  const [bulkAssignOpen, setBulkAssignOpen] = useState(false);
  const [statusTarget, setStatusTarget] = useState<{
    row: CohortProgramVersion;
    revision: string;
  } | null>(null);

  if (query.isPending) {
    return <PageSkeleton />;
  }

  if (query.error instanceof ApiError && query.error.status === 403) {
    return (
      <Result
        status="403"
        title="Bạn không có quyền xem chi tiết khóa tuyển sinh này"
        extra={
          <BackLink to={ROUTES.semesters}>Học kỳ và khóa tuyển sinh</BackLink>
        }
      />
    );
  }

  if (query.isError || !query.data) {
    return (
      <Result
        status="404"
        title="Không tìm thấy khóa tuyển sinh"
        subTitle={query.error?.message}
        extra={
          <BackLink to={ROUTES.semesters}>Học kỳ và khóa tuyển sinh</BackLink>
        }
      />
    );
  }

  const { cohort, counts, programVersions, semesters, changeRequests } =
    query.data;

  const latestTargetRow = statusTarget
    ? programVersions.find((item) => item.id === statusTarget.row.id)
    : undefined;

  const programColumns: TableColumnsType<CohortProgramVersion> = [
    {
      title: 'Chương trình đào tạo',
      key: 'program',
      render: (_: unknown, row) => (
        <Link
          to={generatePath(ROUTES.programDetail, {
            programId: row.programId,
          })}
        >
          <Typography.Text strong>{row.programCode}</Typography.Text> —{' '}
          {row.programName}
        </Link>
      ),
    },
    {
      title: 'Phiên bản',
      dataIndex: 'versionNumber',
      width: 110,
      render: (_: unknown, row) => (
        <Link
          to={generatePath(ROUTES.versionDetail, {
            programId: row.programId,
            versionId: row.versionId,
          })}
        >
          <Tag color="blue" style={{ marginInlineEnd: 0 }}>
            v{versionLabel(row)}
          </Tag>
        </Link>
      ),
    },
    {
      title: 'Văn bản phê duyệt',
      dataIndex: 'decisionNumber',
      width: 160,
      render: (value: string | null) => formatEmpty(value),
    },
    {
      title: 'Áp dụng từ học kỳ',
      key: 'fromSemester',
      width: 165,
      render: (_: unknown, row) => (
        <Link
          to={generatePath(ROUTES.semesterDetail, {
            semesterId: row.fromSemesterId,
          })}
        >
          {row.fromSemesterCode} · {row.fromAcademicYear}
        </Link>
      ),
    },
    {
      title: 'Trạng thái',
      key: 'status',
      width: 135,
      render: (_: unknown, row) => (
        <StatusTag
          status={row.disabledAt ? 'DISABLED' : 'ENABLED'}
          labelMap={ASSIGNMENT_STATUS_LABELS}
          colorMap={ASSIGNMENT_STATUS_COLORS}
        />
      ),
    },
    ...(canAssign
      ? [
          {
            title: '',
            key: 'actions',
            width: 56,
            align: 'center' as const,
            render: (_: unknown, row: CohortProgramVersion) =>
              row.disabledAt ? (
                <Tooltip title="Khôi phục dòng gán">
                  <Button
                    type="text"
                    size="small"
                    icon={<UndoOutlined />}
                    aria-label={`Khôi phục ${row.programCode} v${versionLabel(row)}`}
                    disabled={Boolean(statusTarget)}
                    onClick={() =>
                      setStatusTarget({ row, revision: row.scheduleRevision })
                    }
                  />
                </Tooltip>
              ) : (
                <Tooltip title="Vô hiệu hóa dòng gán">
                  <Button
                    type="text"
                    danger
                    size="small"
                    icon={<StopOutlined />}
                    aria-label={`Vô hiệu hóa ${row.programCode} v${versionLabel(row)}`}
                    disabled={Boolean(statusTarget)}
                    onClick={() =>
                      setStatusTarget({ row, revision: row.scheduleRevision })
                    }
                  />
                </Tooltip>
              ),
          },
        ]
      : []),
  ];

  return (
    <Flex vertical gap="large">
      <Flex vertical gap={8}>
        <BackLink to={ROUTES.semesters}>Học kỳ và khóa tuyển sinh</BackLink>
        <PageHeader
          title={`Khóa tuyển sinh ${cohort.cohortCode}`}
          subtitle={`Năm tuyển sinh: ${cohort.intakeYear} · Giai đoạn đào tạo chuẩn: ${cohort.intakeYear}–${cohort.intakeYear + 5}`}
          actions={
            <Space wrap size="small">
              {canAssign && (
                <Button
                  type="primary"
                  icon={<ThunderboltOutlined />}
                  onClick={() => setBulkAssignOpen(true)}
                >
                  Áp dụng nhanh CTĐT cho khóa
                </Button>
              )}
              <Link
                to={withQuery(ROUTES.programs, {
                  intakeYear: cohort.intakeYear,
                })}
              >
                <Button>Xem CTĐT khóa {cohort.cohortCode}</Button>
              </Link>
            </Space>
          }
        />
      </Flex>

      <SummaryStrip
        label="Tổng quan khóa tuyển sinh"
        items={[
          {
            label: 'CTĐT áp dụng',
            value: counts.programs.toLocaleString('vi-VN'),
          },
          {
            label: 'Học kỳ trong khóa',
            value: counts.semesters.toLocaleString('vi-VN'),
          },
          {
            label: 'Đề xuất liên quan',
            value: counts.changeRequests.toLocaleString('vi-VN'),
          },
        ]}
      />

      <Card>
        <Tabs
          defaultActiveKey="programs"
          items={[
            {
              key: 'programs',
              label: `CTĐT & Phiên bản áp dụng (${counts.programs.toLocaleString('vi-VN')})`,
              children: (
                <Table<CohortProgramVersion>
                  rowKey="id"
                  size="small"
                  dataSource={programVersions}
                  rowClassName={(row) =>
                    row.disabledAt ? tableStyles.disabled : ''
                  }
                  pagination={
                    programVersions.length > 10
                      ? {
                          defaultPageSize: 10,
                          showSizeChanger: true,
                          pageSizeOptions: [10, 20, 50],
                          showTotal: (total) =>
                            `${total.toLocaleString('vi-VN')} dòng gán`,
                        }
                      : false
                  }
                  locale={{
                    emptyText:
                      'Chưa có chương trình đào tạo nào được gắn cho khóa tuyển sinh này.',
                  }}
                  columns={programColumns}
                />
              ),
            },
            {
              key: 'semesters',
              label: `Các học kỳ của khóa (${semesters.length.toLocaleString('vi-VN')})`,
              children: (
                <Table<CohortSemesterItem>
                  rowKey="id"
                  size="small"
                  dataSource={semesters}
                  pagination={semesters.length > 10 ? { pageSize: 10 } : false}
                  locale={{
                    emptyText:
                      'Chưa có học kỳ nào trong giai đoạn đào tạo của khóa này.',
                  }}
                  columns={[
                    {
                      title: 'Mã học kỳ',
                      dataIndex: 'semesterCode',
                      width: 140,
                      render: (code: string, row) => (
                        <Link
                          to={generatePath(ROUTES.semesterDetail, {
                            semesterId: row.id,
                          })}
                          style={{ fontWeight: 600 }}
                        >
                          {code}
                        </Link>
                      ),
                    },
                    { title: 'Năm học', dataIndex: 'academicYear', width: 150 },
                    {
                      title: 'Học kỳ trong năm',
                      dataIndex: 'termInYear',
                      width: 150,
                    },
                    {
                      title: 'Ngày bắt đầu',
                      dataIndex: 'startDate',
                      width: 160,
                      render: (startDate: string | null) => (
                        <SemesterStartDate
                          startDate={startDate}
                          estimated={false}
                        />
                      ),
                    },
                    {
                      title: 'Trạng thái',
                      key: 'status',
                      width: 140,
                      render: (_: unknown, row) => {
                        const status = resolveSemesterTimeStatus(row.startDate);
                        return <Tag color={status.color}>{status.label}</Tag>;
                      },
                    },
                  ]}
                />
              ),
            },
            {
              key: 'requests',
              label: `Đề xuất áp dụng cho khóa (${changeRequests.length.toLocaleString('vi-VN')})`,
              children: (
                <Table<SemesterChangeRequest>
                  rowKey="id"
                  size="small"
                  dataSource={changeRequests}
                  pagination={
                    changeRequests.length > 10 ? { pageSize: 10 } : false
                  }
                  locale={{
                    emptyText:
                      'Chưa có đề xuất thay đổi nào gắn cho khóa tuyển sinh này.',
                  }}
                  columns={[
                    {
                      title: 'Mã đề xuất',
                      dataIndex: 'requestCode',
                      width: 150,
                      render: (code: string, row) => (
                        <Link
                          to={generatePath(ROUTES.changeRequestDetail, {
                            requestId: row.id,
                          })}
                          style={{ fontWeight: 600 }}
                        >
                          {code}
                        </Link>
                      ),
                    },
                    {
                      title: 'Tiêu đề',
                      dataIndex: 'title',
                      ellipsis: { showTitle: false },
                      render: (title: string) => (
                        <Tooltip placement="topLeft" title={title}>
                          <span>{title}</span>
                        </Tooltip>
                      ),
                    },
                    {
                      title: 'Loại đề xuất',
                      dataIndex: 'requestType',
                      width: 220,
                      render: (type: string) =>
                        REQUEST_TYPE_LABELS[type] ?? type,
                    },
                    {
                      title: 'Trạng thái',
                      dataIndex: 'status',
                      width: 190,
                      render: (status: SemesterChangeRequest['status']) => (
                        <RequestStatusTag status={status} />
                      ),
                    },
                  ]}
                />
              ),
            },
          ]}
        />
      </Card>
      {bulkAssignOpen && (
        <BulkAssignCohortProgramsModal
          open
          initialCohortId={cohort.id}
          lockCohort
          onClose={() => setBulkAssignOpen(false)}
        />
      )}
      {statusTarget && (
        <CohortVersionStatusModal
          programId={statusTarget.row.programId}
          assignment={toStatusAssignment(cohort, statusTarget.row)}
          expectedRevision={statusTarget.revision}
          stale={
            !latestTargetRow ||
            latestTargetRow.scheduleRevision !== statusTarget.revision
          }
          onClose={() => setStatusTarget(null)}
        />
      )}
    </Flex>
  );
}

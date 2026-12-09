import {
  Card,
  Flex,
  Result,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import { generatePath, Link, useParams } from 'react-router';
import { ROUTES } from '../../../routes';
import { ApiError } from '../../../shared/api/client';
import { RequestStatusTag } from '../../../shared/change-requests/RequestStatusTag';
import { versionLabel } from '../../../shared/constants/versionLabels';
import {
  BackLink,
  formatEmpty,
  PageHeader,
  PageSkeleton,
  SummaryStrip,
} from '../../../shared/design-system';
import type {
  SemesterChangeRequest,
  SemesterCohortAssignment,
  SemesterReleasedVersion,
} from '../api/releases';
import { SemesterStartDate } from '../components/SemesterStartDate';
import { VersionStatusTag } from '../components/VersionStatusTag';
import { useSemesterDetail } from '../hooks/useReleases';

const REQUEST_TYPE_LABELS: Record<string, string> = {
  GRADING_FORMULA: 'Công thức tính điểm',
  OUTCOME: 'Chuẩn đầu ra (PLO/CLO)',
  SYLLABUS_CONTENT: 'Nội dung đề cương',
  CURRICULUM: 'Khung chương trình',
  COURSE_RELATION: 'Thông tin và quan hệ học phần',
  PROGRAM_INFO: 'Thông tin chương trình',
  ORGANIZATION: 'Tổ chức',
};

// Roughly one academic term (~140 days / ~4.5 months) to distinguish Đang diễn ra vs Đã qua.
const TERM_DURATION_DAYS = 140;

function resolveSemesterTimeStatus(startDate: string | null): {
  label: string;
  color: string;
} {
  if (!startDate) {
    return { label: 'Chưa xếp lịch', color: 'default' };
  }
  const start = new Date(`${startDate}T00:00:00`);
  if (Number.isNaN(start.getTime())) {
    return { label: 'Chưa xếp lịch', color: 'default' };
  }
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(start.getTime() + TERM_DURATION_DAYS * 86_400_000);

  if (today < start) {
    return { label: 'Sắp tới', color: 'blue' };
  }
  if (today <= end) {
    return { label: 'Đang diễn ra', color: 'green' };
  }
  return { label: 'Đã qua', color: 'default' };
}

export function SemesterDetailPage() {
  const { semesterId = '' } = useParams();
  const query = useSemesterDetail(semesterId);

  if (query.isPending) {
    return <PageSkeleton />;
  }

  if (query.error instanceof ApiError && query.error.status === 403) {
    return (
      <Result
        status="403"
        title="Bạn không có quyền xem chi tiết học kỳ này"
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
        title="Không tìm thấy học kỳ"
        subTitle={query.error?.message}
        extra={
          <BackLink to={ROUTES.semesters}>Học kỳ và khóa tuyển sinh</BackLink>
        }
      />
    );
  }

  const {
    semester,
    counts,
    releasedVersions,
    cohortAssignments,
    changeRequests,
  } = query.data;
  const timeStatus = resolveSemesterTimeStatus(semester.startDate);

  return (
    <Flex vertical gap="large">
      <Flex vertical gap={8}>
        <BackLink to={ROUTES.semesters}>Học kỳ và khóa tuyển sinh</BackLink>
        <PageHeader
          title={
            <Flex align="center" wrap gap={10}>
              <span>
                Học kỳ {semester.semesterCode} · Năm học {semester.academicYear}
              </span>
              <Tag color={timeStatus.color}>{timeStatus.label}</Tag>
            </Flex>
          }
          subtitle={
            <Flex align="center" wrap gap={8}>
              <span>Học kỳ {semester.term} trong năm</span>
              <span aria-hidden="true">·</span>
              <span>
                Ngày bắt đầu:{' '}
                <SemesterStartDate
                  startDate={semester.startDate}
                  estimated={Boolean(semester.startDateEstimated)}
                />
              </span>
            </Flex>
          }
        />
      </Flex>

      <SummaryStrip
        label="Tổng quan học kỳ"
        items={[
          {
            label: 'CTĐT đang áp dụng',
            value: counts.releasedVersions.toLocaleString('vi-VN'),
          },
          {
            label: 'Khóa đang áp dụng',
            value: counts.cohortAssignments.toLocaleString('vi-VN'),
          },
          {
            label: 'Lớp học phần đã mở',
            value: (counts.classSections ?? 0).toLocaleString('vi-VN'),
          },
          {
            label:
              counts.activeStudents !== undefined
                ? 'SV có điểm trong kỳ'
                : 'Lượt ghi danh bắt đầu',
            value: (
              counts.activeStudents ?? counts.enrollmentsStarted
            ).toLocaleString('vi-VN'),
          },
        ]}
      />

      <Card>
        <Tabs
          defaultActiveKey="versions"
          items={[
            {
              key: 'versions',
              label: `Phiên bản CTĐT có hiệu lực (${releasedVersions.length.toLocaleString('vi-VN')})`,
              children: (
                <Table<SemesterReleasedVersion>
                  rowKey="versionId"
                  size="small"
                  dataSource={releasedVersions}
                  pagination={
                    releasedVersions.length > 10 ? { pageSize: 10 } : false
                  }
                  locale={{
                    emptyText:
                      'Chưa có phiên bản chương trình đào tạo nào có hiệu lực từ học kỳ này.',
                  }}
                  columns={[
                    {
                      title: 'Chương trình đào tạo',
                      key: 'program',
                      render: (_: unknown, row) => (
                        <Link
                          to={generatePath(ROUTES.programDetail, {
                            programId: row.programId,
                          })}
                        >
                          <Typography.Text strong>
                            {row.programCode}
                          </Typography.Text>{' '}
                          — {row.programName}
                        </Link>
                      ),
                    },
                    {
                      title: 'Phiên bản',
                      dataIndex: 'versionNumber',
                      width: 130,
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
                      width: 180,
                      render: (value: string | null) => formatEmpty(value),
                    },
                    {
                      title: 'Trạng thái',
                      dataIndex: 'status',
                      width: 190,
                      render: (
                        status: SemesterReleasedVersion['status'],
                        row,
                      ) => (
                        <Flex align="center" gap={6} wrap>
                          <VersionStatusTag status={status} />
                          {row.issuedInThisSemester && (
                            <Tag color="cyan" style={{ marginInlineEnd: 0 }}>
                              Ban hành kỳ này
                            </Tag>
                          )}
                        </Flex>
                      ),
                    },
                  ]}
                />
              ),
            },
            {
              key: 'cohorts',
              label: `Gán phiên bản cho Khóa tuyển sinh (${cohortAssignments.length.toLocaleString('vi-VN')})`,
              children: (
                <Table<SemesterCohortAssignment>
                  rowKey="id"
                  size="small"
                  dataSource={cohortAssignments}
                  pagination={
                    cohortAssignments.length > 10 ? { pageSize: 10 } : false
                  }
                  locale={{
                    emptyText:
                      'Chưa có khóa tuyển sinh nào bắt đầu áp dụng phiên bản từ học kỳ này.',
                  }}
                  columns={[
                    {
                      title: 'Khóa tuyển sinh',
                      dataIndex: 'cohortCode',
                      width: 150,
                      render: (code: string) => (
                        <Tag style={{ fontWeight: 600 }}>{code}</Tag>
                      ),
                    },
                    {
                      title: 'Chương trình đào tạo',
                      key: 'program',
                      render: (_: unknown, row) => (
                        <Link
                          to={generatePath(ROUTES.programDetail, {
                            programId: row.programId,
                          })}
                        >
                          <Typography.Text strong>
                            {row.programCode}
                          </Typography.Text>{' '}
                          — {row.programName}
                        </Link>
                      ),
                    },
                    {
                      title: 'Phiên bản',
                      dataIndex: 'versionNumber',
                      width: 130,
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
                      width: 180,
                      render: (value?: string | null) => formatEmpty(value),
                    },
                  ]}
                />
              ),
            },
            {
              key: 'requests',
              label: `Đề xuất thay đổi dự kiến hiệu lực (${changeRequests.length.toLocaleString('vi-VN')})`,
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
                      'Chưa có đề xuất thay đổi nào dự kiến có hiệu lực trong học kỳ này.',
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
    </Flex>
  );
}

import { ThunderboltOutlined } from '@ant-design/icons';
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
  SummaryStrip,
} from '../../../shared/design-system';
import type {
  CohortProgramVersion,
  CohortSemesterItem,
  SemesterChangeRequest,
} from '../api/releases';
import { BulkAssignCohortProgramsModal } from '../components/BulkAssignCohortProgramsModal';
import { SemesterStartDate } from '../components/SemesterStartDate';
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

export function CohortDetailPage() {
  const { cohortId = '' } = useParams();
  const query = useCohortDetail(cohortId);
  const canAssign = useCan(PERMISSIONS.versionAssignCohort);
  const [bulkAssignOpen, setBulkAssignOpen] = useState(false);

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
              <Link to={ROUTES.students}>
                <Button>Danh sách sinh viên</Button>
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
            label: 'Sinh viên của khóa',
            value: counts.students.toLocaleString('vi-VN'),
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
              label: `CTĐT & Phiên bản áp dụng (${programVersions.length.toLocaleString('vi-VN')})`,
              children: (
                <Table<CohortProgramVersion>
                  rowKey="id"
                  size="small"
                  dataSource={programVersions}
                  pagination={
                    programVersions.length > 10 ? { pageSize: 10 } : false
                  }
                  locale={{
                    emptyText:
                      'Chưa có chương trình đào tạo nào được gắn cho khóa tuyển sinh này.',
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
                      width: 120,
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
                      width: 170,
                      render: (value: string | null) => formatEmpty(value),
                    },
                    {
                      title: 'Áp dụng từ học kỳ',
                      key: 'fromSemester',
                      width: 180,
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
                      title: 'Sinh viên',
                      dataIndex: 'studentCount',
                      width: 105,
                      align: 'right',
                      className: 'tabular',
                      render: (count: number, row) => (
                        <Link
                          to={withQuery(ROUTES.students, {
                            programId: row.programId,
                          })}
                        >
                          {count.toLocaleString('vi-VN')}
                        </Link>
                      ),
                    },
                  ]}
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
    </Flex>
  );
}

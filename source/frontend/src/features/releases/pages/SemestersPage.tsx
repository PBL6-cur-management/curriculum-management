import { PlusOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Flex, Result, Space, Table, Tooltip } from 'antd';
import { useState } from 'react';
import { generatePath, Link } from 'react-router';
import { ROUTES } from '../../../routes';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { useCan } from '../../../shared/auth/useCan';
import { ApiError } from '../../../shared/api/client';
import {
  formatTermInYear,
  type Cohort,
  type Semester,
} from '../../../shared/releases/semesters';
import {
  useCohorts,
  useSemesters,
} from '../../../shared/releases/useReleaseOptions';
import { BulkAssignCohortProgramsModal } from '../components/BulkAssignCohortProgramsModal';
import { CohortForm } from '../components/CohortForm';
import { SemesterForm } from '../components/SemesterForm';
import { SemesterStartDate } from '../components/SemesterStartDate';
import { PageHeader } from '../../../shared/design-system';

type SemesterDialog = { semester?: Semester } | null;
type CohortDialog = { cohort?: Cohort } | null;

// MH-10 (US-071): terms and intakes a release names. There is no delete: a semester or cohort a version stands on
// must stay, and one nobody uses costs nothing. Reassigning cohorts is F-16.
export function SemestersPage() {
  const canAssign = useCan(PERMISSIONS.versionAssignCohort);
  const semesters = useSemesters();
  const cohorts = useCohorts();
  const [semesterDialog, setSemesterDialog] = useState<SemesterDialog>(null);
  const [cohortDialog, setCohortDialog] = useState<CohortDialog>(null);
  const [bulkAssignOpen, setBulkAssignOpen] = useState(false);
  if (semesters.error instanceof ApiError && semesters.error.status === 403)
    return <Result status="403" title="Bạn không có quyền xem màn hình này" />;
  return (
    <Flex vertical gap="large">
      <PageHeader
        title="Học kỳ và khóa tuyển sinh"
        actions={
          canAssign && (
            <Space wrap size="small">
              <Tooltip title="Gán hàng loạt nhiều CTĐT cho 1 khóa mới">
                <Button
                  type="primary"
                  icon={<ThunderboltOutlined />}
                  onClick={() => setBulkAssignOpen(true)}
                >
                  Áp dụng nhanh nhiều CTĐT
                </Button>
              </Tooltip>
              <Tooltip title="Xem và chỉnh lịch gán theo từng chương trình">
                <Link to={ROUTES.cohortVersionAssignmentStart}>
                  <Button>Gán phiên bản từng CTĐT</Button>
                </Link>
              </Tooltip>
            </Space>
          )
        }
      />
      <Card
        title="Học kỳ"
        extra={
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setSemesterDialog({})}
          >
            Thêm học kỳ
          </Button>
        }
      >
        {semesters.isError ? (
          <Alert
            type="error"
            showIcon
            title="Không tải được danh sách học kỳ."
            action={
              <Button
                loading={semesters.isFetching}
                onClick={() => void semesters.refetch()}
              >
                Thử lại
              </Button>
            }
          />
        ) : (
          <Table<Semester>
            rowKey="id"
            size="small"
            loading={semesters.isPending}
            dataSource={semesters.data ?? []}
            pagination={{
              defaultPageSize: 10,
              showSizeChanger: true,
              pageSizeOptions: [10, 20, 50],
              showTotal: (total) => `${total.toLocaleString('vi-VN')} học kỳ`,
            }}
            columns={[
              {
                title: 'Mã học kỳ',
                dataIndex: 'semesterCode',
                render: (_: unknown, semester) => (
                  <Tooltip title="Xem chi tiết học kỳ">
                    <Link
                      to={generatePath(ROUTES.semesterDetail, {
                        semesterId: semester.id,
                      })}
                      style={{ fontWeight: 600 }}
                    >
                      {semester.semesterCode}
                    </Link>
                  </Tooltip>
                ),
              },
              { title: 'Năm học', dataIndex: 'academicYear' },
              {
                title: 'Học kỳ trong năm',
                dataIndex: 'termInYear',
                render: (term: number) => formatTermInYear(term),
              },
              {
                title: 'Ngày bắt đầu',
                dataIndex: 'startDate',
                render: (_: unknown, semester) => (
                  <SemesterStartDate
                    startDate={semester.startDate}
                    estimated={semester.startDateEstimated}
                  />
                ),
              },
              {
                title: 'Thao tác',
                key: 'actions',
                render: (_: unknown, semester) => (
                  <Space size={4}>
                    <Link
                      to={generatePath(ROUTES.semesterDetail, {
                        semesterId: semester.id,
                      })}
                    >
                      <Button
                        type="link"
                        aria-label={`Xem chi tiết học kỳ ${semester.semesterCode}`}
                      >
                        Xem chi tiết
                      </Button>
                    </Link>
                    <Button
                      type="link"
                      aria-label={`Sửa học kỳ ${semester.semesterCode}`}
                      onClick={() => setSemesterDialog({ semester })}
                    >
                      Sửa
                    </Button>
                  </Space>
                ),
              },
            ]}
          />
        )}
      </Card>
      <Card
        title="Khóa tuyển sinh"
        extra={
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setCohortDialog({})}
          >
            Thêm khóa
          </Button>
        }
      >
        {cohorts.isError ? (
          <Alert
            type="error"
            showIcon
            title="Không tải được danh sách khóa tuyển sinh."
            action={
              <Button
                loading={cohorts.isFetching}
                onClick={() => void cohorts.refetch()}
              >
                Thử lại
              </Button>
            }
          />
        ) : (
          <Table<Cohort>
            rowKey="id"
            size="small"
            loading={cohorts.isPending}
            dataSource={cohorts.data ?? []}
            pagination={{
              defaultPageSize: 10,
              showSizeChanger: true,
              pageSizeOptions: [10, 20, 50],
              showTotal: (total) =>
                `${total.toLocaleString('vi-VN')} khóa tuyển sinh`,
            }}
            columns={[
              {
                title: 'Mã khóa',
                dataIndex: 'cohortCode',
                render: (_: unknown, cohort) => (
                  <Tooltip title="Xem chi tiết khóa tuyển sinh">
                    <Link
                      to={generatePath(ROUTES.cohortDetail, {
                        cohortId: cohort.id,
                      })}
                      style={{ fontWeight: 600 }}
                    >
                      {cohort.cohortCode}
                    </Link>
                  </Tooltip>
                ),
              },
              { title: 'Năm tuyển sinh', dataIndex: 'intakeYear' },
              {
                title: 'Thao tác',
                key: 'actions',
                render: (_: unknown, cohort) => (
                  <Space size={4}>
                    <Link
                      to={generatePath(ROUTES.cohortDetail, {
                        cohortId: cohort.id,
                      })}
                    >
                      <Button
                        type="link"
                        aria-label={`Xem chi tiết khóa ${cohort.cohortCode}`}
                      >
                        Xem chi tiết
                      </Button>
                    </Link>
                    <Button
                      type="link"
                      aria-label={`Sửa khóa ${cohort.cohortCode}`}
                      onClick={() => setCohortDialog({ cohort })}
                    >
                      Sửa
                    </Button>
                  </Space>
                ),
              },
            ]}
          />
        )}
      </Card>
      {semesterDialog && (
        <SemesterForm
          semester={semesterDialog.semester}
          existingSemesters={semesters.data ?? []}
          onClose={() => setSemesterDialog(null)}
        />
      )}
      {cohortDialog && (
        <CohortForm
          cohort={cohortDialog.cohort}
          existingCohorts={cohorts.data ?? []}
          onClose={() => setCohortDialog(null)}
        />
      )}
      {bulkAssignOpen && (
        <BulkAssignCohortProgramsModal
          open
          onClose={() => setBulkAssignOpen(false)}
        />
      )}
    </Flex>
  );
}

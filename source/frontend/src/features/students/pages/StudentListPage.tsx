import { useCallback, useState } from 'react';
import { Alert, Button } from 'antd';
import { generatePath, Link, useSearchParams } from 'react-router';
import { ROUTES } from '../../../routes';
import { useMe } from '../../../shared/auth/useMe';
import {
  DEFAULT_PAGE_SIZE,
  PAGE_SIZE_OPTIONS,
} from '../../../shared/api/pagination';
import {
  DataTable,
  ListPageLayout,
  PageHeader,
  StatusTag,
} from '../../../shared/design-system';
import { BulkTransferModal } from '../components/BulkTransferModal';
import { StudentFilters } from '../components/StudentFilters';
import type { StudentListParams, StudentSummary } from '../api/students';
import {
  STUDENT_SOURCE_LABELS,
  STUDENT_STATUS_COLORS,
  STUDENT_STATUS_LABELS,
} from '../constants/studentLabels';
import {
  useStudents,
  useStudentSemesters,
} from '../hooks/useStudents';
import { currentSemester } from '../constants/currentSemester';

export function StudentListPage() {
  const [search, setSearch] = useSearchParams();
  const { data: me } = useMe();
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([]);
  const [bulkOpen, setBulkOpen] = useState(false);

  const isR1 = Boolean(me?.roles.some((role) => role.roleCode === 'R1'));
  const canManageEnrollments =
    isR1 && Boolean(me?.permissions.includes('version.assignCohort'));

  const rawPage = Number(search.get('page') ?? 1);
  const rawSize = Number(search.get('pageSize') ?? DEFAULT_PAGE_SIZE);
  const params: StudentListParams = {
    semesterId: search.get('semesterId') || undefined,
    programId: search.get('programId') || undefined,
    cohortId: search.get('cohortId') || undefined,
    q: search.get('q') || undefined,
    status: (
      Object.keys(STUDENT_STATUS_LABELS) as StudentSummary['status'][]
    ).find((status) => status === search.get('status')),
    page: Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1,
    pageSize: PAGE_SIZE_OPTIONS.includes(rawSize) ? rawSize : DEFAULT_PAGE_SIZE,
  };
  // SearchInput already waits for typing to stop; the URL value is final.
  const students = useStudents(params);
  const semesters = useStudentSemesters();
  // A profile is read as of a semester: links carry the chosen one, else the current one.
  const linkSemester =
    params.semesterId || currentSemester(semesters.data ?? [])?.id;
  const profileSearch = (() => {
    const next = new URLSearchParams(search);
    if (linkSemester) next.set('semesterId', linkSemester);
    return next.toString();
  })();
  const change = useCallback(
    (values: Record<string, string | undefined>, resetPage = true) => {
      setSearch(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (resetPage) next.delete('page');
          for (const [key, value] of Object.entries(values)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearch],
  );
  return (
    <>
      <ListPageLayout
        header={
          <PageHeader
            title="Sinh viên"
            actions={
              canManageEnrollments && (
                <Button
                  type="primary"
                  disabled={selectedRowKeys.length === 0}
                  onClick={() => setBulkOpen(true)}
                >
                  {selectedRowKeys.length > 0
                    ? `Chuyển CTĐT hàng loạt (${selectedRowKeys.length})`
                    : 'Chuyển CTĐT hàng loạt'}
                </Button>
              )
            }
          />
        }
        filters={<StudentFilters params={params} onChange={change} />}
        table={
          <>
            {students.isError ? (
              <Alert
                type="error"
                showIcon
                title="Không tải được sinh viên trong phạm vi của bạn."
                action={
                  <Button onClick={() => void students.refetch()}>Thử lại</Button>
                }
              />
            ) : (
              <DataTable<StudentSummary>
                rowKey="id"
                dataSource={students.data?.items ?? []}
                total={students.data?.total ?? 0}
                page={params.page!}
                pageSize={params.pageSize}
                loading={students.isPending || students.isFetching}
                scroll={{ x: 900 }}
                emptyText="Chưa có sinh viên khớp bộ lọc."
                rowSelection={
                  canManageEnrollments
                    ? {
                        selectedRowKeys,
                        preserveSelectedRowKeys: true,
                        onChange: (keys) =>
                          setSelectedRowKeys(keys.map(String)),
                      }
                    : undefined
                }
                onPageChange={(page, pageSize) =>
                  change(
                    {
                      page: String(pageSize !== params.pageSize ? 1 : page),
                      pageSize: String(pageSize),
                    },
                    false,
                  )
                }
                columns={[
                  {
                    title: 'Mã sinh viên',
                    dataIndex: 'studentCode',
                    render: (code: string, student) => (
                      <Link
                        to={`${generatePath(ROUTES.studentDetail, { studentId: student.id })}?${profileSearch}`}
                      >
                        {code}
                      </Link>
                    ),
                  },
                  { title: 'Họ tên', dataIndex: 'fullName' },
                  {
                    title: 'Khóa',
                    render: (_, student) => student.cohort.cohortCode,
                  },
                  { title: 'Ngành đào tạo', dataIndex: 'major' },
                  {
                    title: 'Trạng thái',
                    render: (_, student) => (
                      <StatusTag
                        status={student.status}
                        colorMap={STUDENT_STATUS_COLORS}
                        labelMap={STUDENT_STATUS_LABELS}
                      />
                    ),
                  },
                  {
                    title: 'Nguồn dữ liệu',
                    render: (_, student) =>
                      STUDENT_SOURCE_LABELS[student.dataSource],
                  },
                ]}
              />
            )}
          </>
        }
      />
      {bulkOpen && canManageEnrollments && (
        <BulkTransferModal
          open
          studentIds={selectedRowKeys}
          onClose={() => setBulkOpen(false)}
          onSucceeded={() => setSelectedRowKeys([])}
        />
      )}
    </>
  );
}

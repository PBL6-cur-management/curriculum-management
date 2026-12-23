import { DownloadOutlined } from '@ant-design/icons';
import { useCallback, useState } from 'react';
import { useUrlQuery } from '../../../shared/hooks/useUrlQuery';
import { App, Button, Flex, Grid, Result, Table, Tag } from 'antd';
import type { TableColumnsType, TableProps } from 'antd';
import { Link, generatePath } from 'react-router';
import { ROUTES } from '../../../routes';
import { downloadCoursesSummary } from '../../reports/api/reports';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import {
  DEFAULT_PAGE_SIZE,
  PAGE_SIZE_OPTIONS,
} from '../../../shared/api/pagination';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { useCan } from '../../../shared/auth/useCan';
import { useMe } from '../../../shared/auth/useMe';
import type {
  CourseQuery,
  CourseStatus,
  CourseSummary,
  CourseType,
} from '../api/courses';
import { CourseFilters } from '../components/CourseFilters';
import { CourseFormModal } from '../components/CourseFormModal';
import { CourseStatusTag } from '../components/CourseStatusTag';
import { COURSE_TYPE_LABELS } from '../constants/courseLabels';
import { useCourseList } from '../hooks/useCourses';
import { formatEmpty, PageHeader } from '../../../shared/design-system';
import { SectionNav } from '../../../shared/layout/SectionNav';

const INITIAL_QUERY: CourseQuery = {
  page: 1,
  pageSize: DEFAULT_PAGE_SIZE,
};
const QUERY_KINDS = {
  page: 'number',
  pageSize: 'number',
  status: 'list',
  foreign: 'boolean',
  isCore: 'boolean',
} as const;
const SORT_KEYS = ['courseCode', 'courseName', 'credits', 'updatedAt'] as const;

type CourseSorter = Parameters<
  NonNullable<TableProps<CourseSummary>['onChange']>
>[2];

// Maps AntD's sorter ('ascend' | 'descend' | none) to the API's sort and order,
// clearing sort/order so the backend default (newest first) applies, and keeps the page and page size.
export function toCourseQuery(
  query: CourseQuery,
  pagination: { current?: number; pageSize?: number },
  sorter: CourseSorter,
): CourseQuery {
  const single = Array.isArray(sorter) ? sorter[0] : sorter;
  const key = SORT_KEYS.find((candidate) => candidate === single?.columnKey);
  const sorted = key !== undefined && single?.order !== undefined;
  return {
    ...query,
    page: pagination.current ?? query.page,
    pageSize: pagination.pageSize ?? query.pageSize,
    sort: sorted ? key : undefined,
    order: sorted ? (single?.order === 'descend' ? 'desc' : 'asc') : undefined,
  };
}

function sortOrderOf(query: CourseQuery, key: (typeof SORT_KEYS)[number]) {
  if (query.sort !== key) return null;
  return query.order === 'desc' ? 'descend' : 'ascend';
}

export function CourseListPage() {
  const { lg } = Grid.useBreakpoint();
  const [urlQuery, setQuery] = useUrlQuery<CourseQuery>(
    INITIAL_QUERY,
    QUERY_KINDS,
  );
  // allCatalog belongs to the curriculum and relation pickers, never the list.
  const { allCatalog: _pickerOnly, ...query } = urlQuery;
  const { data, isFetching, isError, refetch } = useCourseList(query);
  const { data: me } = useMe();
  const canEdit = useCan(PERMISSIONS.courseEdit);
  const hasRoles = Array.isArray(me?.roles) && me.roles.length > 0;
  const canCreateCourse =
    canEdit && (!hasRoles || me.roles.some((role) => role.roleCode === 'R1'));
  const { message } = App.useApp();
  const [createOpen, setCreateOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const handleExport = async () => {
    setExporting(true);
    try {
      await downloadCoursesSummary(query.ownerFacultyId);
      void message.success('Đã xuất tệp Excel thống kê học phần.');
    } catch (reason) {
      void message.error(
        errorMessage(reason, 'Không thể xuất tệp Excel thống kê học phần.'),
      );
    } finally {
      setExporting(false);
    }
  };
  const applyFilters = useCallback(
    (filters: Partial<CourseQuery>) =>
      setQuery((current) => ({ ...current, ...filters, page: 1 })),
    [setQuery],
  );
  const columns: TableColumnsType<CourseSummary> = [
    {
      title: 'Mã',
      dataIndex: 'courseCode',
      key: 'courseCode',
      width: 96,
      fixed: 'left',
      onCell: () => ({ style: { whiteSpace: 'nowrap' } }),
      sorter: true,
      sortOrder: sortOrderOf(query, 'courseCode'),
      render: (code: string, course) => (
        <Link to={generatePath(ROUTES.courseDetail, { courseId: course.id })}>
          {code}
        </Link>
      ),
    },
    {
      title: 'Tên học phần',
      dataIndex: 'courseName',
      key: 'courseName',
      sorter: true,
      sortOrder: sortOrderOf(query, 'courseName'),
      render: (name: string, course) => (
        <Flex gap={6} align="center" wrap>
          <span>{name}</span>
          {course.isCore && <Tag color="gold">Cốt lõi</Tag>}
        </Flex>
      ),
    },
    {
      title: 'Tín chỉ',
      dataIndex: 'credits',
      key: 'credits',
      width: 72,
      sorter: true,
      sortOrder: sortOrderOf(query, 'credits'),
      align: 'right',
    },
    {
      title: 'Loại',
      dataIndex: 'courseType',
      width: 96,
      responsive: ['lg'],
      render: (type: CourseType) => COURSE_TYPE_LABELS[type],
    },
    {
      title: 'Khối kiến thức',
      dataIndex: ['knowledgeBlock', 'blockName'],
      width: lg ? 170 : 120,
      ellipsis: true,
      render: (name?: string) => formatEmpty(name, '—'),
    },
    {
      title: 'Phụ trách',
      key: 'ownership',
      children: [
        {
          title: 'Khoa',
          dataIndex: ['ownerFaculty', 'unitName'],
          width: lg ? 155 : 115,
          ellipsis: true,
        },
        {
          title: 'Nhóm chuyên môn',
          dataIndex: ['ownerGroup', 'groupName'],
          width: 165,
          responsive: ['lg'],
          hidden: !lg,
          ellipsis: true,
          render: (name?: string) => formatEmpty(name, 'Chưa gán'),
        },
      ],
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 112,
      render: (status: CourseStatus) => <CourseStatusTag status={status} />,
    },
  ];
  if (isError)
    return (
      <Result
        status="error"
        title="Không thể tải danh mục học phần"
        extra={[
          <Button
            key="retry"
            loading={isFetching}
            onClick={() => void refetch()}
          >
            Thử lại
          </Button>,
          <Button key="reset" onClick={() => setQuery(INITIAL_QUERY)}>
            Xóa bộ lọc
          </Button>,
        ]}
      />
    );
  return (
    <Flex vertical gap="middle">
      <PageHeader
        title="Danh mục học phần"
        subtitle="Excel gồm các học phần chưa hủy trong phạm vi của bạn. Chỉ bộ lọc khoa áp dụng cho tệp xuất."
        actions={
          <Flex gap="small" wrap>
            <Button
              icon={<DownloadOutlined />}
              loading={exporting}
              onClick={() => void handleExport()}
            >
              Xuất Excel thống kê
            </Button>
            {canCreateCourse && (
              <Button type="primary" onClick={() => setCreateOpen(true)}>
                Thêm học phần
              </Button>
            )}
          </Flex>
        }
      />
      <SectionNav section="courses" />
      <CourseFilters value={query} onChange={applyFilters} />
      <Table<CourseSummary>
        rowKey="id"
        tableLayout="fixed"
        columns={columns}
        dataSource={data?.items ?? []}
        loading={isFetching}
        scroll={{ x: lg ? 1106 : 690 }}
        locale={{ emptyText: 'Chưa có học phần' }}
        pagination={{
          current: query.page,
          pageSize: query.pageSize,
          total: data?.total ?? 0,
          pageSizeOptions: PAGE_SIZE_OPTIONS,
          showSizeChanger: true,
          showTotal: (total) => `${total} học phần`,
        }}
        onChange={(pagination, _filters, sorter) =>
          setQuery((current) => toCourseQuery(current, pagination, sorter))
        }
      />
      <CourseFormModal open={createOpen} onClose={() => setCreateOpen(false)} />
    </Flex>
  );
}

import { useCallback } from 'react';
import { useUrlQuery } from '../../../shared/hooks/useUrlQuery';
import { Button, Flex, Result, Table, Tag } from 'antd';
import type { TableColumnsType, TableProps } from 'antd';
import { Link, generatePath, useNavigate } from 'react-router';
import { ROUTES } from '../../../routes';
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
import { CourseStatusTag } from '../components/CourseStatusTag';
import {
  COURSE_TYPE_LABELS,
  FOREIGN_COURSE_LABEL,
} from '../constants/courseLabels';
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
  const [query, setQuery] = useUrlQuery<CourseQuery>(
    INITIAL_QUERY,
    QUERY_KINDS,
  );
  const { data, isFetching, isError } = useCourseList(query);
  const { data: me } = useMe();
  const canEdit = useCan(PERMISSIONS.courseEdit);
  const hasRoles = Array.isArray(me?.roles) && me.roles.length > 0;
  const canCreateCourse =
    canEdit && (!hasRoles || me.roles.some((role) => role.roleCode === 'R1'));
  const navigate = useNavigate();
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
      width: 88,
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
      width: 240,
      sorter: true,
      sortOrder: sortOrderOf(query, 'courseName'),
      render: (name: string, course) => (
        <Flex align="center" gap={8} wrap>
          <span>{name}</span>
          {course.isForeign && (
            <Tag style={{ marginInlineEnd: 0 }}>{FOREIGN_COURSE_LABEL}</Tag>
          )}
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
      render: (type: CourseType) => COURSE_TYPE_LABELS[type],
    },
    {
      title: 'Phụ trách',
      key: 'ownership',
      children: [
        {
          title: 'Khoa',
          dataIndex: ['ownerFaculty', 'unitName'],
          width: 185,
          ellipsis: true,
        },
        {
          title: 'Nhóm chuyên môn',
          dataIndex: ['ownerGroup', 'groupName'],
          width: 205,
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
    return <Result status="error" title="Không thể tải danh mục học phần" />;
  return (
    <Flex vertical gap="middle">
      <PageHeader
        title="Danh mục học phần"
        actions={
          <>
            {canCreateCourse && (
              <Button
                type="primary"
                onClick={() => void navigate(ROUTES.courseNew)}
              >
                Thêm học phần
              </Button>
            )}
          </>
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
        scroll={{ x: 960 }}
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
    </Flex>
  );
}

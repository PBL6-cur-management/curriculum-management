import { Button, Flex, Result, Tooltip, Typography } from 'antd';
import type { TableColumnsType } from 'antd';
import { useCallback } from 'react';
import { useUrlQuery } from '../../../shared/hooks/useUrlQuery';
import { generatePath, Link } from 'react-router';
import { ROUTES } from '../../../routes';
import { DEFAULT_PAGE_SIZE } from '../../../shared/api/pagination';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { useCan } from '../../../shared/auth/useCan';
import { RequestStatusTag } from '../../../shared/change-requests/RequestStatusTag';
import type {
  ChangeRequestQuery,
  ChangeRequestSummary,
} from '../api/changeRequests';
import { ChangeRequestFilters } from '../components/ChangeRequestFilters';
import { TargetCell } from '../components/TargetCell';
import {
  NO_MATCHING_REQUESTS,
  NO_REQUESTS,
  APPROVAL_LEVEL_LABELS,
  REQUEST_TYPE_SHORT_LABELS,
} from '../constants/changeRequestLabels';
import { useChangeRequests } from '../hooks/useChangeRequests';
import { DataTable, PageHeader } from '../../../shared/design-system';
import styles from './ChangeRequestListPage.module.css';

const INITIAL_QUERY: ChangeRequestQuery = {
  page: 1,
  pageSize: DEFAULT_PAGE_SIZE,
};
const FILTER_KEYS = [
  'status',
  'requestType',
  'origin',
  'createdById',
  'mine',
  'minDaysWaiting',
] as const;
const QUERY_KINDS = {
  page: 'number',
  pageSize: 'number',
  mine: 'boolean',
  minDaysWaiting: 'number',
} as const;

const APPROVAL_LEVELS: Partial<
  Record<ChangeRequestSummary['status'], 1 | 2 | 3 | 4>
> = {
  PENDING_COORDINATOR: 1,
  PENDING_DIRECTOR: 2,
  PENDING_FACULTY_LEADERSHIP: 3,
  PENDING_ACADEMIC_OFFICE: 4,
};

const COLUMNS: TableColumnsType<ChangeRequestSummary> = [
  {
    title: 'Mã',
    dataIndex: 'requestCode',
    width: 120,
    onCell: () => ({ style: { whiteSpace: 'nowrap' } }),
    render: (code: string, request) => (
      <Link
        to={generatePath(ROUTES.changeRequestDetail, { requestId: request.id })}
      >
        {code}
      </Link>
    ),
  },
  {
    title: 'Loại',
    dataIndex: 'requestType',
    width: 130,
    render: (type: ChangeRequestSummary['requestType']) =>
      REQUEST_TYPE_SHORT_LABELS[type],
  },
  {
    title: 'Đối tượng',
    dataIndex: 'target',
    width: 220,
    render: (target: ChangeRequestSummary['target']) => (
      <TargetCell target={target} />
    ),
  },
  {
    title: 'Tiêu đề',
    dataIndex: 'title',
    width: 240,
    ellipsis: { showTitle: true },
  },
  {
    title: 'Trạng thái',
    width: 145,
    className: styles.status,
    render: (_value, request) => (
      <Flex vertical gap={4}>
        <RequestStatusTag status={request.status} />
        {request.submissionRound > 1 && (
          <Typography.Text type="secondary">
            lần {request.submissionRound}
          </Typography.Text>
        )}
      </Flex>
    ),
  },
  {
    title: 'Cấp duyệt',
    width: 110,
    onCell: () => ({ style: { fontVariantNumeric: 'tabular-nums' } }),
    render: (_value, request) => {
      const level = APPROVAL_LEVELS[request.status];
      return (
        <Flex vertical gap={4}>
          {level && (
            <Tooltip title={APPROVAL_LEVEL_LABELS[level]}>
              <span>Cấp {level}</span>
            </Tooltip>
          )}
          <Typography.Text type="secondary">
            {request.daysWaiting === null ? (
              'Không chờ'
            ) : (
              <>
                <span>{request.daysWaiting}</span> ngày chờ
              </>
            )}
          </Typography.Text>
        </Flex>
      );
    },
  },
  {
    title: 'Thao tác',
    width: 84,
    render: (_value, request) => (
      <Link
        to={generatePath(ROUTES.changeRequestDetail, { requestId: request.id })}
        aria-label={`Xem đề xuất ${request.requestCode}`}
      >
        Xem
      </Link>
    ),
  },
];

// MH-38: the requests of the caller and the submitted ones inside their scope (D9).
export function ChangeRequestListPage() {
  const [query, setQuery] = useUrlQuery<ChangeRequestQuery>(
    INITIAL_QUERY,
    QUERY_KINDS,
  );
  const { data, isFetching, isError } = useChangeRequests(query);
  const canCreate = useCan(PERMISSIONS.changeRequestCreate);
  const canCreateOrganizational = useCan(
    PERMISSIONS.changeRequestCreateOrganizational,
  );
  const applyFilters = useCallback(
    (filters: Partial<ChangeRequestQuery>) =>
      setQuery((current) => ({ ...current, ...filters, page: 1 })),
    [setQuery],
  );
  if (isError)
    return <Result status="error" title="Không thể tải danh sách đề xuất" />;
  return (
    <Flex vertical gap="middle">
      <PageHeader
        title="Đề xuất thay đổi"
        actions={
          <>
            {canCreateOrganizational && (
              <Link to={ROUTES.changeRequestOrganizationalNew}>
                <Button>Đề xuất tổ chức</Button>
              </Link>
            )}
            {canCreate && (
              <Link to={ROUTES.changeRequestNew}>
                <Button type="primary">Tạo đề xuất</Button>
              </Link>
            )}
          </>
        }
      />
      <ChangeRequestFilters value={query} onChange={applyFilters} />
      <DataTable<ChangeRequestSummary>
        rowKey="id"
        columns={COLUMNS}
        tableLayout="fixed"
        scroll={{ x: 1040 }}
        dataSource={data?.items ?? []}
        total={data?.total ?? 0}
        page={query.page ?? 1}
        pageSize={query.pageSize}
        loading={isFetching}
        emptyText={
          FILTER_KEYS.some((key) => query[key] !== undefined)
            ? NO_MATCHING_REQUESTS
            : NO_REQUESTS
        }
        onPageChange={(page, pageSize) =>
          setQuery((current) => ({ ...current, page, pageSize }))
        }
      />
    </Flex>
  );
}

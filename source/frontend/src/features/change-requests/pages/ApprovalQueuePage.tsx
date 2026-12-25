import { useState } from 'react';
import { ScopeCodes } from '../components/ScopeCodes';
import { Flex, Input, Result, Select, Table, Tag, Typography } from 'antd';
import type { TableColumnsType } from 'antd';
import { useUrlQuery } from '../../../shared/hooks/useUrlQuery';
import { generatePath, Link } from 'react-router';
import { ROUTES } from '../../../routes';
import { RequestStatusTag } from '../../../shared/change-requests/RequestStatusTag';
import type {
  ApprovalQueueItem,
  ApprovalQueueQuery,
} from '../api/changeRequests';
import { NO_QUEUE } from '../constants/approvalLabels';
import {
  APPROVAL_LEVEL_LABELS,
  REQUEST_TYPE_LABELS,
} from '../constants/changeRequestLabels';
import { useApprovalQueue } from '../hooks/useApprovals';
import { formatDateTime } from '../utils/format';
import {
  FilterBar,
  PageHeader,
  SummaryStrip,
  type SummaryItem,
} from '../../../shared/design-system';
import { REQUEST_STATUS_LABELS } from '../../../shared/change-requests/requestStatus';

const COLUMNS: TableColumnsType<ApprovalQueueItem> = [
  {
    title: 'Mã',
    dataIndex: 'requestCode',
    width: 128,
    onCell: () => ({ style: { whiteSpace: 'nowrap' } }),
    render: (code: string, item) => (
      <Link
        style={{ whiteSpace: 'nowrap' }}
        to={generatePath(ROUTES.changeRequestDetail, {
          requestId: item.requestId,
        })}
      >
        {code}
      </Link>
    ),
  },
  { title: 'Tiêu đề', dataIndex: 'title' },
  {
    title: 'Loại',
    dataIndex: 'requestType',
    render: (type: ApprovalQueueItem['requestType']) =>
      REQUEST_TYPE_LABELS[type],
  },
  {
    title: 'Cấp',
    dataIndex: 'status',
    render: (status: ApprovalQueueItem['status']) => (
      <RequestStatusTag status={status} />
    ),
  },
  {
    title: 'Phạm vi duyệt',
    dataIndex: 'standsFor',
    // F-25: a row reached through a grant names whose level it is.
    render: (standsFor: string | null, item) => (
      <Flex gap={4} wrap align="center">
        {standsFor ? (
          <ScopeCodes
            codes={standsFor.split(', ')}
            noun={
              item.approvalLevel === 1
                ? 'nhóm'
                : item.approvalLevel === 3
                  ? 'khoa'
                  : 'CTĐT'
            }
          />
        ) : (
          <Typography.Text type="secondary">
            {SCHOOL_WIDE_SCOPE_LABEL}
          </Typography.Text>
        )}
        {item.delegatedFor.map((ref) => (
          <Tag
            key={ref.delegationId}
            color="purple"
            style={{
              maxWidth: '100%',
              whiteSpace: 'normal',
              overflowWrap: 'anywhere',
              marginInlineEnd: 0,
              height: 'auto',
              lineHeight: 1.35,
            }}
          >
            Duyệt thay {ref.delegator.fullName}
          </Tag>
        ))}
      </Flex>
    ),
  },
  { title: 'Người tạo', dataIndex: ['createdBy', 'fullName'] },
  {
    title: 'Ngày gửi',
    dataIndex: 'submittedAt',
    render: (iso: string) => formatDateTime(iso),
  },
  {
    title: 'Số ngày chờ',
    dataIndex: 'daysWaiting',
    defaultSortOrder: 'descend',
    sorter: (a, b) => a.daysWaiting - b.daysWaiting,
  },
];

// Fallback when a request has no specific program, course, subject group or faculty code.
const SCHOOL_WIDE_SCOPE_LABEL = 'Toàn trường';

const TYPE_OPTIONS = Object.entries(REQUEST_TYPE_LABELS).map(
  ([value, label]) => ({ value, label }),
);

const LEVEL_OPTIONS = ([1, 2, 3, 4] as const).map((level) => ({
  value: level,
  label: `Cấp ${level} — ${APPROVAL_LEVEL_LABELS[level]}`,
}));

// How much waits, and at which level, before reading the rows.
function QueueSummary({ items }: { items: ApprovalQueueItem[] }) {
  const byLevel = new Map<ApprovalQueueItem['status'], number>();
  for (const item of items)
    byLevel.set(item.status, (byLevel.get(item.status) ?? 0) + 1);
  const longest = Math.max(...items.map((item) => item.daysWaiting));
  const summary: SummaryItem[] = [
    { label: 'Đang chờ', value: items.length },
    ...[...byLevel].map(([status, count]) => ({
      label: REQUEST_STATUS_LABELS[status],
      value: count,
    })),
    { label: 'Chờ lâu nhất', value: `${longest} ngày` },
  ];
  return <SummaryStrip label="Tóm tắt hàng chờ" items={summary} />;
}

const NO_FILTERS: ApprovalQueueQuery = {};

// MH-42: what waits for the caller, longest first (US-061).
export function ApprovalQueuePage() {
  const [query, setQuery] = useUrlQuery<ApprovalQueueQuery>(NO_FILTERS);
  const [searchText, setSearchText] = useState('');
  const [levelFilter, setLevelFilter] = useState<number | undefined>();
  const { data, isLoading, isError } = useApprovalQueue(query);
  if (isError)
    return <Result status="error" title="Không thể tải hàng chờ duyệt" />;
  const normalizedSearch = searchText.trim().toLowerCase();
  const filtered = (data ?? []).filter((item) => {
    if (levelFilter !== undefined && item.approvalLevel !== levelFilter) {
      return false;
    }
    if (
      normalizedSearch &&
      !item.requestCode.toLowerCase().includes(normalizedSearch) &&
      !item.title.toLowerCase().includes(normalizedSearch)
    ) {
      return false;
    }
    return true;
  });
  return (
    <Flex vertical gap="middle">
      <PageHeader title="Chờ tôi duyệt" />
      {data && data.length > 0 && <QueueSummary items={data} />}
      <FilterBar>
        <Input
          allowClear
          aria-label="Tìm theo mã hoặc tiêu đề"
          placeholder="Tìm theo mã hoặc tiêu đề"
          style={{ width: 260 }}
          value={searchText}
          onChange={(event) => setSearchText(event.target.value)}
        />
        <Select
          allowClear
          aria-label="Loại đề xuất"
          placeholder="Loại đề xuất"
          style={{ width: 260 }}
          value={query.requestType}
          options={TYPE_OPTIONS}
          onChange={(requestType) =>
            setQuery((current) => ({
              ...current,
              requestType: requestType as ApprovalQueueQuery['requestType'],
            }))
          }
        />
        <Select
          allowClear
          aria-label="Cấp duyệt"
          placeholder="Cấp duyệt"
          style={{ width: 240 }}
          value={levelFilter}
          options={LEVEL_OPTIONS}
          onChange={(value) => setLevelFilter(value)}
        />
      </FilterBar>
      <Table<ApprovalQueueItem>
        rowKey="requestId"
        loading={isLoading}
        columns={COLUMNS}
        dataSource={filtered}
        scroll={{ x: 'max-content' }}
        pagination={false}
        locale={{ emptyText: NO_QUEUE }}
      />
    </Flex>
  );
}

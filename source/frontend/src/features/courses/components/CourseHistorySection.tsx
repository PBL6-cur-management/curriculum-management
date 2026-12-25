import { CheckCircleOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Flex, Table, Tag, Typography } from 'antd';
import type { TableColumnsType } from 'antd';
import { generatePath, Link } from 'react-router';
import { ROUTES } from '../../../routes';
import { REQUEST_TYPE_SHORT_LABELS } from '../../change-requests/constants/changeRequestLabels';
import {
  REQUEST_STATUS_COLORS,
  REQUEST_STATUS_LABELS,
} from '../../../shared/change-requests/requestStatus';
import type { CourseHistory } from '../api/courses';
import { useCourseHistory } from '../hooks/useCourses';

type RevisionItem = CourseHistory['revisions'][number];
type RequestItem = CourseHistory['changeRequests'][number];

interface CourseHistorySectionProps {
  courseId: string;
  canViewSyllabus?: boolean;
  canViewRequests?: boolean;
}

export function CourseHistorySection({
  courseId,
  canViewSyllabus,
  canViewRequests,
}: CourseHistorySectionProps) {
  const { data, isPending, isError, refetch } = useCourseHistory(courseId);

  if (isError) {
    return (
      <Alert
        type="error"
        showIcon
        title="Không tải được lịch sử học phần."
        action={
          <Button size="small" onClick={() => void refetch()}>
            Thử lại
          </Button>
        }
      />
    );
  }

  const revisionColumns: TableColumnsType<RevisionItem> = [
    {
      title: 'Phiên bản ĐCCT',
      width: 220,
      render: (_v, row) => (
        <Flex align="center" gap={8} wrap="nowrap">
          <Typography.Text strong style={{ whiteSpace: 'nowrap' }}>
            {row.revisionNumber != null
              ? `Lần ${row.revisionNumber}`
              : 'Bản nháp'}
          </Typography.Text>
          {row.isActive && row.status === 'PUBLISHED' && (
            <Tag
              color="success"
              icon={<CheckCircleOutlined />}
              style={{ marginInlineEnd: 0, whiteSpace: 'nowrap' }}
            >
              Đang hiệu lực
            </Tag>
          )}
        </Flex>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 140,
      render: (status: RevisionItem['status']) => {
        if (status === 'PENDING') return <Tag color="gold">Chờ hiệu lực</Tag>;
        if (status === 'PUBLISHED')
          return <Tag color="green">Đang áp dụng</Tag>;
        if (status === 'HISTORICAL') return <Tag color="default">Lịch sử</Tag>;
        return <Tag color="processing">Bản nháp</Tag>;
      },
    },
    {
      title: 'Học kỳ hiệu lực',
      dataIndex: 'effectiveSemesterCode',
      width: 140,
      render: (v: string | null) => v ?? '—',
    },
    {
      title: 'Ngày phê duyệt',
      dataIndex: 'approvedDate',
      width: 140,
      render: (v: string | null) => v ?? '—',
    },
    {
      title: 'Văn bản phê duyệt',
      dataIndex: 'documentNumber',
      width: 180,
      render: (v: string | null) => v ?? '—',
    },
    {
      title: 'Đề xuất gốc',
      minWidth: 200,
      render: (_v, row) =>
        row.originRequestId && canViewRequests ? (
          <Link
            to={generatePath(ROUTES.changeRequestDetail, {
              requestId: row.originRequestId,
            })}
          >
            {row.originRequestCode} — {row.originRequestTitle}
          </Link>
        ) : (
          (row.originRequestCode ?? '—')
        ),
    },
  ];

  const requestColumns: TableColumnsType<RequestItem> = [
    {
      title: 'Mã đề xuất',
      width: 115,
      render: (_v, row) =>
        canViewRequests ? (
          <Link
            to={generatePath(ROUTES.changeRequestDetail, { requestId: row.id })}
          >
            {row.requestCode}
          </Link>
        ) : (
          row.requestCode
        ),
    },
    {
      title: 'Loại thay đổi',
      dataIndex: 'requestType',
      width: 140,
      render: (type: RequestItem['requestType']) =>
        REQUEST_TYPE_SHORT_LABELS[type] ?? type,
    },
    {
      title: 'Tiêu đề',
      dataIndex: 'title',
      ellipsis: true,
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 170,
      render: (status: RequestItem['status']) => (
        <Tag
          color={REQUEST_STATUS_COLORS[status]}
          style={{
            maxWidth: '100%',
            whiteSpace: 'normal',
            overflowWrap: 'anywhere',
            marginInlineEnd: 0,
            height: 'auto',
            lineHeight: 1.35,
          }}
        >
          {REQUEST_STATUS_LABELS[status]}
        </Tag>
      ),
    },
    {
      title: 'Người đề xuất',
      dataIndex: 'createdByName',
      width: 116,
    },
    {
      title: 'Ngày phê duyệt',
      dataIndex: 'approvedDate',
      width: 110,
      render: (v: string | null) => v ?? '—',
    },
    {
      title: 'Học kỳ áp dụng',
      dataIndex: 'effectiveSemesterCode',
      width: 130,
      render: (v: string | null) => v ?? '—',
    },
  ];

  return (
    <Flex vertical gap="middle">
      <Card
        title="Các phiên bản Đề cương chi tiết của học phần"
        extra={
          canViewSyllabus && (
            <Link to={generatePath(ROUTES.syllabus, { courseId })}>
              Mở trang Đề cương riêng
            </Link>
          )
        }
      >
        <Table<RevisionItem>
          rowKey="id"
          size="small"
          loading={isPending}
          pagination={false}
          scroll={{ x: 'max-content' }}
          columns={revisionColumns}
          dataSource={data?.revisions ?? []}
          locale={{ emptyText: 'Chưa có phiên bản đề cương chi tiết nào.' }}
        />
      </Card>
      <Card title="Các đề xuất điều chỉnh đã phê duyệt hoặc có hiệu lực">
        <Table<RequestItem>
          rowKey="id"
          size="small"
          loading={isPending}
          pagination={{ pageSize: 10 }}
          scroll={{ x: 900 }}
          columns={requestColumns}
          dataSource={data?.changeRequests ?? []}
          locale={{
            emptyText: 'Chưa có đề xuất điều chỉnh nào được phê duyệt.',
          }}
        />
      </Card>
    </Flex>
  );
}

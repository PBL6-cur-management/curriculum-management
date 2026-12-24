import {
  Alert,
  Button,
  Card,
  Flex,
  Popconfirm,
  Skeleton,
  Table,
  App,
  Typography,
} from 'antd';
import type { TableColumnsType } from 'antd';
import { useCallback, useId, useMemo, useState } from 'react';
import { Link, generatePath } from 'react-router';
import { ROUTES } from '../../../routes';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { useCan } from '../../../shared/auth/useCan';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import type { CourseDetail } from '../api/courses';
import {
  useCourseRelations,
  useDeleteCourseRelation,
} from '../hooks/useCourseRelations';
import { AddRelationModal } from './AddRelationModal';
import { CourseRelationGraph } from './CourseRelationGraph';
import {
  rowMatchesQuery,
  toRelationRow,
  type RelationRow,
} from './courseRelationLayout';
import { CourseStatusTag } from './CourseStatusTag';
import { MinScoreCell } from './MinScoreCell';

interface CourseRelationsSectionProps {
  course: CourseDetail;
}

export function CourseRelationsSection({
  course,
}: CourseRelationsSectionProps) {
  const {
    data: relations,
    isPending,
    error,
    refetch,
  } = useCourseRelations(course.id);
  const [adding, setAdding] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const [unavailable, setUnavailable] = useState(false);
  const showFallback = useCallback(() => {
    setUnavailable(true);
    setQuery('');
  }, []);
  const tableId = useId();
  const canAdd =
    useCan(PERMISSIONS.courseRelationEdit) && course.status !== 'CANCELLED';
  // Row actions follow the same permission as the add button, plus the server's editPath.
  const canDelete = canAdd;
  const { message } = App.useApp();
  const remove = useDeleteCourseRelation();
  const rows = useMemo(
    () =>
      relations?.map((relation) => toRelationRow(relation, course.id)) ?? [],
    [relations, course.id],
  );
  const visibleRows = useMemo(
    () => rows.filter((row) => rowMatchesQuery(row, query)),
    [rows, query],
  );
  const hasGraph =
    rows.length > 0 || Boolean(course.equivalenceGroup?.members.length);
  const collapsible = rows.length > 3 && !unavailable;

  // An edit that must go through a request uses the page's "Tạo đề xuất" (already prefilled for
  // relations); rows only carry the direct delete.
  const anyDirect =
    canDelete && rows.some(({ relation }) => relation.editPath === 'DIRECT');
  const columns: TableColumnsType<RelationRow> = [
    { title: 'Quan hệ', dataIndex: 'label' },
    {
      title: 'Học phần',
      render: (_value, { other }) => (
        <>
          <Link to={generatePath(ROUTES.courseDetail, { courseId: other.id })}>
            {other.courseCode} — {other.courseName}
          </Link>
          {/* Only a course no longer in use is worth flagging. */}
          {other.status !== 'ACTIVE' && (
            <>
              {' '}
              <CourseStatusTag status={other.status} />
            </>
          )}
        </>
      ),
    },
    {
      title: 'Ngưỡng điểm',
      render: (_value, { relation }) => <MinScoreCell relation={relation} />,
    },
    {
      title: 'Thao tác',
      render: (_value, { relation }) => {
        if (!canDelete || relation.editPath !== 'DIRECT') return null;
        return (
          <Popconfirm
            title="Xóa quan hệ này?"
            okText="Xóa"
            cancelText="Hủy"
            okButtonProps={{ danger: true }}
            onConfirm={() =>
              remove.mutateAsync(relation.id).catch((reason: unknown) => {
                void message.error(
                  errorMessage(reason, 'Không xóa được quan hệ.'),
                );
              })
            }
          >
            <Button type="link" danger size="small">
              Xóa
            </Button>
          </Popconfirm>
        );
      },
    },
  ];

  return (
    <Card
      title="Quan hệ học phần"
      styles={{ title: { whiteSpace: 'normal' } }}
      extra={
        canAdd && <Button onClick={() => setAdding(true)}>Thêm quan hệ</Button>
      }
    >
      {isPending ? (
        <Skeleton active title={false} paragraph={{ rows: 2 }} />
      ) : error ? (
        <Alert
          type="error"
          showIcon
          title={errorMessage(error, 'Không tải được quan hệ học phần.')}
          action={<Button onClick={() => void refetch()}>Thử lại</Button>}
        />
      ) : !hasGraph ? (
        <Typography.Text type="secondary">Chưa có quan hệ nào</Typography.Text>
      ) : (
        <Flex vertical gap="small">
          {unavailable ? (
            <Typography.Text type="secondary">
              Không thể hiển thị sơ đồ. Xem chi tiết trong danh sách bên dưới.
            </Typography.Text>
          ) : (
            <CourseRelationGraph
              course={course}
              rows={rows}
              onUnavailable={showFallback}
              query={query}
              onQueryChange={setQuery}
            />
          )}
          {collapsible && (
            <Flex>
              <Button
                aria-controls={tableId}
                aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}
              >
                {expanded
                  ? 'Thu gọn bảng quan hệ'
                  : `Xem bảng quan hệ (${visibleRows.length})`}
              </Button>
            </Flex>
          )}
          {rows.length > 0 && (
            <div id={tableId} hidden={collapsible && !expanded}>
              {(!collapsible || expanded) && (
                <Table
                  rowKey={(row) => row.relation.id}
                  columns={anyDirect ? columns : columns.slice(0, -1)}
                  dataSource={visibleRows}
                  pagination={
                    visibleRows.length > 10
                      ? { pageSize: 10, showSizeChanger: false }
                      : false
                  }
                  scroll={{ x: anyDirect ? 620 : 480 }}
                />
              )}
            </div>
          )}
        </Flex>
      )}
      {adding && (
        <AddRelationModal course={course} onClose={() => setAdding(false)} />
      )}
    </Card>
  );
}

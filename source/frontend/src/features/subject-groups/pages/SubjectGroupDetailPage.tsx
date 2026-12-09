import { useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Flex,
  Result,
  Table,
  Tag,
  Typography,
} from 'antd';
import { generatePath, Link, useParams } from 'react-router';
import { ROUTES } from '../../../routes';
import { ApiError, withQuery } from '../../../shared/api/client';
import { useCan } from '../../../shared/auth/useCan';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import type { CourseSummary } from '../../courses/api/courses';
import { useCourseList } from '../../courses/hooks/useCourses';
import type { SubjectGroupMember } from '../api/subjectGroupAdmin';
import { AddMemberModal } from '../components/AddMemberModal';
import { MemberTable } from '../components/MemberTable';
import { useSubjectGroup } from '../hooks/useSubjectGroupAdmin';
import {
  GROUP_STATUS_COLORS,
  GROUP_STATUS_LABELS,
  NO_COORDINATOR_LABEL,
} from '../constants/subjectGroupLabels';
import { BackLink, PageSkeleton } from '../../../shared/design-system';

export function SubjectGroupDetailPage() {
  const { groupId = '' } = useParams();
  const canManage = useCan(PERMISSIONS.orgUnitManage);
  const { data: group, isPending, error } = useSubjectGroup(groupId);
  const courses = useCourseList({
    ownerGroupId: groupId,
    page: 1,
    pageSize: 10,
  });
  const [showHistory, setShowHistory] = useState(false);
  const [memberRole, setMemberRole] = useState<
    SubjectGroupMember['memberRole'] | null
  >(null);
  if (isPending) return <PageSkeleton />;
  if (!group) {
    if (error instanceof ApiError && error.status === 403)
      return <Result status="403" title="Nhóm này nằm ngoài phạm vi của bạn" />;
    return <Result status="404" title="Không tìm thấy nhóm chuyên môn" />;
  }
  const visibleRows = showHistory
    ? group.members
    : group.members.filter(
        (row) => row.state === 'ACTIVE' || row.state === 'SCHEDULED',
      );
  const activeCoordinatorIds = new Set([
    ...group.activeCoordinators.map((user) => user.id),
    ...group.members
      .filter(
        (row) => row.memberRole === 'COORDINATOR' && row.state === 'ACTIVE',
      )
      .map((row) => row.lecturer.id),
  ]);
  const managedCourses = Array.isArray(courses.data?.items)
    ? courses.data.items
    : [];
  const managedCourseTotal =
    typeof courses.data?.total === 'number'
      ? courses.data.total
      : managedCourses.length;
  return (
    <Flex vertical gap="middle">
      <BackLink to={ROUTES.subjectGroups}>Nhóm chuyên môn</BackLink>
      <Card
        title={
          <>
            {group.groupName}{' '}
            <Typography.Text type="secondary">
              ({group.groupCode})
            </Typography.Text>{' '}
            <Tag color={GROUP_STATUS_COLORS[group.status]}>
              {GROUP_STATUS_LABELS[group.status]}
            </Tag>
          </>
        }
      >
        <Typography.Paragraph>{group.faculty.unitName}</Typography.Paragraph>
        {group.status === 'ACTIVE' && !group.hasActiveCoordinator && (
          <Alert type="warning" title={NO_COORDINATOR_LABEL} />
        )}
        {canManage && group.status === 'ACTIVE' && (
          <Flex gap={8}>
            <Button onClick={() => setMemberRole('MEMBER')}>
              Thêm thành viên
            </Button>
            <Button onClick={() => setMemberRole('COORDINATOR')}>
              Chỉ định Điều phối
            </Button>
          </Flex>
        )}
      </Card>
      <label>
        <input
          type="checkbox"
          checked={showHistory}
          onChange={(event) => setShowHistory(event.target.checked)}
        />{' '}
        Hiện cả dòng đã hết hạn/thu hồi
      </label>
      <Card title="Điều phối">
        <MemberTable
          groupId={group.id}
          rows={visibleRows.filter((row) => row.memberRole === 'COORDINATOR')}
          canManage={canManage}
          activeCoordinatorIds={activeCoordinatorIds}
        />
      </Card>
      <Card title="Thành viên">
        <MemberTable
          groupId={group.id}
          rows={visibleRows.filter((row) => row.memberRole === 'MEMBER')}
          canManage={canManage}
          activeCoordinatorIds={activeCoordinatorIds}
        />
      </Card>
      <Card
        title={`Học phần phụ trách (${managedCourseTotal})`}
        extra={
          <Link to={withQuery(ROUTES.courses, { ownerGroupId: group.id })}>
            <Button type="link" style={{ paddingInline: 0 }}>
              Xem tất cả học phần
            </Button>
          </Link>
        }
      >
        <Table<CourseSummary>
          rowKey="id"
          size="small"
          pagination={false}
          loading={courses.isPending}
          dataSource={managedCourses}
          locale={{
            emptyText: 'Nhóm chuyên môn chưa phụ trách học phần nào.',
          }}
          columns={[
            {
              title: 'Mã học phần',
              dataIndex: 'courseCode',
              width: 140,
              render: (code: string, row) => (
                <Link
                  to={generatePath(ROUTES.courseDetail, { courseId: row.id })}
                >
                  {code}
                </Link>
              ),
            },
            { title: 'Tên học phần', dataIndex: 'courseName' },
            {
              title: 'Khối kiến thức',
              dataIndex: ['knowledgeBlock', 'blockName'],
              width: 180,
              render: (name?: string) => name ?? '—',
            },
            {
              title: 'Tín chỉ',
              dataIndex: 'credits',
              width: 90,
              align: 'right',
            },
          ]}
        />
      </Card>
      <AddMemberModal
        groupId={group.id}
        memberRole={memberRole}
        members={group.members}
        onClose={() => setMemberRole(null)}
      />
    </Flex>
  );
}

import { useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Checkbox,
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
  const canManage = useCan(PERMISSIONS.orgUnitManage, {
    excludePublicDemo: true,
  });
  const canViewCourses = useCan(PERMISSIONS.courseView);
  const {
    data: group,
    isPending,
    isFetching,
    isFetchedAfterMount,
    error,
  } = useSubjectGroup(groupId);
  const [showHistory, setShowHistory] = useState(false);
  const [memberRole, setMemberRole] = useState<
    SubjectGroupMember['memberRole'] | null
  >(null);
  if (isPending || (isFetching && !isFetchedAfterMount))
    return <PageSkeleton />;
  if (error || !group) {
    if (error instanceof ApiError && error.status === 403)
      return <Result status="403" title="Nhóm này nằm ngoài phạm vi của bạn" />;
    if (error && !(error instanceof ApiError && error.status === 404))
      return (
        <Result
          status="error"
          title="Không tải được thông tin nhóm chuyên môn"
        />
      );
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
  return (
    <Flex vertical gap={14}>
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
      <Checkbox
        checked={showHistory}
        onChange={(event) => setShowHistory(event.target.checked)}
      >
        Hiện cả dòng đã hết hạn/thu hồi
      </Checkbox>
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
      {canViewCourses && <GroupCourses groupId={group.id} />}
      <AddMemberModal
        key={memberRole ?? 'closed'}
        groupId={group.id}
        memberRole={memberRole}
        members={group.members}
        onClose={() => setMemberRole(null)}
      />
    </Flex>
  );
}

interface GroupCoursesProps {
  groupId: string;
}

function GroupCourses({ groupId }: GroupCoursesProps) {
  const courses = useCourseList({
    ownerGroupId: groupId,
    page: 1,
    pageSize: 10,
  });
  if (courses.isError)
    return (
      <Alert type="error" showIcon title="Không tải được học phần phụ trách" />
    );
  const loading =
    courses.isPlaceholderData ||
    (courses.isFetching && !courses.isFetchedAfterMount);
  const managedCourses =
    !loading && Array.isArray(courses.data?.items) ? courses.data.items : [];
  const total = courses.data?.total ?? managedCourses.length;
  return (
    <Card
      title={loading ? 'Học phần phụ trách' : `Học phần phụ trách (${total})`}
      extra={
        <Link to={withQuery(ROUTES.courses, { ownerGroupId: groupId })}>
          Xem tất cả học phần
        </Link>
      }
    >
      <Table<CourseSummary>
        scroll={{ x: 'max-content' }}
        rowKey="id"
        size="small"
        pagination={false}
        loading={loading}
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
  );
}

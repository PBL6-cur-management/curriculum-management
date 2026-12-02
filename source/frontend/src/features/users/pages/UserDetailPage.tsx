import { Result } from 'antd';
import { useParams } from 'react-router';
import { ROUTES } from '../../../routes';
import { useUser } from '../hooks/useUsers';
import { UserInfoCard } from '../components/UserInfoCard';
import { RoleAssignmentsCard } from '../components/RoleAssignmentsCard';
import { UserSubjectGroupsCard } from '../components/UserSubjectGroupsCard';
import {
  BackLink,
  DetailPageLayout,
  PageSkeleton,
} from '../../../shared/design-system';

export function UserDetailPage() {
  const { userId = '' } = useParams();
  const { data: user, isPending, isError } = useUser(userId);
  if (isPending) return <PageSkeleton />;
  if (isError || !user)
    return <Result status="404" title="Không tìm thấy tài khoản" />;
  return (
    <DetailPageLayout>
      <BackLink to={ROUTES.users}>Tài khoản</BackLink>
      <UserInfoCard user={user} />
      <RoleAssignmentsCard userId={userId} />
      <UserSubjectGroupsCard userId={userId} />
    </DetailPageLayout>
  );
}

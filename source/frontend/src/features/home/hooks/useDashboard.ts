import { useQuery } from '@tanstack/react-query';
import { useMe } from '../../../shared/auth/useMe';
import { hasPermission, PERMISSIONS } from '../../../shared/auth/permissions';
import { useUnreadCount } from '../../../shared/notifications/useNotifications';
import {
  getApprovalQueue,
  listChangeRequests,
} from '../../change-requests/api/changeRequests';
import { CHANGE_REQUEST_QUERY_KEYS } from '../../change-requests/hooks/useChangeRequests';
import { fetchPrograms } from '../../programs/api/programs';
import { PROGRAM_QUERY_KEYS } from '../../programs/hooks/usePrograms';

const draftsQuery = {
  mine: true,
  status: 'DRAFT',
  page: 1,
  pageSize: 1,
} as const;
const programsQuery = { status: 'ACTIVE', page: 1, pageSize: 100 } as const;

export function useDashboard() {
  const { data: me } = useMe();
  const canViewRequests = hasPermission(me, PERMISSIONS.changeRequestView);
  const canApprove = canViewRequests && !!me?.canApprove;
  const canViewPrograms = hasPermission(me, PERMISSIONS.programView);
  const queue = useQuery({
    queryKey: CHANGE_REQUEST_QUERY_KEYS.queue({}),
    queryFn: () => getApprovalQueue({}),
    enabled: canApprove,
  });
  const drafts = useQuery({
    queryKey: CHANGE_REQUEST_QUERY_KEYS.list(draftsQuery),
    queryFn: () => listChangeRequests(draftsQuery),
    enabled: canViewRequests,
  });
  const programs = useQuery({
    queryKey: PROGRAM_QUERY_KEYS.list(programsQuery),
    queryFn: () => fetchPrograms(programsQuery),
    enabled: canViewPrograms,
  });
  const pending = programs.data?.items.flatMap((program) =>
    program.releasedVersions
      .filter((version) => version.status === 'PENDING')
      .map((version) => ({ programId: program.id, versionId: version.id })),
  );
  const unread = useUnreadCount();
  return {
    me,
    canViewRequests,
    canApprove,
    canViewPrograms,
    queue,
    drafts,
    programs,
    pending,
    unread,
  };
}

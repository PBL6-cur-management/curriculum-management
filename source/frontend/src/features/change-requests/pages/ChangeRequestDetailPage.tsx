import { RescheduleEffectiveSemesterModal } from '../../../shared/releases/RescheduleEffectiveSemesterModal';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { useCan } from '../../../shared/auth/useCan';
import { useRescheduleChangeRequest } from '../hooks/useApprovals';
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Flex,
  Popconfirm,
  Result,
  Tag,
  App,
} from 'antd';
import { useState } from 'react';
import { generatePath, Link, useNavigate, useParams } from 'react-router';
import { ROUTES } from '../../../routes';
import { ApiError } from '../../../shared/api/client';
import { RequestStatusTag } from '../../../shared/change-requests/RequestStatusTag';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import { semesterLabel } from '../../../shared/releases/semesters';
import type { ChangeRequestDetail } from '../api/changeRequests';
import { ApprovalHistory } from '../components/ApprovalHistory';
import { ApprovalPanel } from '../components/ApprovalPanel';
import { CommentsCard } from '../components/CommentsCard';
import { ConflictAlert } from '../components/ConflictAlert';
import { DocumentsCard } from '../components/DocumentsCard';
import { ReleaseCard } from '../components/ReleaseCard';
import { RequestDiff } from '../components/RequestDiff';
import { StepProgress } from '../components/StepProgress';
import { SubmitConfirmModal } from '../components/SubmitConfirmModal';
import {
  ORIGIN_LABELS,
  REQUEST_TYPE_LABELS,
  TARGET_TYPE_LABELS,
  WITHDRAW_CONFIRM,
} from '../constants/changeRequestLabels';
import {
  useChangeRequest,
  useWithdrawChangeRequest,
} from '../hooks/useChangeRequests';
import {
  COURSE_CHANGE_NOTICE,
  COURSE_CHANGE_TYPES,
} from '../constants/courseChangeNotice';
import { formatDateTime } from '../utils/format';
import {
  BackLink,
  EmptyState,
  PageHeader,
  PageSkeleton,
} from '../../../shared/design-system';

// Where the target lives; null when the viewer has no screen for it.
function targetLink(request: ChangeRequestDetail): string | null {
  const { targetType, id } = request.target;
  if (targetType === 'COURSE')
    return generatePath(ROUTES.courseDetail, { courseId: id });
  if (targetType === 'PROGRAM')
    return generatePath(ROUTES.programDetail, { programId: id });
  return generatePath(ROUTES.subjectGroupDetail, { groupId: id });
}

// MH-41: the request as everyone with visibility reads it, with the approval panel for whoever may decide.
export function ChangeRequestDetailPage() {
  const { requestId = '' } = useParams();
  const navigate = useNavigate();
  const { message } = App.useApp();
  const { data: request, isPending, error } = useChangeRequest(requestId);
  const withdraw = useWithdrawChangeRequest(requestId);
  const [confirmingSubmit, setConfirmingSubmit] = useState(false);
  const canPublish = useCan(PERMISSIONS.versionPublish);
  const reschedule = useRescheduleChangeRequest(requestId);
  const [editingId, setEditingId] = useState<string | null>(null);
  if (isPending) return <PageSkeleton />;
  if (!request) {
    if (error instanceof ApiError && error.status === 403)
      return <Result status="403" title="Bạn không có quyền xem đề xuất này" />;
    return (
      <EmptyState
        description="Không tìm thấy đề xuất"
        actionLabel="Quay lại danh sách đề xuất"
        onAction={() => navigate(ROUTES.changeRequests)}
      />
    );
  }
  const link = targetLink(request);
  return (
    <Flex vertical gap="middle">
      <BackLink to={ROUTES.changeRequests} preferHistory>
        Quay lại
      </BackLink>
      <PageHeader
        title={
          <>
            {request.requestCode} — {request.title}{' '}
            <RequestStatusTag status={request.status} />
          </>
        }
        actions={
          <>
            {request.permissions.canEdit && (
              <Link to={generatePath(ROUTES.changeRequestEdit, { requestId })}>
                <Button
                  type={request.permissions.canSubmit ? 'default' : 'primary'}
                >
                  Tiếp tục soạn
                </Button>
              </Link>
            )}
            {request.permissions.canSubmit && (
              <Button type="primary" onClick={() => setConfirmingSubmit(true)}>
                Gửi duyệt
              </Button>
            )}
            {request.permissions.canWithdraw && (
              <Popconfirm
                title={WITHDRAW_CONFIRM}
                okText="Rút"
                cancelText="Hủy"
                onConfirm={() =>
                  withdraw.mutateAsync().catch((reason: unknown) => {
                    void message.error(
                      errorMessage(reason, 'Không rút được đề xuất.'),
                    );
                  })
                }
              >
                <Button>Rút đề xuất</Button>
              </Popconfirm>
            )}
            {request.status === 'APPROVED' &&
              (request.canReschedule ?? canPublish) && (
                <Button onClick={() => setEditingId(requestId)}>
                  Đổi học kỳ hiệu lực / Áp dụng ngay
                </Button>
              )}
          </>
        }
      />
      {editingId === requestId &&
        request.status === 'APPROVED' &&
        (request.canReschedule ?? canPublish) && (
          <RescheduleEffectiveSemesterModal
            current={request.effectiveSemester}
            scope="Đổi lịch cho tất cả CTĐT và đề cương đang chờ hiệu lực của đề xuất này."
            versions={request.release?.versions.filter(
              (row) => row.status === 'PENDING',
            )}
            hasGradingChanges={request.hasGradingChanges}
            pending={reschedule.isPending}
            onSave={reschedule.mutateAsync}
            onClose={() => setEditingId(null)}
          />
        )}
      {request.status === 'WITHDRAWN' && (
        <Alert
          type="warning"
          showIcon
          title="Đề xuất đã được rút; bản nháp chỉ còn để tra cứu."
        />
      )}
      {request.status === 'EFFECTIVE' &&
        COURSE_CHANGE_TYPES.includes(request.requestType) && (
          <Alert type="info" showIcon title={COURSE_CHANGE_NOTICE} />
        )}
      <ConflictAlert conflicts={request.conflicts} />
      <Card title="Thông tin đề xuất">
        <Descriptions column={{ xs: 1, md: 2 }} size="small">
          <Descriptions.Item label="Loại">
            {REQUEST_TYPE_LABELS[request.requestType]}
          </Descriptions.Item>
          <Descriptions.Item
            label={TARGET_TYPE_LABELS[request.target.targetType]}
          >
            {link ? (
              <Link to={link}>
                {request.target.code} — {request.target.name}
              </Link>
            ) : (
              `${request.target.code} — ${request.target.name}`
            )}
          </Descriptions.Item>
          <Descriptions.Item label="Tiêu đề">{request.title}</Descriptions.Item>
          <Descriptions.Item label="Nguồn">
            {ORIGIN_LABELS[request.origin]}
          </Descriptions.Item>
          {request.basisDocumentNumber && (
            <Descriptions.Item label="Số văn bản">
              {request.basisDocumentNumber}
            </Descriptions.Item>
          )}
          {request.requestType !== 'ORGANIZATION' && (
            <>
              <Descriptions.Item label="Học kỳ hiệu lực dự kiến">
                {request.effectiveSemester
                  ? semesterLabel(request.effectiveSemester)
                  : '—'}
              </Descriptions.Item>
              <Descriptions.Item label="Các khóa áp dụng dự kiến">
                {request.targetCohorts.length > 0 ? (
                  <Flex gap={4} wrap>
                    {request.targetCohorts.map((cohort) => (
                      <Tag key={cohort.id}>{cohort.cohortCode}</Tag>
                    ))}
                  </Flex>
                ) : (
                  '—'
                )}
              </Descriptions.Item>
            </>
          )}
          <Descriptions.Item label="Người tạo">
            {request.createdBy.fullName}
          </Descriptions.Item>
          <Descriptions.Item label="Lần gửi">
            {request.submissionRound === 0
              ? 'Chưa gửi'
              : request.submissionRound}
          </Descriptions.Item>
          <Descriptions.Item label="Cập nhật">
            {formatDateTime(request.updatedAt)}
          </Descriptions.Item>
          <Descriptions.Item label="Lý do" span="filled">
            {request.reason}
          </Descriptions.Item>
        </Descriptions>
      </Card>
      <ApprovalPanel request={request} />
      {request.steps.length > 0 && (
        <Card
          title="Tiến độ phê duyệt"
          extra={
            <ApprovalHistory
              requestId={requestId}
              submissionRound={request.submissionRound}
            />
          }
        >
          <StepProgress steps={request.steps} />
        </Card>
      )}
      <Card title="Thay đổi so với bản đang áp dụng">
        <RequestDiff requestId={requestId} />
      </Card>
      {request.release && <ReleaseCard release={request.release} />}
      <DocumentsCard request={request} />
      <CommentsCard
        requestId={requestId}
        canComment={request.permissions.canComment}
      />
      {confirmingSubmit && request.permissions.canSubmit && (
        <SubmitConfirmModal
          requestId={requestId}
          onClose={() => setConfirmingSubmit(false)}
        />
      )}
    </Flex>
  );
}

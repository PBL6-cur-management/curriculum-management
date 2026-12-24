import { useQueryClient } from '@tanstack/react-query';
import { Alert, App, Checkbox, Modal, Typography } from 'antd';
import { useRef, useState } from 'react';
import { ApiError } from '../../../shared/api/client';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import {
  RELEASE_OPTIONS_QUERY_ROOT,
  semesterLabel,
} from '../../../shared/releases/semesters';
import type { CohortVersionAssignment } from '../api/releases';
import { ASSIGNMENT_REVISION_CHANGED } from '../constants/releaseLabels';
import {
  RELEASE_QUERY_ROOT,
  useUpdateCohortVersionStatus,
} from '../hooks/useReleases';

interface CohortVersionStatusModalProps {
  programId: string;
  assignment: Pick<
    CohortVersionAssignment,
    'id' | 'disabledAt' | 'supersededByVersion' | 'cohort'
  > & {
    version: Pick<CohortVersionAssignment['version'], 'versionNumber'>;
    fromSemester: Parameters<typeof semesterLabel>[0];
  };
  expectedRevision: string;
  stale: boolean;
  onClose: () => void;
}

export function CohortVersionStatusModal({
  programId,
  assignment,
  expectedRevision,
  stale,
  onClose,
}: CohortVersionStatusModalProps) {
  const { message } = App.useApp();
  const client = useQueryClient();
  const update = useUpdateCohortVersionStatus(programId);
  const submitting = useRef(false);
  const [reloading, setReloading] = useState(false);
  const pending = update.isPending || reloading;
  const disabling = !assignment.disabledAt;
  const latest = !disabling && assignment.supersededByVersion;
  const [useLatestCorrection, setUseLatestCorrection] = useState(true);
  const action = disabling ? 'vô hiệu hóa' : 'khôi phục';
  const error = update.error;
  const needsReload =
    stale ||
    (error instanceof ApiError &&
      (error.code === 'ASSIGNMENT_STATE_CHANGED' || error.status === 404));
  const conflict = error instanceof ApiError && error.status === 409;
  const forbidden = error instanceof ApiError && error.status === 403;

  function refreshSchedule() {
    return Promise.all([
      client.invalidateQueries({ queryKey: RELEASE_QUERY_ROOT }),
      client.invalidateQueries({ queryKey: RELEASE_OPTIONS_QUERY_ROOT }),
    ]);
  }

  async function confirm() {
    if (pending || submitting.current) return;
    if (needsReload) {
      setReloading(true);
      await refreshSchedule();
      onClose();
      return;
    }
    if (conflict || forbidden) return;
    submitting.current = true;
    update.mutate(
      {
        assignmentId: assignment.id,
        body: {
          status: disabling ? 'DISABLED' : 'ACTIVE',
          expectedRevision,
          ...(latest && { useLatestCorrection }),
        },
      },
      {
        onSuccess: () => {
          void message.success(
            `Đã ${action} dòng gán phiên bản cho khóa ${assignment.cohort.cohortCode}.`,
          );
          onClose();
        },
        onSettled: () => {
          submitting.current = false;
        },
      },
    );
  }

  return (
    <Modal
      open
      title={`Xác nhận ${action} dòng gán phiên bản`}
      okText={
        needsReload && !update.isPending
          ? 'Nạp lại dữ liệu'
          : `Xác nhận ${action}`
      }
      okButtonProps={{
        disabled: pending || ((conflict || forbidden) && !needsReload),
      }}
      cancelText="Hủy"
      cancelButtonProps={{ disabled: pending }}
      confirmLoading={pending}
      closable={!pending}
      keyboard={!pending}
      mask={{ closable: !pending }}
      onCancel={() => {
        if (pending || submitting.current) return;
        if (needsReload && !stale) void refreshSchedule();
        onClose();
      }}
      onOk={() => void confirm()}
    >
      <Typography.Paragraph strong>
        Khóa {assignment.cohort.cohortCode} · Phiên bản{' '}
        {assignment.version.versionNumber}
      </Typography.Paragraph>
      <Typography.Paragraph>
        Từ học kỳ {semesterLabel(assignment.fromSemester)}
      </Typography.Paragraph>
      <Typography.Paragraph>
        {disabling
          ? 'Tra cứu theo khóa sẽ bỏ qua dòng này. Kết quả có thể trở về phiên bản trước đó hoặc chưa có phiên bản áp dụng. Bạn có thể khôi phục ngay trên dòng này.'
          : 'Dòng này sẽ được xét lại từ học kỳ đã ghi. Kết quả tra cứu các học kỳ liên quan có thể thay đổi.'}
      </Typography.Paragraph>
      <Typography.Paragraph>
        Phiên bản đã ban hành và lịch sử thay đổi gán khóa được giữ nguyên.
      </Typography.Paragraph>
      {latest && (
        <Alert
          type="warning"
          showIcon
          title={`Phiên bản v${assignment.version.versionNumber} trước đây đã được đính chính thành phiên bản ${latest.versionNumber ? `v${latest.versionNumber}` : 'mới'}.`}
          description={
            <Checkbox
              checked={useLatestCorrection}
              disabled={pending}
              onChange={(event) => setUseLatestCorrection(event.target.checked)}
            >
              Tự động chuyển sang áp dụng bản đính chính mới nhất{' '}
              {latest.versionNumber && `(v${latest.versionNumber})`}
            </Checkbox>
          }
        />
      )}
      {needsReload && !update.isPending ? (
        <Alert type="warning" showIcon title={ASSIGNMENT_REVISION_CHANGED} />
      ) : error ? (
        <Alert
          type="error"
          showIcon
          title={errorMessage(
            error,
            `Không thể ${action} dòng gán. Vui lòng kiểm tra kết nối và thử lại.`,
          )}
          description={
            conflict
              ? 'Hủy thao tác và kiểm tra lại các mốc áp dụng của khóa.'
              : undefined
          }
        />
      ) : null}
    </Modal>
  );
}

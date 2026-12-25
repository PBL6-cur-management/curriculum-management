import { useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Checkbox,
  Descriptions,
  Flex,
  Modal,
  Tag,
  Typography,
} from 'antd';
import { useRef, useState } from 'react';
import { ApiError } from '../../../shared/api/client';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import {
  RELEASE_OPTIONS_QUERY_ROOT,
  semesterLabel,
} from '../../../shared/releases/semesters';
import type { CohortVersionAssignment } from '../api/releases';
import {
  ASSIGNMENT_REVISION_CHANGED,
  ASSIGNMENT_STATUS_LABELS,
} from '../constants/releaseLabels';
import {
  RELEASE_QUERY_ROOT,
  useUpdateCohortVersionStatus,
} from '../hooks/useReleases';

type StatusAssignment = Pick<
  CohortVersionAssignment,
  'id' | 'disabledAt' | 'supersededByVersion' | 'cohort'
> & {
  version: Pick<CohortVersionAssignment['version'], 'versionNumber'>;
  fromSemester: Parameters<typeof semesterLabel>[0];
};
interface CohortVersionStatusModalProps {
  programId: string;
  assignment: StatusAssignment;
  schedule: StatusAssignment[];
  expectedRevision: string;
  stale: boolean;
  onClose: () => void;
}

export function CohortVersionStatusModal({
  programId,
  assignment,
  schedule,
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
  const previous = schedule
    .filter(
      (row) =>
        !row.disabledAt &&
        row.id !== assignment.id &&
        row.cohort.id === assignment.cohort.id &&
        row.fromSemester.startDate &&
        assignment.fromSemester.startDate &&
        row.fromSemester.startDate < assignment.fromSemester.startDate,
    )
    .sort((a, b) =>
      b.fromSemester.startDate!.localeCompare(a.fromSemester.startDate!),
    )[0];
  const original = 'v' + assignment.version.versionNumber;
  const target =
    latest && useLatestCorrection
      ? latest.versionNumber
        ? 'v' + latest.versionNumber
        : 'Bản đính chính mới nhất'
      : original;
  const action = disabling ? 'vô hiệu hóa' : 'khôi phục';
  const error = update.error;
  const needsReload =
    stale ||
    (error instanceof ApiError &&
      (error.code === 'ASSIGNMENT_STATE_CHANGED' ||
        error.code === 'STALE_REVISION' ||
        error.status === 404));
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
      width={600}
      title={`Xác nhận ${action} dòng gán phiên bản`}
      okText={
        needsReload && !update.isPending
          ? 'Nạp lại dữ liệu'
          : `Xác nhận ${action}`
      }
      okButtonProps={{
        danger: disabling && !(needsReload && !update.isPending),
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
      <Flex vertical gap={12}>
        <Descriptions
          size="small"
          column={1}
          bordered
          items={[
            {
              key: 'cohort',
              label: 'Khóa',
              children: <strong>{assignment.cohort.cohortCode}</strong>,
            },
            {
              key: 'version',
              label: 'Phiên bản',
              children: (
                <>
                  <Tag>{original}</Tag>
                  {target !== original && (
                    <>
                      {' '}
                      →{' '}
                      <Tag color="green">
                        {target} · Bản đính chính mới nhất
                      </Tag>
                    </>
                  )}
                </>
              ),
            },
            {
              key: 'semester',
              label: 'Từ học kỳ',
              children: semesterLabel(assignment.fromSemester),
            },
            {
              key: 'change',
              label: 'Thay đổi trạng thái',
              children: (
                <Flex wrap gap={4}>
                  <Tag>
                    {disabling
                      ? ASSIGNMENT_STATUS_LABELS.ENABLED
                      : ASSIGNMENT_STATUS_LABELS.DISABLED}
                  </Tag>{' '}
                  →{' '}
                  <Tag color={disabling ? 'red' : 'green'}>
                    <strong>
                      {disabling
                        ? ASSIGNMENT_STATUS_LABELS.DISABLED
                        : ASSIGNMENT_STATUS_LABELS.ENABLED}
                    </strong>
                  </Tag>
                </Flex>
              ),
            },
          ]}
        />
        <Alert
          showIcon
          type={
            disabling || (latest && !useLatestCorrection) ? 'warning' : 'info'
          }
          title={<strong>Tác động &amp; Rủi ro</strong>}
          description={
            <Flex vertical gap={4}>
              {disabling ? (
                <span>
                  Tra cứu sẽ bỏ qua dòng này. Khóa tự động trở về phiên bản hợp
                  lệ gần nhất trước đó hoặc <strong>Chưa gán</strong> nếu chưa
                  có lịch trước. Từ HK {assignment.fromSemester.semesterCode}{' '}
                  đến mốc tiếp theo, kết quả sẽ là{' '}
                  <strong>
                    {previous
                      ? `v${previous.version.versionNumber} (từ HK ${previous.fromSemester.semesterCode})`
                      : 'Chưa gán'}
                  </strong>
                  . Bạn có thể khôi phục ngay trên dòng này.
                </span>
              ) : (
                <span>
                  Lịch được xét lại từ học kỳ đã ghi.{' '}
                  {latest ? (
                    useLatestCorrection ? (
                      <strong>
                        Khóa sẽ dùng bản đính chính mới nhất {target}.
                      </strong>
                    ) : (
                      <Typography.Text strong type="danger">
                        Khôi phục bản cũ {original} dù đã có bản đính chính mới
                        hơn.
                      </Typography.Text>
                    )
                  ) : (
                    <strong>Khóa sẽ áp dụng {target}.</strong>
                  )}
                </span>
              )}
              <span>
                Phiên bản đã ban hành và lịch sử thay đổi gán khóa được giữ
                nguyên.
              </span>
            </Flex>
          }
        />
        {latest && (
          <Alert
            type="warning"
            showIcon
            title={`Phiên bản v${assignment.version.versionNumber} trước đây đã được đính chính thành phiên bản ${latest.versionNumber ? `v${latest.versionNumber}` : 'mới'}.`}
            description={
              <Checkbox
                checked={useLatestCorrection}
                disabled={pending}
                onChange={(event) => {
                  setUseLatestCorrection(event.target.checked);
                  if (conflict && !needsReload) {
                    update.reset();
                  }
                }}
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
      </Flex>
    </Modal>
  );
}

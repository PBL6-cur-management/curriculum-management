import { RescheduleEffectiveSemesterModal } from '../../../shared/releases/RescheduleEffectiveSemesterModal';
import { useState } from 'react';
import { App, Button, Flex, Result, Typography } from 'antd';
import { generatePath, Link, useNavigate, useParams } from 'react-router';
import { ROUTES } from '../../../routes';
import { ApiError } from '../../../shared/api/client';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { useCan } from '../../../shared/auth/useCan';
import { versionLabel } from '../../../shared/constants/versionLabels';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import { PdfExportButton } from '../../publication/components/PdfExportButton';
import { FrozenRowsTable } from '../components/FrozenRowsTable';
import { VersionHeader } from '../components/VersionHeader';
import { VersionStatusTag } from '../components/VersionStatusTag';
import {
  useCohortVersions,
  useOpenCorrection,
  useRescheduleVersion,
  useVersionDetail,
} from '../hooks/useReleases';
import {
  BackLink,
  PageHeader,
  PageSkeleton,
  SummaryStrip,
} from '../../../shared/design-system';

// The issued content is read-only. The office can still change a pending schedule.
export function VersionDetailPage() {
  const { programId = '', versionId = '' } = useParams();
  const {
    data: version,
    isPending,
    error,
  } = useVersionDetail(programId, versionId);
  const canViewOutcomes = useCan(PERMISSIONS.outcomeView);
  const { message } = App.useApp();
  const navigate = useNavigate();
  const openCorrection = useOpenCorrection(programId, versionId);
  const canPublish = useCan(PERMISSIONS.versionPublish);
  const reschedule = useRescheduleVersion(programId, versionId);
  const [editingId, setEditingId] = useState<string | null>(null);
  const canReadSchedule = useCan(PERMISSIONS.versionAssignCohort);
  const schedule = useCohortVersions(
    editingId === versionId && canReadSchedule ? programId : '',
  );
  if (isPending) return <PageSkeleton />;
  if (!version) {
    if (error instanceof ApiError && error.status === 403)
      return (
        <Result status="403" title="Bạn không có quyền xem phiên bản này" />
      );
    return <Result status="404" title="Không tìm thấy phiên bản" />;
  }
  const params = { programId, versionId };
  const startCorrection = () =>
    openCorrection.mutate(undefined, {
      onSuccess: (draft) =>
        void navigate(
          generatePath(ROUTES.versionCorrection, {
            programId,
            versionId,
            correctionId: draft.id,
          }),
        ),
      onError: (reason) =>
        void message.error(
          errorMessage(reason, 'Không mở được bản đính chính.'),
        ),
    });
  return (
    <Flex vertical gap="middle">
      <BackLink to={generatePath(ROUTES.versionHistory, { programId })}>
        Lịch sử phiên bản {version.programCode}
      </BackLink>
      <PageHeader
        title={
          <>
            {version.programCode} — {version.programName} · phiên bản{' '}
            {versionLabel(version)}
            {version.decisionNumber ? ` (${version.decisionNumber})` : ''}{' '}
            <VersionStatusTag status={version.status} />
          </>
        }
        actions={
          <>
            <PdfExportButton programId={programId} versionId={versionId} />
            {version.openCorrection && (
              <Link
                to={generatePath(ROUTES.versionCorrection, {
                  programId,
                  versionId,
                  correctionId: version.openCorrection.id,
                })}
              >
                Tiếp tục bản đính chính đang soạn
              </Link>
            )}
            {version.canCorrect && !version.openCorrection && (
              <Button
                loading={openCorrection.isPending}
                onClick={startCorrection}
              >
                Đính chính
              </Button>
            )}
            {version.status === 'PENDING' &&
              (version.canReschedule ?? canPublish) && (
                <Button onClick={() => setEditingId(versionId)}>
                  Đổi học kỳ hiệu lực
                </Button>
              )}
          </>
        }
      />
      {editingId === versionId &&
        version.status === 'PENDING' &&
        (version.canReschedule ?? canPublish) && (
          <RescheduleEffectiveSemesterModal
            current={version.effectiveSemester}
            scope={`${version.programCode} · v${version.versionNumber}`}
            linkedCohorts={schedule.data?.assignments
              .filter(
                (row) =>
                  !row.disabledAt &&
                  row.version.id === versionId &&
                  row.fromSemester.id === version.effectiveSemester?.id,
              )
              .map((row) => row.cohort)}
            hasGradingChanges={version.hasGradingChanges}
            pending={reschedule.isPending}
            onSave={reschedule.mutateAsync}
            onClose={() => setEditingId(null)}
          />
        )}
      <VersionHeader version={version} />
      <SummaryStrip
        label="Tóm tắt phiên bản"
        items={[
          {
            label: 'Ngành',
            value: `${version.majorCode} — ${version.majorName}`,
          },
          { label: 'Số học kỳ', value: version.semesterCount },
          { label: 'Tổng tín chỉ', value: version.totalCredits },
          { label: 'Bắt buộc', value: version.compulsoryCredits },
          { label: 'Tự chọn', value: version.electiveCredits },
        ]}
      />
      <Flex
        component="nav"
        aria-label="Xem trong phiên bản"
        wrap
        gap="small"
        align="center"
      >
        <Typography.Text type="secondary">Xem:</Typography.Text>
        <Link to={generatePath(ROUTES.curriculum, params)}>
          Khung chương trình
        </Link>
        <Link to={generatePath(ROUTES.consistency, params)}>
          Kiểm tra nhất quán
        </Link>
        <Link to={generatePath(ROUTES.electiveGroups, params)}>
          Nhóm tự chọn
        </Link>
        {canViewOutcomes && (
          <>
            <Link to={generatePath(ROUTES.plos, params)}>PLO</Link>
            <Link to={generatePath(ROUTES.coursePloMatrix, params)}>
              Ma trận học phần–PLO
            </Link>
            <Link to={generatePath(ROUTES.cloPloMatrix, params)}>
              Ma trận CLO–PLO
            </Link>
            <Link to={generatePath(ROUTES.courseGraph, params)}>
              Cây chương trình đào tạo
            </Link>
            <Link to={generatePath(ROUTES.programHealth, params)}>
              Rà soát chất lượng CTĐT
            </Link>
          </>
        )}
      </Flex>
      <FrozenRowsTable rows={version.rows} versionId={versionId} />
    </Flex>
  );
}

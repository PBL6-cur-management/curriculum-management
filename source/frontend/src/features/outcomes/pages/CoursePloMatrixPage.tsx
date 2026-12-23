import { Flex, Result } from 'antd';
import { useParams } from 'react-router';
import { ApiError } from '../../../shared/api/client';
import { RequestDraftBanner } from '../../../shared/change-requests/RequestDraftBanner';
import { versionLabel } from '../../../shared/constants/versionLabels';
import { CoursePloGrid } from '../components/CoursePloGrid';
import { OutcomeEditNotice } from '../components/OutcomeEditNotice';
import { useCoursePloMatrix } from '../hooks/useOutcomes';
import { PageHeader, PageSkeleton } from '../../../shared/design-system';

export function CoursePloMatrixPage() {
  const { versionId = '' } = useParams();
  const { data, isPending, error } = useCoursePloMatrix(versionId);
  if (isPending) return <PageSkeleton />;
  if (!data) {
    if (error instanceof ApiError && error.status === 403)
      return <Result status="403" title="Bạn không có quyền xem ma trận này" />;
    return (
      <Result status="404" title="Không tìm thấy phiên bản chương trình" />
    );
  }
  const { version } = data;
  return (
    <Flex vertical gap="middle">
      <PageHeader
        compact
        title={
          <>
            Ma trận học phần–PLO — {version.programName} (
            {versionLabel(version)})
          </>
        }
        subtitle={
          data.canEdit
            ? 'Đánh dấu các PLO mà từng học phần đóng góp.'
            : 'Dấu tích hoặc mức đóng góp cho biết học phần có đóng góp cho PLO. Dấu gạch ngang là ô chưa liên kết.'
        }
      />
      <RequestDraftBanner request={version.sourceRequest} />
      <OutcomeEditNotice
        editPath={data.editPath}
        programId={version.programId}
      />
      <CoursePloGrid matrix={data} />
    </Flex>
  );
}

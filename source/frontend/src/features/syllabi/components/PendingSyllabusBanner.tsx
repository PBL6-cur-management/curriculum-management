import { Alert } from 'antd';
import { generatePath, Link } from 'react-router';
import { ROUTES } from '../../../routes';
import type { CourseSyllabus } from '../api/syllabi';
import { useSyllabusHistory } from '../hooks/useSyllabus';

interface PendingSyllabusBannerProps {
  data: CourseSyllabus;
}

export function PendingSyllabusBanner({ data }: PendingSyllabusBannerProps) {
  const pending = data.pendingRevisions ?? [];
  // Published copies no longer carry the draft request. History retains the origin.
  const history = useSyllabusHistory(data.course.id, pending.length > 0);
  return (
    <>
      {pending.map((row) => {
        const requestId =
          history.data?.find((item) => item.id === row.id)?.originRequestId ??
          row.sourceRequest?.id;
        return (
          <Alert
            key={row.id}
            showIcon
            type="info"
            style={{ marginBottom: 8 }}
            title={`Có phiên bản đề cương mới (Lần ${row.revisionNumber}) đã được duyệt, chờ có hiệu lực${row.effectiveSemester ? ` từ học kỳ ${row.effectiveSemester.semesterCode}` : ''}.`}
            action={
              requestId && (
                <Link
                  to={generatePath(ROUTES.changeRequestDetail, { requestId })}
                >
                  Xem đề xuất gốc
                </Link>
              )
            }
          />
        );
      })}
    </>
  );
}

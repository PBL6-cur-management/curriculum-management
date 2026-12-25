import { Alert, Modal, Skeleton, Tag } from 'antd';
import { ImpactTable } from '../../../shared/releases/ImpactTable';
import { useProgramCloPlo } from '../../outcomes/hooks/useOutcomes';
import { useCourseSyllabus } from '../../syllabi/hooks/useSyllabus';
import type { FinalApprovalProgram } from '../api/changeRequests';
import { useChangeRequest } from '../hooks/useChangeRequests';

interface DroppedCloLinksProps {
  requestId: string;
  program: FinalApprovalProgram;
  onClose: () => void;
}

// Load a single matrix on demand. Only show the links when the request copy,
// pinned version and total agree with the approval preview.
export function DroppedCloLinks({
  requestId,
  program,
  onClose,
}: DroppedCloLinksProps) {
  const request = useChangeRequest(requestId);
  const workspace = request.data?.workspace;
  const courseId = workspace?.kind === 'SYLLABUS' ? workspace.courseId : null;
  const syllabus = useCourseSyllabus(courseId ?? '', requestId);
  const matrix = useProgramCloPlo(program.baseVersionId);
  const copy = syllabus.data?.draft;
  const kept = new Set(copy?.clos.map((row) => row.cloCode));
  const plos = new Map(matrix.data?.plos.map((row) => [row.id, row.ploCode]));
  const links = matrix.data?.rows
    .filter((row) => row.course.id === courseId)
    .flatMap((row) => {
      const clos = new Map(row.clos.map((clo) => [clo.id, clo.cloCode]));
      return row.links.flatMap((link) => {
        const clo = clos.get(link.cloId);
        const plo = plos.get(link.ploId);
        return clo && plo && !kept.has(clo)
          ? [
              {
                key: [row.itemId, link.cloId, link.ploId].join(':'),
                course: row.course.courseCode,
                clo,
                plo,
              },
            ]
          : [];
      });
    });
  const loading =
    request.isFetching || syllabus.isFetching || matrix.isFetching;
  return (
    <Modal
      open
      centered
      width={680}
      onCancel={onClose}
      footer={null}
      title={`${program.programCode} · ${program.droppedCloLinks} liên kết CLO–PLO sẽ mất`}
      styles={{ body: { maxHeight: '65vh', overflowY: 'auto', paddingRight: 4 } }}
    >
      {loading ? (
        <Skeleton active />
      ) : copy &&
        copy.id === workspace?.copyId &&
        matrix.data?.version.id === program.baseVersionId &&
        links?.length === program.droppedCloLinks &&
        !request.isError &&
        !syllabus.isError &&
        !matrix.isError ? (
        <ImpactTable
          rows={links}
          rowKey="key"
          label="Tìm học phần, CLO hoặc PLO"
          searchText={(row) => [row.course, row.clo, row.plo].join(' ')}
          columns={[
            { title: 'Học phần', dataIndex: 'course' },
            {
              title: `Bản ${program.baseVersionNumber}`,
              render: (_, row) => (
                <strong>
                  {row.clo} → {row.plo}
                </strong>
              ),
            },
            {
              title: `Bản ${program.nextVersionNumber}`,
              render: () => <Tag color="red">Không còn mã CLO</Tag>,
            },
          ]}
        />
      ) : (
        <Alert
          type="warning"
          showIcon
          title="Chưa đối chiếu được từng liên kết. Hãy tải lại trang và kiểm tra ma trận CLO–PLO trước khi duyệt."
        />
      )}
    </Modal>
  );
}

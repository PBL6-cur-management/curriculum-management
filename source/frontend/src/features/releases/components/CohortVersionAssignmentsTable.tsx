import { Button, Flex, Table } from 'antd';
import { generatePath, Link } from 'react-router';
import { ROUTES } from '../../../routes';
import { StatusTag } from '../../../shared/design-system/StatusTag';
import { formatDecisionNumber } from '../../../shared/releases/decisionNumber';
import { semesterLabel } from '../../../shared/releases/semesters';
import type { CohortVersionAssignment } from '../api/releases';
import {
  ASSIGNMENT_STATUS_COLORS,
  ASSIGNMENT_STATUS_LABELS,
} from '../constants/releaseLabels';
import styles from './CohortVersionAssignmentsTable.module.css';
import { VersionStatusTag } from './VersionStatusTag';

interface CohortVersionAssignmentsTableProps {
  programId: string;
  assignments: CohortVersionAssignment[];
  onEdit: (id: string) => void;
  onChangeStatus: (row: CohortVersionAssignment) => void;
  canEdit: boolean;
  busy: boolean;
}
export function CohortVersionAssignmentsTable({
  programId,
  assignments,
  onEdit,
  onChangeStatus,
  canEdit,
  busy,
}: CohortVersionAssignmentsTableProps) {
  return (
    <Table<CohortVersionAssignment>
      rowKey="id"
      size="small"
      pagination={false}
      dataSource={assignments}
      rowClassName={(row) => (row.disabledAt ? styles.disabled : '')}
      scroll={{ x: 980 }}
      locale={{ emptyText: 'Chương trình chưa được gán cho khóa nào.' }}
      columns={[
        {
          title: 'Khóa',
          rowScope: 'row',
          render: (_, row) => row.cohort.cohortCode,
        },
        {
          title: 'Phiên bản',
          render: (_, row) => (
            <>
              <Link
                to={generatePath(ROUTES.versionDetail, {
                  programId,
                  versionId: row.version.id,
                })}
              >
                {row.version.versionNumber}
              </Link>{' '}
              <VersionStatusTag status={row.version.status} />
            </>
          ),
        },
        {
          title: 'Văn bản phê duyệt',
          render: (_, row) => formatDecisionNumber(row.version.decisionNumber),
        },
        {
          title: 'Từ học kỳ / ngày bắt đầu',
          render: (_, row) => semesterLabel(row.fromSemester),
        },
        {
          title: 'Trạng thái gán',
          width: 150,
          render: (_, row) => (
            <StatusTag
              status={row.disabledAt ? 'DISABLED' : 'ENABLED'}
              labelMap={ASSIGNMENT_STATUS_LABELS}
              colorMap={ASSIGNMENT_STATUS_COLORS}
            />
          ),
        },
        {
          title: 'Thao tác',
          width: 292,
          render: (_, row) => (
            <Flex wrap justify="end" gap={8}>
              {!row.disabledAt && (
                <Button
                  disabled={busy || !canEdit}
                  onClick={() => onEdit(row.id)}
                >
                  Sửa học kỳ áp dụng
                </Button>
              )}
              <Button
                disabled={busy}
                aria-description={`Khóa ${row.cohort.cohortCode}, phiên bản ${row.version.versionNumber}, từ học kỳ ${row.fromSemester.semesterCode}`}
                onClick={() => onChangeStatus(row)}
              >
                {row.disabledAt ? 'Khôi phục' : 'Vô hiệu hóa'}
              </Button>
            </Flex>
          ),
        },
      ]}
    />
  );
}

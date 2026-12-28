import { EditOutlined, StopOutlined, UndoOutlined } from '@ant-design/icons';
import { Button, Flex, Table, Tag, Tooltip, Typography } from 'antd';
import { useMemo } from 'react';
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
  // For each cohort, link each active milestone to the next active milestone that supersedes it.
  const { nextById, multiCohortIds } = useMemo(() => {
    const byCohort = new Map<string, CohortVersionAssignment[]>();
    for (const row of assignments) {
      if (row.disabledAt || !row.fromSemester.startDate) continue;
      const list = byCohort.get(row.cohort.id) ?? [];
      list.push(row);
      byCohort.set(row.cohort.id, list);
    }
    const nextMap = new Map<string, CohortVersionAssignment>();
    const multiSet = new Set<string>();
    for (const [cohortId, list] of byCohort) {
      if (list.length < 2) continue;
      multiSet.add(cohortId);
      const sorted = [...list].sort((a, b) =>
        a.fromSemester.startDate!.localeCompare(b.fromSemester.startDate!),
      );
      for (let i = 0; i < sorted.length - 1; i += 1) {
        nextMap.set(sorted[i].id, sorted[i + 1]);
      }
    }
    return { nextById: nextMap, multiCohortIds: multiSet };
  }, [assignments]);

  return (
    <Table<CohortVersionAssignment>
      rowKey="id"
      size="small"
      pagination={false}
      dataSource={assignments}
      rowClassName={(row) => (row.disabledAt ? styles.disabled : '')}
      scroll={{ x: 860 }}
      locale={{ emptyText: 'Chương trình chưa được gán cho khóa nào.' }}
      columns={[
        {
          title: 'Khóa',
          rowScope: 'row',
          width: 110,
          render: (_, row) => row.cohort.cohortCode,
        },
        {
          title: 'Phiên bản',
          width: 140,
          render: (_, row) => (
            <Flex align="center" gap={6} wrap>
              <Link
                to={generatePath(ROUTES.versionDetail, {
                  programId,
                  versionId: row.version.id,
                })}
              >
                {row.version.versionNumber}
              </Link>
              {row.version.status === 'PENDING' && (
                <Tag color="gold" style={{ marginInlineEnd: 0 }}>
                  Chờ hiệu lực
                </Tag>
              )}
            </Flex>
          ),
        },
        {
          title: 'Văn bản phê duyệt',
          render: (_, row) => formatDecisionNumber(row.version.decisionNumber),
        },
        {
          title: 'Từ học kỳ / Hiệu lực',
          render: (_, row) => {
            const next = nextById.get(row.id);
            const hasMultiple = multiCohortIds.has(row.cohort.id);
            return (
              <Flex vertical gap={2}>
                <span>{semesterLabel(row.fromSemester)}</span>
                {!row.disabledAt && next && (
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    Đến trước HK {next.fromSemester.semesterCode} (chuyển sang v
                    {next.version.versionNumber})
                  </Typography.Text>
                )}
                {!row.disabledAt && !next && hasMultiple && (
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    Áp dụng từ HK {row.fromSemester.semesterCode} trở đi
                  </Typography.Text>
                )}
              </Flex>
            );
          },
        },
        {
          title: 'Trạng thái gán',
          width: 165,
          render: (_, row) => {
            if (row.disabledAt) {
              return (
                <StatusTag
                  status="DISABLED"
                  labelMap={ASSIGNMENT_STATUS_LABELS}
                  colorMap={ASSIGNMENT_STATUS_COLORS}
                />
              );
            }
            const next = nextById.get(row.id);
            if (next) {
              return <Tag>Trước HK {next.fromSemester.semesterCode}</Tag>;
            }
            return (
              <StatusTag
                status="ENABLED"
                labelMap={ASSIGNMENT_STATUS_LABELS}
                colorMap={ASSIGNMENT_STATUS_COLORS}
              />
            );
          },
        },
        {
          title: 'Thao tác',
          width: 112,
          align: 'center',
          render: (_, row) => {
            const statusLabel = row.disabledAt ? 'Khôi phục' : 'Vô hiệu hóa';
            return (
              <Flex justify="center" gap={8}>
                {!row.disabledAt && (
                  <Tooltip title="Sửa học kỳ áp dụng">
                    <Button
                      size="small"
                      icon={<EditOutlined />}
                      aria-label="Sửa học kỳ áp dụng"
                      disabled={busy || !canEdit}
                      onClick={() => onEdit(row.id)}
                    />
                  </Tooltip>
                )}
                <Tooltip title={statusLabel}>
                  <Button
                    size="small"
                    danger={!row.disabledAt}
                    icon={row.disabledAt ? <UndoOutlined /> : <StopOutlined />}
                    aria-label={statusLabel}
                    aria-description={`Khóa ${row.cohort.cohortCode}, phiên bản ${row.version.versionNumber}, từ học kỳ ${row.fromSemester.semesterCode}`}
                    disabled={busy}
                    onClick={() => onChangeStatus(row)}
                  />
                </Tooltip>
              </Flex>
            );
          },
        },
      ]}
    />
  );
}

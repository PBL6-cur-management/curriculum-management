import { Table, Tooltip } from 'antd';
import type { TableColumnsType } from 'antd';
import type { CoursePloMatrix, CoursePloRow } from '../api/outcomes';
import { WeightCell } from './WeightCell';

interface CoursePloGridProps {
  matrix: CoursePloMatrix;
}

// Rows are the curriculum rows in semester order, columns the PLOs; a filled cell is a course that contributes.
export function CoursePloGrid({ matrix }: CoursePloGridProps) {
  const hasTracks = matrix.rows.some((row) => row.trackCode);
  const courseLabel = (row: CoursePloRow) =>
    hasTracks
      ? `${row.course.courseCode} (${row.trackCode ?? 'Khung chung'})`
      : row.course.courseCode;
  const columns: TableColumnsType<CoursePloRow> = [
    {
      title: 'HK',
      dataIndex: 'plannedSemester',
      width: 60,
      fixed: 'left',
    },
    {
      title: 'Học phần',
      fixed: 'left',
      width: 260,
      ellipsis: { showTitle: true },
      render: (_value, row) =>
        `${courseLabel(row)} — ${row.course.courseName}`,
    },
    {
      title: 'Số TC',
      width: 68,
      align: 'right',
      render: (_value, row) => row.course.credits,
    },
    ...matrix.plos.map((plo) => ({
      key: plo.id,
      width: 84,
      align: 'center' as const,
      title: <Tooltip title={plo.description}>{plo.ploCode}</Tooltip>,
      render: (_value: unknown, row: CoursePloRow) => (
        <WeightCell
          itemId={row.itemId}
          ploId={plo.id}
          ariaLabel={`Đóng góp ${courseLabel(row)} cho ${plo.ploCode}`}
          cell={row.cells.find((cell) => cell.ploId === plo.id)}
          canEdit={matrix.canEdit}
        />
      ),
    })),
  ];
  return (
    <Table<CoursePloRow>
      size="small"
      rowKey="itemId"
      pagination={false}
      columns={columns}
      dataSource={matrix.rows}
      scroll={{ x: 'max-content', y: 'calc(100vh - 300px)' }}
    />
  );
}

import { Flex, Table, Typography } from 'antd';
import type { TableColumnsType } from 'antd';
import type { Clo } from '../api/syllabi';
import { NO_CLOS } from '../constants/syllabusLabels';
import { SectionEmptyState } from './SectionEmptyState';

interface CloViewProps {
  clos: Clo[];
}

export function CloView({ clos }: CloViewProps) {
  if (clos.length === 0) return <SectionEmptyState description={NO_CLOS} />;
  const hasCognitiveLevel = clos.some((clo) => Boolean(clo.cognitiveLevel));
  const columns: TableColumnsType<Clo> = [
    {
      title: 'STT',
      width: 55,
      onCell: () => ({ style: { whiteSpace: 'nowrap' } }),
      align: 'center',
      render: (_value, _clo, index) => index + 1,
    },
    {
      title: 'Mã CLO',
      dataIndex: 'cloCode',
      width: 90,
      onCell: () => ({ style: { whiteSpace: 'nowrap' } }),
    },
    {
      title: 'Chuẩn đầu ra học phần (1)',
      width: 340,
      dataIndex: 'description',
      onCell: () => ({
        style: { whiteSpace: 'normal', overflowWrap: 'anywhere' },
      }),
    },
    ...(hasCognitiveLevel
      ? [
          {
            title: 'Mức nhận thức',
            dataIndex: 'cognitiveLevel',
            width: 110,
            render: (value: string | null) => value ?? '—',
          },
        ]
      : []),
    {
      title: 'Kiến thức (2)',
      dataIndex: 'knowledgeLevel',
      width: 120,
      render: (value: string | null) => value ?? '—',
    },
    {
      title: 'Kỹ năng (3)',
      dataIndex: 'skillLevel',
      width: 120,
      render: (value: string | null) => value ?? '—',
    },
    {
      title: 'Mức tự chủ và trách nhiệm (4)',
      dataIndex: 'autonomyLevel',
      width: 140,
      render: (value: string | null) => value ?? '—',
    },
    {
      title: 'Chỉ số PI (thuộc PLO) (5)',
      dataIndex: 'piIndicators',
      width: 130,
      render: (value: string | null) => value ?? '—',
    },
  ];
  return (
    <Flex vertical gap="small">
      <Typography.Text>
        Sau khi kết thúc học phần sinh viên có khả năng:
      </Typography.Text>
      <Table<Clo>
        size="small"
        bordered
        tableLayout="fixed"
        rowKey="id"
        pagination={false}
        scroll={{ x: 960 }}
        columns={columns}
        dataSource={clos}
      />
    </Flex>
  );
}

import { Flex, Table, Tag, Typography } from 'antd';
import type { TableColumnsType } from 'antd';
import type { Clo } from '../api/syllabi';
import {
  NO_CLOS,
  NOT_TRANSLATED,
  type SyllabusLanguage,
} from '../constants/syllabusLabels';
import { translated } from '../utils/syllabusLanguage';

interface CloViewProps {
  clos: Clo[];
  language: SyllabusLanguage;
}

// FR-48: the toggle switches the CLO description; a CLO without an English text falls back to Vietnamese and is flagged.
export function CloView({ clos, language }: CloViewProps) {
  if (clos.length === 0)
    return <Typography.Text type="secondary">{NO_CLOS}</Typography.Text>;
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
      minWidth: 320,
      render: (_value, clo) => {
        const text = translated(
          language,
          clo.description,
          clo.englishDescription,
        );
        return (
          <>
            {text.text}
            {text.missing && <Tag>{NOT_TRANSLATED}</Tag>}
          </>
        );
      },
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
      width: 130,
      render: (value: string | null) => value ?? '—',
    },
    {
      title: 'Kỹ năng (3)',
      dataIndex: 'skillLevel',
      width: 130,
      render: (value: string | null) => value ?? '—',
    },
    {
      title: 'Mức tự chủ và trách nhiệm (4)',
      dataIndex: 'autonomyLevel',
      width: 150,
      render: (value: string | null) => value ?? '—',
    },
    {
      title: 'Chỉ số PI (thuộc PLO) (5)',
      dataIndex: 'piIndicators',
      width: 140,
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
        rowKey="id"
        pagination={false}
        scroll={{ x: 'max-content' }}
        columns={columns}
        dataSource={clos}
      />
    </Flex>
  );
}

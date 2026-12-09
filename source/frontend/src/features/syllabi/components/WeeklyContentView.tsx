import { Table } from 'antd';
import type { TableColumnsType } from 'antd';
import { RichTextView } from '../../../shared/components/rich-text/RichTextView';
import type { Clo, WeeklyContent } from '../api/syllabi';
import {
  EMPTY_SECTION,
  NO_WEEKS,
  WEEKLY_CLO_COLUMN,
} from '../constants/syllabusLabels';
import { CloCodes } from './CloCodes';
import { SectionEmptyState } from './SectionEmptyState';

interface WeeklyContentViewProps {
  weeks: WeeklyContent[];
  clos: Clo[];
}

const formatWeekLabel = (week: WeeklyContent, index: number) => {
  const label = week.weekLabel?.trim();
  if (label) return label;
  const weekNumber =
    (week as WeeklyContent & { weekNumber?: number | null }).weekNumber ??
    week.sortOrder ??
    index + 1;
  return `Tuần ${weekNumber}`;
};

const columnsFor = (clos: Clo[]): TableColumnsType<WeeklyContent> => [
  {
    title: 'Tuần/ Buổi (... tiết)',
    dataIndex: 'weekLabel',
    width: 140,
    onCell: () => ({ style: { whiteSpace: 'nowrap' } }),
    render: (_value, week, index) => formatWeekLabel(week, index),
  },
  {
    title: 'Nội dung chi tiết',
    minWidth: 320,
    render: (_value, week) => (
      <RichTextView html={week.content} emptyText={EMPTY_SECTION} />
    ),
  },
  {
    title: 'Hoạt động dạy và học',
    minWidth: 280,
    render: (_value, week) => (
      <RichTextView html={week.teachingActivities} emptyText="—" />
    ),
  },
  {
    title: 'Bài đánh giá',
    dataIndex: 'assessmentRefs',
    onCell: () => ({ style: { whiteSpace: 'nowrap' } }),
    width: 130,
    render: (value: string | null) => value ?? '—',
  },
  {
    title: WEEKLY_CLO_COLUMN,
    onCell: () => ({ style: { whiteSpace: 'nowrap' } }),
    width: 120,
    render: (_value, week) => <CloCodes cloIds={week.cloIds} clos={clos} />,
  },
];

export function WeeklyContentView({ weeks, clos }: WeeklyContentViewProps) {
  if (weeks.length === 0) return <SectionEmptyState description={NO_WEEKS} />;
  return (
    <Table<WeeklyContent>
      size="small"
      bordered
      rowKey="id"
      pagination={false}
      scroll={{ x: 'max-content' }}
      columns={columnsFor(clos)}
      dataSource={weeks}
    />
  );
}

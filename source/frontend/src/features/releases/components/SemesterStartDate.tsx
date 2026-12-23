import { Space, Tag } from 'antd';
import { ESTIMATED_DATE_LABEL } from '../../../shared/releases/semesters';
import { formatDay } from '../utils/format';

interface SemesterStartDateProps {
  startDate: string | null;
  // undefined: the API did not say whether the date is official; never shown as an official date.
  estimated?: boolean;
  emptyLabel?: string;
}

// A start date plus, when the school calendar had none, a visible "estimated" tag (readable without hovering).
export function SemesterStartDate({
  startDate,
  estimated,
  emptyLabel = 'Chưa có',
}: SemesterStartDateProps) {
  if (!startDate) return <>{emptyLabel}</>;
  return (
    <Space size={4} wrap>
      <span>{formatDay(startDate)}</span>
      {estimated === true && <Tag>{ESTIMATED_DATE_LABEL}</Tag>}
      {estimated === undefined && <Tag>Chưa rõ ngày chính thức</Tag>}
    </Space>
  );
}

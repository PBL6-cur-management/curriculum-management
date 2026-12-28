import { formatDay } from '../utils/format';

interface SemesterStartDateProps {
  startDate: string | null;
  estimated?: boolean;
  emptyLabel?: string;
}

export function SemesterStartDate({
  startDate,
  emptyLabel = 'Chưa có',
}: SemesterStartDateProps) {
  if (!startDate) return <>{emptyLabel}</>;
  return <span>{formatDay(startDate)}</span>;
}

import { Flex, Typography } from 'antd';
import type { ChangeRequestSummary } from '../api/changeRequests';
import { TARGET_TYPE_LABELS } from '../constants/changeRequestLabels';

interface TargetCellProps {
  target: ChangeRequestSummary['target'];
}

export function TargetCell({ target }: TargetCellProps) {
  const label = `${target.code} — ${target.name}`;
  return (
    <Flex vertical style={{ minWidth: 0 }}>
      <Typography.Text type="secondary" style={{ fontSize: 13.5 }}>
        {TARGET_TYPE_LABELS[target.targetType]}
      </Typography.Text>
      <Typography.Text ellipsis={{ tooltip: label }}>{label}</Typography.Text>
    </Flex>
  );
}

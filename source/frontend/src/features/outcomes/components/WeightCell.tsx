import { CheckOutlined } from '@ant-design/icons';
import { App, Checkbox, Typography } from 'antd';
import { palette } from '../../../shared/design-system/tokens';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import type { CoursePloCell } from '../api/outcomes';
import { cellClearConfirm } from '../constants/outcomeLabels';
import { useRemovePloWeight, useSetPloWeight } from '../hooks/useOutcomes';

interface WeightCellProps {
  itemId: string;
  ploId: string;
  cell: CoursePloCell | undefined;
  canEdit: boolean;
  ariaLabel: string;
}

// UAT2-09: Course–PLO matrix uses simple checkboxes (contribution depends on course credits, no manual weight).
// Unmapped cells show '—' in read-only mode to match DUT's existing PLO matrix conventions.
export function WeightCell({
  itemId,
  ploId,
  cell,
  canEdit,
  ariaLabel,
}: WeightCellProps) {
  const { message, modal } = App.useApp();
  const setWeight = useSetPloWeight();
  const removeWeight = useRemovePloWeight();

  const fail = (reason: unknown, fallback: string) =>
    void message.error(errorMessage(reason, fallback));

  const checked = Boolean(cell);
  const busy = setWeight.isPending || removeWeight.isPending;

  const handleToggle = (nextChecked: boolean) => {
    if (nextChecked) {
      setWeight.mutate(
        { itemId, ploId, weight: '1' },
        { onError: (reason) => fail(reason, 'Không lưu được ánh xạ PLO.') },
      );
      return;
    }
    if (!cell) return;
    const run = () =>
      removeWeight.mutateAsync({ itemId, ploId }).catch((reason: unknown) => {
        fail(reason, 'Không bỏ chọn được ô PLO.');
        throw reason;
      });
    if (cell.cloLinkCount > 0) {
      void modal
        .confirm({
          title: 'Bỏ chọn ô học phần–PLO?',
          content: cellClearConfirm(cell.cloLinkCount),
          okText: 'Bỏ chọn',
          cancelText: 'Hủy',
          okButtonProps: { danger: true },
          onOk: run,
        })
        .then(
          () => undefined,
          () => undefined,
        );
    } else {
      void run().catch(() => undefined);
    }
  };

  if (!canEdit) {
    if (!checked) {
      return <Typography.Text type="secondary">—</Typography.Text>;
    }
    return (
      <Typography.Text strong style={{ color: palette.passStrong }}>
        {cell?.contributionLevel ? cell.contributionLevel : <CheckOutlined />}
      </Typography.Text>
    );
  }

  return (
    <Checkbox
      checked={checked}
      disabled={busy}
      aria-label={
        cell?.contributionLevel
          ? `${ariaLabel}, mức ${cell.contributionLevel}`
          : ariaLabel
      }
      onChange={(event) => handleToggle(event.target.checked)}
    >
      {cell?.contributionLevel}
    </Checkbox>
  );
}

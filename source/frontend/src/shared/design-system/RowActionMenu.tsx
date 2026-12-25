import { MoreOutlined } from '@ant-design/icons';
import { Button, Dropdown } from 'antd';
import type { MenuProps } from 'antd';

export interface RowActionMenuProps {
  items: MenuProps['items'];
  ariaLabel?: string;
  disabled?: boolean;
}

export function RowActionMenu({
  items,
  ariaLabel = 'Thao tác',
  disabled,
}: RowActionMenuProps) {
  return (
    <Dropdown
      menu={{ items }}
      trigger={['click']}
      placement="bottomRight"
      disabled={disabled}
    >
      <Button
        type="text"
        size="middle"
        style={{ minWidth: 34, minHeight: 34 }}
        icon={<MoreOutlined />}
        aria-label={ariaLabel}
        disabled={disabled}
      />
    </Dropdown>
  );
}

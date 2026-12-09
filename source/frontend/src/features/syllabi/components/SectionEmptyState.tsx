import { theme, Typography } from 'antd';

interface SectionEmptyStateProps {
  description: string;
}

export function SectionEmptyState({ description }: SectionEmptyStateProps) {
  const { token } = theme.useToken();
  return (
    <div
      style={{
        padding: `${token.paddingSM}px ${token.padding}px`,
        border: `1px solid ${token.colorBorderSecondary}`,
        borderRadius: token.borderRadiusSM,
        background: token.colorFillAlter,
      }}
    >
      <Typography.Text type="secondary">{description}</Typography.Text>
    </div>
  );
}

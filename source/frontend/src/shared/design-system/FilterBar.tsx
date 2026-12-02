import { ConfigProvider } from 'antd';
import type { ThemeConfig } from 'antd';
import type { ReactNode } from 'react';

interface FilterBarProps {
  children: ReactNode;
  className?: string;
  /** Nội dung căn phải, ví dụ số kết quả hoặc nút xóa lọc */
  extra?: ReactNode;
}

const filterTheme: ThemeConfig = { token: { controlHeight: 32 } };

export function FilterBar({ children, className, extra }: FilterBarProps) {
  return (
    <ConfigProvider componentSize="middle" theme={filterTheme}>
      <div className={className ? `list-filters ${className}` : 'list-filters'}>
        {children}
        {extra && <div className="list-filters-extra">{extra}</div>}
      </div>
    </ConfigProvider>
  );
}

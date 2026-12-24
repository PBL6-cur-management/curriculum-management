import { Flex, Input, Table, type TableProps } from 'antd';
import { useState } from 'react';

interface ImpactTableProps<T extends object> {
  rows: T[];
  columns: TableProps<T>['columns'];
  rowKey: TableProps<T>['rowKey'];
  searchText: (row: T) => string;
  label: string;
  width?: number;
  height?: number;
}

// Keep the full selection separate from the rows visible during review.
export function ImpactTable<T extends object>({
  rows,
  columns,
  rowKey,
  searchText,
  label,
  width = 440,
  height = 260,
}: ImpactTableProps<T>) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const searchable = rows.length > 5;
  const term = searchable ? query.trim().toLocaleLowerCase('vi') : '';
  const visible = term
    ? rows.filter((row) =>
        searchText(row).toLocaleLowerCase('vi').includes(term),
      )
    : rows;
  return (
    <Flex
      vertical
      gap={8}
      role="region"
      aria-label={label}
      style={{ minWidth: 0 }}
    >
      {searchable && (
        <Input.Search
          aria-label={label}
          placeholder={label}
          allowClear
          value={query}
          onPressEnter={(event) => event.preventDefault()}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(1);
          }}
        />
      )}
      <Table<T>
        size="small"
        rowKey={rowKey}
        columns={columns}
        dataSource={visible}
        scroll={{ x: width, y: height }}
        pagination={{
          current: Math.min(page, Math.ceil(visible.length / 6) || 1),
          onChange: setPage,
          pageSize: 6,
          showSizeChanger: false,
          hideOnSinglePage: true,
        }}
        locale={{
          emptyText: term
            ? 'Không tìm thấy kết quả. Hãy đổi từ khóa.'
            : 'Chưa có dữ liệu.',
        }}
      />
    </Flex>
  );
}

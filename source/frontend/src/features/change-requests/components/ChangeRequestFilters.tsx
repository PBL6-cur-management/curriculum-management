import { Flex, InputNumber, Select, Space, Switch, Typography } from 'antd';
import { REQUEST_STATUS_LABELS } from '../../../shared/change-requests/requestStatus';
import type {
  ChangeRequestQuery,
  ChangeRequestStatus,
  ChangeRequestType,
  RequestOrigin,
} from '../api/changeRequests';
import {
  ORIGIN_LABELS,
  REQUEST_TYPE_LABELS,
} from '../constants/changeRequestLabels';

interface ChangeRequestFiltersProps {
  value: ChangeRequestQuery;
  onChange: (filters: Partial<ChangeRequestQuery>) => void;
}

const options = <T extends string>(labels: Record<T, string>) =>
  (Object.keys(labels) as T[]).map((key) => ({
    value: key,
    label: labels[key],
  }));

// Filters of MH-38: status, type, origin (US-055 AC4), days waiting (US-070 AC4) and "my requests".
export function ChangeRequestFilters({
  value,
  onChange,
}: ChangeRequestFiltersProps) {
  return (
    <Flex className="list-filters" gap="small" wrap align="center">
      <Select<ChangeRequestStatus>
        popupMatchSelectWidth={false}
        allowClear
        aria-label="Trạng thái"
        placeholder="Trạng thái"
        style={{ minWidth: 200 }}
        value={value.status}
        options={options(REQUEST_STATUS_LABELS)}
        onChange={(status) => onChange({ status })}
      />
      <Select<ChangeRequestType>
        popupMatchSelectWidth={false}
        allowClear
        aria-label="Loại đề xuất"
        placeholder="Loại đề xuất"
        style={{ minWidth: 240 }}
        value={value.requestType}
        options={options(REQUEST_TYPE_LABELS)}
        onChange={(requestType) => onChange({ requestType })}
      />
      <Select<RequestOrigin>
        popupMatchSelectWidth={false}
        allowClear
        aria-label="Nguồn"
        placeholder="Nguồn"
        style={{ minWidth: 200 }}
        value={value.origin}
        options={options(ORIGIN_LABELS)}
        onChange={(origin) => onChange({ origin })}
      />
      <Space.Compact>
        <Space.Addon>Chờ từ</Space.Addon>
        <InputNumber
          min={1}
          precision={0}
          aria-label="Số ngày chờ tối thiểu"
          style={{ width: 80 }}
          value={value.minDaysWaiting}
          onChange={(minDaysWaiting) =>
            onChange({ minDaysWaiting: minDaysWaiting ?? undefined })
          }
        />
        <Space.Addon>ngày</Space.Addon>
      </Space.Compact>
      <Flex gap="small" align="center">
        <Switch
          aria-label="Chỉ đề xuất của tôi"
          checked={value.mine === true}
          onChange={(mine) => onChange({ mine: mine || undefined })}
        />
        <Typography.Text>Chỉ đề xuất của tôi</Typography.Text>
      </Flex>
    </Flex>
  );
}

import { Alert, Button, Form, Modal, Radio, Select, Typography } from 'antd';
import { useState } from 'react';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import { useDebouncedValue } from '../../../shared/hooks/useDebouncedValue';
import type { EquivalenceGroup } from '../api/equivalenceGroups';
import {
  useEquivalenceGroupList,
  useMergeEquivalenceGroups,
} from '../hooks/useEquivalenceGroups';
import type { OtherGroupRef } from './AddMemberModal';

export const MERGE_CONFIRM_TEXT =
  'Nhóm còn lại sẽ bị xóa; các học phần của nó chuyển sang nhóm được giữ.';
const GROUP_OPTIONS_PAGE_SIZE = 100;
const SEARCH_DEBOUNCE_MS = 300;

interface MergeGroupsModalProps {
  group: EquivalenceGroup;
  // Preselected when the merge was offered from a failed "add course".
  otherGroup?: OtherGroupRef;
  onClose: () => void;
}

interface MergeValues {
  otherGroupId: string;
  keptId: string;
}

export function MergeGroupsModal({
  group,
  otherGroup,
  onClose,
}: MergeGroupsModalProps) {
  const [form] = Form.useForm<MergeValues>();
  const otherGroupId = Form.useWatch('otherGroupId', form);
  const merge = useMergeEquivalenceGroups();
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedQuery = useDebouncedValue(
    searchTerm.trim(),
    SEARCH_DEBOUNCE_MS,
  );
  const [knownGroups, setKnownGroups] = useState<Record<string, string>>(() =>
    otherGroup ? { [otherGroup.id]: otherGroup.groupCode } : {},
  );
  const { data, isFetching, isError, refetch } = useEquivalenceGroupList({
    page: 1,
    pageSize: GROUP_OPTIONS_PAGE_SIZE,
    ...(debouncedQuery ? { q: debouncedQuery } : {}),
  });
  const extraSelected =
    otherGroupId && knownGroups[otherGroupId]
      ? [{ id: otherGroupId, groupCode: knownGroups[otherGroupId] }]
      : [];
  const choices = [
    ...(otherGroup ? [otherGroup] : []),
    ...extraSelected,
    ...(data?.items ?? []),
  ]
    .filter(
      (item, index, all) =>
        item.id !== group.id &&
        all.findIndex((other) => other.id === item.id) === index,
    )
    .map((item) => ({ id: item.id, groupCode: item.groupCode }));
  const other = choices.find((item) => item.id === otherGroupId);

  const onFinish = (values: MergeValues) => {
    // A kept id left over from a previously chosen group falls back to this group.
    const keptId =
      values.keptId === values.otherGroupId ? values.otherGroupId : group.id;
    const removedId = keptId === group.id ? values.otherGroupId : group.id;
    merge.mutate(
      { keptId, otherGroupId: removedId },
      {
        onSuccess: onClose,
        onError: (reason) =>
          setError(errorMessage(reason, 'Không gộp được hai nhóm.')),
      },
    );
  };

  return (
    <Modal
      open
      centered
      title={`Gộp nhóm ${group.groupCode}`}
      closable={!merge.isPending}
      mask={{ closable: !merge.isPending }}
      keyboard={!merge.isPending}
      cancelButtonProps={{ disabled: merge.isPending }}
      onCancel={() => {
        if (!merge.isPending) onClose();
      }}
      onOk={() => form.submit()}
      confirmLoading={merge.isPending}
      okText="Gộp nhóm"
      cancelText="Hủy"
    >
      {isError && (
        <Alert
          type="error"
          showIcon
          title="Không tải được danh sách nhóm tương đương."
          action={
            <Button
              size="small"
              loading={isFetching}
              onClick={() => void refetch()}
            >
              Thử lại
            </Button>
          }
          style={{ marginBottom: 16 }}
        />
      )}
      {error && (
        <Alert
          type="error"
          showIcon
          title={error}
          style={{ marginBottom: 16 }}
        />
      )}
      <Form
        form={form}
        layout="vertical"
        onFinish={onFinish}
        onValuesChange={() => setError(null)}
        initialValues={{ otherGroupId: otherGroup?.id, keptId: group.id }}
      >
        <Form.Item
          name="otherGroupId"
          label="Gộp với nhóm"
          rules={[{ required: true, message: 'Chọn nhóm cần gộp.' }]}
        >
          <Select
            showSearch={{
              onSearch: setSearchTerm,
              filterOption: false,
            }}
            loading={isFetching}
            placeholder="Tìm và chọn nhóm"
            options={choices.map((item) => ({
              value: item.id,
              label: item.groupCode,
            }))}
            onChange={(nextId, option) => {
              form.setFieldValue('keptId', group.id);
              if (
                nextId &&
                option &&
                !Array.isArray(option) &&
                typeof option.label === 'string'
              ) {
                setKnownGroups((prev) => ({ ...prev, [nextId]: option.label }));
              }
            }}
          />
        </Form.Item>
        {other && (
          <Form.Item name="keptId" label="Giữ mã nhóm">
            <Radio.Group
              options={[
                { value: group.id, label: group.groupCode },
                { value: other.id, label: other.groupCode },
              ]}
            />
          </Form.Item>
        )}
        <Typography.Paragraph type="secondary">
          {MERGE_CONFIRM_TEXT}
        </Typography.Paragraph>
      </Form>
    </Modal>
  );
}

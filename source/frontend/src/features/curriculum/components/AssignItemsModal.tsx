import { Alert, App, Flex, Modal, Tooltip, Transfer } from 'antd';
import { useState } from 'react';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import type { Curriculum, ElectiveGroup } from '../api/curriculum';
import { useAssignGroupItems } from '../hooks/useCurriculum';

interface AssignItemsModalProps {
  curriculum: Curriculum;
  group: ElectiveGroup;
  onClose: () => void;
}

// Offer ungrouped electives and members of this group within the same track (US-026).
export function AssignItemsModal({
  curriculum,
  group,
  onClose,
}: AssignItemsModalProps) {
  const { message } = App.useApp();
  const assign = useAssignGroupItems(curriculum.version.id);
  const [selected, setSelected] = useState<string[]>(group.itemIds);
  const [checkedKeys, setCheckedKeys] = useState<string[]>([]);
  const eligible = curriculum.items.filter(
    (item) =>
      item.isElective &&
      (item.electiveGroup === null || item.electiveGroup.id === group.id),
  );
  const offered = eligible.filter(
    (item) => (item.track?.id ?? null) === (group.trackId ?? null),
  );
  const offeredIds = new Set(offered.map((item) => item.id));
  const targetKeys = selected.filter((id) => offeredIds.has(id));
  const targetKeySet = new Set(targetKeys);
  const pendingLeftKeys = checkedKeys.filter(
    (id) => offeredIds.has(id) && !targetKeySet.has(id),
  );
  const hasOutOfTrackMembers = eligible.some(
    (item) => item.electiveGroup?.id === group.id && !offeredIds.has(item.id),
  );
  const submit = () => {
    const finalIds = Array.from(new Set([...targetKeys, ...pendingLeftKeys]));
    assign.mutate(
      { groupId: group.id, itemIds: finalIds },
      {
        onSuccess: () => {
          void message.success('Đã lưu danh sách học phần của nhóm.');
          onClose();
        },
        onError: (reason) =>
          void message.error(
            errorMessage(reason, 'Không lưu được danh sách học phần.'),
          ),
      },
    );
  };
  return (
    <Modal
      open
      centered
      width={840}
      title={`Chọn học phần cho nhóm ${group.groupCode}`}
      okText="Lưu"
      cancelText="Hủy"
      closable={!assign.isPending}
      keyboard={!assign.isPending}
      mask={{ closable: !assign.isPending }}
      cancelButtonProps={{ disabled: assign.isPending }}
      onCancel={() => {
        if (!assign.isPending) onClose();
      }}
      onOk={submit}
      confirmLoading={assign.isPending}
      destroyOnHidden
    >
      <Flex vertical gap="middle">
        {offered.length < eligible.length && (
          <Alert
            type={hasOutOfTrackMembers ? 'warning' : 'info'}
            showIcon
            title={
              group.trackId
                ? 'Chỉ hiển thị học phần tự chọn cùng định hướng chuyên sâu với nhóm.'
                : 'Chỉ hiển thị học phần tự chọn thuộc khung chung.'
            }
            description={
              hasOutOfTrackMembers
                ? 'Các học phần đã gán sai phạm vi sẽ được gỡ khỏi nhóm khi lưu.'
                : undefined
            }
          />
        )}
        {pendingLeftKeys.length > 0 && (
          <Alert
            type="info"
            showIcon
            title={`Đã tích ${pendingLeftKeys.length} học phần bên trái — bấm Lưu sẽ tự động thêm vào nhóm ${group.groupCode}.`}
          />
        )}
        <Transfer
          showSearch
          dataSource={offered.map((item) => ({
            key: item.id,
            title: `${item.course.courseCode} — ${item.course.courseName} (${item.course.credits} TC)`,
          }))}
          titles={['Tự chọn chưa thuộc nhóm', `Trong nhóm ${group.groupCode}`]}
          targetKeys={targetKeys}
          selectedKeys={checkedKeys}
          onSelectChange={(sourceSelected, targetSelected) =>
            setCheckedKeys(
              [...sourceSelected, ...targetSelected].map((key) => String(key)),
            )
          }
          onChange={(keys) => {
            setSelected(keys as string[]);
            setCheckedKeys([]);
          }}
          render={(entry) => (
            <Tooltip title={entry.title}>
              <span>{entry.title}</span>
            </Tooltip>
          )}
          filterOption={(input, entry) =>
            (entry.title ?? '')
              .toLocaleLowerCase('vi')
              .includes(input.toLocaleLowerCase('vi'))
          }
          styles={{ section: { width: 356, height: 320 } }}
          locale={{ itemUnit: 'học phần', itemsUnit: 'học phần' }}
        />
      </Flex>
    </Modal>
  );
}

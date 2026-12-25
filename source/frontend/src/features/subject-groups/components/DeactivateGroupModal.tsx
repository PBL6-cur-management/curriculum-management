import { modalLock } from '../../../shared/design-system/modalLock';
import { App, Alert, List, Modal, Spin, Typography } from 'antd';
import { useState } from 'react';
import { ApiError } from '../../../shared/api/client';
import type { SubjectGroupSummary } from '../../../shared/subject-groups/subjectGroups';
import {
  useDeactivateSubjectGroup,
  useDeactivationImpact,
} from '../hooks/useSubjectGroupAdmin';

interface DeactivateGroupModalProps {
  group: SubjectGroupSummary | null;
  onClose: () => void;
}
export function DeactivateGroupModal({
  group,
  onClose,
}: DeactivateGroupModalProps) {
  const { message } = App.useApp();
  const impact = useDeactivationImpact(group?.id ?? null);
  const deactivate = useDeactivateSubjectGroup();
  const [error, setError] = useState('');
  async function confirm() {
    if (!group) return;
    try {
      await deactivate.mutateAsync(group.id);
      void message.success('Đã ngừng sử dụng nhóm.');
      onClose();
    } catch (reason) {
      setError(
        reason instanceof ApiError
          ? reason.message
          : 'Không thể ngừng sử dụng nhóm',
      );
    }
  }
  return (
    <Modal
      open={group !== null}
      title={`Ngừng sử dụng nhóm ${group?.groupName ?? ''}`}
      cancelText="Hủy"
      okText="Ngừng sử dụng"
      okButtonProps={{ danger: true, disabled: !impact.data || impact.isError }}
      confirmLoading={deactivate.isPending}
      {...modalLock(deactivate.isPending, onClose)}
      onOk={() => void confirm()}
    >
      {impact.isError ? (
        <Alert
          type="error"
          title="Không tải được danh sách ảnh hưởng; chưa thể ngừng sử dụng nhóm."
        />
      ) : !impact.data ? (
        <Spin />
      ) : (
        <>
          <Typography.Paragraph>
            {impact.data.activeMemberCount} thành viên đang hiệu lực
          </Typography.Paragraph>
          <Typography.Paragraph>
            Điều phối:{' '}
            {impact.data.activeCoordinators
              .map((person) => person.fullName)
              .join(', ') || 'Không có'}
          </Typography.Paragraph>
          <div style={{ maxHeight: 240, overflowY: 'auto' }}>
            <List
              dataSource={impact.data.courses}
              locale={{ emptyText: 'Không có học phần nào đang gắn với nhóm' }}
              renderItem={(course) => (
                <List.Item>
                  {course.courseCode} — {course.courseName}
                </List.Item>
              )}
            />
          </div>
          <Typography.Paragraph>
            Nhóm không bị xóa; thành viên và Điều phối mất phạm vi trên nhóm cho
            tới khi kích hoạt lại.
          </Typography.Paragraph>
        </>
      )}
      {error && <Alert type="error" title={error} />}
    </Modal>
  );
}

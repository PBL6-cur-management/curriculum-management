import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  StopOutlined,
} from '@ant-design/icons';
import { useState } from 'react';
import { App, Table, Tag } from 'antd';
import type { MenuProps, TableColumnsType } from 'antd';
import dayjs from 'dayjs';
import { ApiError } from '../../../shared/api/client';
import { RowActionMenu } from '../../../shared/design-system';
import {
  formatPeriod,
  VALIDITY_STATE_COLORS,
  VALIDITY_STATE_LABELS,
} from '../../../shared/validity/validity';
import type { SubjectGroupMember } from '../api/subjectGroupAdmin';
import { EndMemberModal } from './EndMemberModal';
import {
  useDemoteCoordinator,
  usePromoteCoordinator,
  useRevokeMember,
} from '../hooks/useSubjectGroupAdmin';

interface MemberTableProps {
  groupId: string;
  rows: SubjectGroupMember[];
  canManage: boolean;
  activeCoordinatorIds?: ReadonlySet<string>;
}
export function MemberTable({
  groupId,
  rows,
  canManage,
  activeCoordinatorIds,
}: MemberTableProps) {
  const [ending, setEnding] = useState<SubjectGroupMember | null>(null);
  const { message, modal } = App.useApp();
  const revoke = useRevokeMember();
  const promote = usePromoteCoordinator();
  const demote = useDemoteCoordinator();

  async function revokeRow(row: SubjectGroupMember) {
    try {
      await revoke.mutateAsync({ groupId, memberId: row.id });
      void message.success('Đã thu hồi thành viên.');
    } catch (error) {
      void message.error(
        error instanceof ApiError
          ? error.message
          : 'Không thể thu hồi dòng thành viên',
      );
      throw error;
    }
  }

  async function confirmPromote(row: SubjectGroupMember) {
    await modal.confirm({
      title: `Thăng cấp ${row.lecturer.fullName} làm Điều phối?`,
      content:
        'Giảng viên sẽ được gán vai trò Điều phối nhóm chuyên môn kể từ hôm nay.',
      okText: 'Thăng cấp Điều phối',
      cancelText: 'Hủy',
      onOk: async () => {
        try {
          await promote.mutateAsync({
            groupId,
            lecturerId: row.lecturer.id,
          });
          void message.success('Đã thăng cấp Điều phối.');
        } catch (error) {
          void message.error(
            error instanceof ApiError
              ? error.message
              : 'Không thể thăng cấp Điều phối',
          );
          throw error;
        }
      },
    });
  }

  async function confirmDemote(row: SubjectGroupMember) {
    await modal.confirm({
      title: `Hạ quyền Điều phối của ${row.lecturer.fullName}?`,
      content:
        'Quyền Điều phối sẽ kết thúc hiệu lực; giảng viên vẫn giữ tư cách Thành viên nhóm.',
      okText: 'Hạ xuống Thành viên',
      cancelText: 'Hủy',
      onOk: async () => {
        try {
          await demote.mutateAsync({
            groupId,
            lecturerId: row.lecturer.id,
          });
          void message.success('Đã hạ xuống Thành viên.');
        } catch (error) {
          void message.error(
            error instanceof ApiError
              ? error.message
              : 'Không thể hạ quyền Điều phối',
          );
          throw error;
        }
      },
    });
  }

  const columns: TableColumnsType<SubjectGroupMember> = [
    {
      title: 'Mã giảng viên',
      render: (_value, row) => (
        <>
          {row.lecturer.userCode}
          {row.lecturer.status === 'DISABLED' && <Tag>Đã vô hiệu hóa</Tag>}
        </>
      ),
    },
    { title: 'Họ tên', render: (_value, row) => row.lecturer.fullName },
    {
      title: 'Thời hạn',
      render: (_value, row) => formatPeriod(row.validFrom, row.validTo),
    },
    {
      title: 'Trạng thái',
      render: (_value, row) => (
        <Tag color={VALIDITY_STATE_COLORS[row.state]}>
          {VALIDITY_STATE_LABELS[row.state]}
        </Tag>
      ),
    },
    {
      title: 'Người gán',
      render: (_value, row) =>
        `${row.assignedBy?.fullName ?? '—'} · ${dayjs(row.createdAt).format('DD/MM/YYYY HH:mm')}`,
    },
    {
      title: 'Người thu hồi',
      render: (_value, row) =>
        row.revokedBy
          ? `${row.revokedBy.fullName} · ${row.revokedAt ? dayjs(row.revokedAt).format('DD/MM/YYYY HH:mm') : ''}`
          : '—',
    },
    ...(canManage
      ? [
          {
            title: 'Thao tác',
            key: 'actions',
            width: 72,
            align: 'center' as const,
            fixed: 'right' as const,
            render: (_: unknown, row: SubjectGroupMember) => {
              if (!['ACTIVE', 'SCHEDULED'].includes(row.state)) return null;
              const items: MenuProps['items'] = [];
              if (
                row.state === 'ACTIVE' &&
                row.memberRole === 'MEMBER' &&
                !activeCoordinatorIds?.has(row.lecturer.id)
              ) {
                items.push({
                  key: 'promote',
                  icon: <ArrowUpOutlined />,
                  label: 'Thăng cấp Điều phối',
                  onClick: () => confirmPromote(row),
                });
              }
              if (row.state === 'ACTIVE' && row.memberRole === 'COORDINATOR') {
                items.push({
                  key: 'demote',
                  icon: <ArrowDownOutlined />,
                  label: 'Hạ xuống Thành viên',
                  onClick: () => confirmDemote(row),
                });
              }
              items.push(
                {
                  key: 'end',
                  icon: <StopOutlined />,
                  label: 'Kết thúc',
                  onClick: () => setEnding(row),
                },
                { type: 'divider' },
                {
                  key: 'revoke',
                  icon: <DeleteOutlined />,
                  label: 'Thu hồi',
                  danger: true,
                  onClick: async () => {
                    await modal.confirm({
                      title: 'Thu hồi dòng thành viên?',
                      content:
                        'Dùng khi dòng này nhập nhầm. Lịch sử vẫn giữ dòng đã thu hồi.',
                      okText: 'Thu hồi',
                      cancelText: 'Hủy',
                      okButtonProps: { danger: true },
                      onOk: () => revokeRow(row),
                    });
                  },
                },
              );
              return (
                <RowActionMenu
                  items={items}
                  ariaLabel={`Thao tác thành viên ${row.lecturer.fullName}`}
                />
              );
            },
          },
        ]
      : []),
  ];
  return (
    <>
      <Table
        rowKey="id"
        columns={columns}
        dataSource={rows}
        scroll={{ x: 'max-content' }}
        pagination={false}
      />
      <EndMemberModal
        key={ending?.id ?? 'closed'}
        groupId={groupId}
        row={ending}
        onClose={() => setEnding(null)}
      />
    </>
  );
}

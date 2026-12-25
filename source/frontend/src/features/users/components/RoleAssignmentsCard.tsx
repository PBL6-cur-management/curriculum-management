import { useCan } from '../../../shared/auth/useCan';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { useState } from 'react';
import {
  Alert,
  App,
  Button,
  Card,
  Popconfirm,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import { Link } from 'react-router';
import { ROUTES } from '../../../routes';
import type { TableColumnsType } from 'antd';
import { useMe } from '../../../shared/auth/useMe';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import { useRoleAssignments, useRevokeRole } from '../hooks/useRoleAssignments';
import type { RoleAssignment } from '../api/roleAssignments';
import {
  formatPeriod,
  VALIDITY_STATE_COLORS,
  VALIDITY_STATE_LABELS,
} from '../../../shared/validity/validity';
import { SCOPE_TYPE_LABELS } from '../constants/userLabels';
import { AssignRoleModal } from './AssignRoleModal';

interface RoleAssignmentsCardProps {
  userId: string;
}

export function RoleAssignmentsCard({ userId }: RoleAssignmentsCardProps) {
  const { data: me } = useMe();
  const { message } = App.useApp();
  const canManageUnits = useCan(PERMISSIONS.orgUnitManage, {
    excludePublicDemo: true,
  });
  const canChange = Boolean(me && me.id !== userId);
  const { data = [], isPending, isError, refetch } = useRoleAssignments(userId);
  const revoke = useRevokeRole(userId);
  const [assigning, setAssigning] = useState(false);
  const columns: TableColumnsType<RoleAssignment> = [
    {
      title: 'Vai trò',
      render: (_, row) => row.role.roleName,
    },
    {
      title: 'Phạm vi',
      render: (_, row) =>
        row.scopeUnit
          ? `${SCOPE_TYPE_LABELS[row.scopeType]}: ${row.scopeUnit.unitName}`
          : SCOPE_TYPE_LABELS[row.scopeType],
    },
    {
      title: 'Thời hạn',
      render: (_, row) =>
        row.derived ? '—' : formatPeriod(row.validFrom, row.validTo),
    },
    {
      title: 'Trạng thái',
      render: (_, row) => (
        <Tag color={VALIDITY_STATE_COLORS[row.state]}>
          {VALIDITY_STATE_LABELS[row.state]}
        </Tag>
      ),
    },
    {
      title: 'Người gán',
      render: (_, row) =>
        `${row.assignedBy?.fullName ?? 'Hệ thống'}${row.createdAt ? ` · ${new Date(row.createdAt).toLocaleString('vi-VN')}` : ''}`,
    },
    {
      title: 'Người thu hồi',
      render: (_, row) =>
        row.revokedBy
          ? `${row.revokedBy.fullName} · ${row.revokedAt ? new Date(row.revokedAt).toLocaleString('vi-VN') : ''}`
          : '—',
    },
    {
      title: '',
      render: (_, row) =>
        row.derived ? (
          <Tooltip title="Suy ra từ phân công; thay đổi ở màn hình phân công">
            Theo phân công
          </Tooltip>
        ) : canChange &&
          (row.state === 'ACTIVE' || row.state === 'SCHEDULED') &&
          row.id ? (
          <Popconfirm
            title={`Thu hồi vai trò ${row.role.roleName}?`}
            okText="Thu hồi"
            cancelText="Hủy"
            onConfirm={async () => {
              try {
                await revoke.mutateAsync(row.id!);
                void message.success('Đã thu hồi vai trò');
              } catch (error) {
                void message.error(
                  errorMessage(
                    error,
                    'Không thu hồi được vai trò. Vui lòng thử lại.',
                  ),
                );

              }
            }}
          >
            <Button danger size="small" disabled={revoke.isPending}>
              Thu hồi
            </Button>
          </Popconfirm>
        ) : null,
    },
  ];
  return (
    <Card
      title="Vai trò và phạm vi"
      extra={
        canChange && (
          <Button type="primary" onClick={() => setAssigning(true)}>
            Gán vai trò
          </Button>
        )
      }
    >
      {isError ? (
        <Alert
          type="error"
          showIcon
          title="Không tải được lịch sử gán vai trò"
          action={<Button onClick={() => void refetch()}>Thử lại</Button>}
        />
      ) : (
        <Table<RoleAssignment>
          scroll={{ x: 'max-content' }}
          rowKey={(row) =>
            row.id ??
            `${row.role.roleCode}-${row.scopeType}-${row.scopeUnit?.id ?? ''}`
          }
          columns={columns}
          dataSource={data}
          loading={isPending}
          pagination={false}
        />
      )}
      <Typography.Paragraph type="secondary" style={{ marginTop: 16 }}>
        Đổi phạm vi bằng cách thu hồi dòng cũ rồi gán dòng mới; lịch sử giữ cả
        hai.
      </Typography.Paragraph>
      {canManageUnits && data.some((row) => row.role.roleCode === 'R2') && (
        <Typography.Paragraph>
          <Link to={ROUTES.orgUnits}>
            Quản lý bổ nhiệm LĐ Khoa tại Đơn vị →
          </Link>
        </Typography.Paragraph>
      )}
      <AssignRoleModal
        userId={userId}
        open={assigning}
        onClose={() => setAssigning(false)}
      />
    </Card>
  );
}

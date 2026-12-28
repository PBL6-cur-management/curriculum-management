import {
  EditOutlined,
  EyeOutlined,
  PlayCircleOutlined,
  StopOutlined,
} from '@ant-design/icons';
import { useState } from 'react';
import { App, Button, Card, Result, Select, Table, Tag } from 'antd';
import type { MenuProps, TableColumnsType } from 'antd';
import { Link, generatePath } from 'react-router';
import { ROUTES } from '../../../routes';
import { useCan } from '../../../shared/auth/useCan';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { OrgUnitSelect } from '../../../shared/org-units/OrgUnitSelect';
import {
  type SubjectGroupListParams,
  type SubjectGroupSummary,
} from '../../../shared/subject-groups/subjectGroups';
import { useSubjectGroups } from '../../../shared/subject-groups/useSubjectGroups';
import { CoordinatorCell } from '../components/CoordinatorCell';
import { SubjectGroupFormModal } from '../components/SubjectGroupFormModal';
import { DeactivateGroupModal } from '../components/DeactivateGroupModal';
import { useActivateSubjectGroup } from '../hooks/useSubjectGroupAdmin';
import {
  GROUP_STATUS_COLORS,
  GROUP_STATUS_LABELS,
} from '../constants/subjectGroupLabels';
import {
  FilterBar,
  PageHeader,
  RowActionMenu,
} from '../../../shared/design-system';

export function SubjectGroupListPage() {
  const canManage = useCan(PERMISSIONS.orgUnitManage, {
    excludePublicDemo: true,
  });
  const [params, setParams] = useState<SubjectGroupListParams>({
    status: 'ACTIVE',
  });
  const [editing, setEditing] = useState<SubjectGroupSummary | undefined>();
  const [formOpen, setFormOpen] = useState(false);
  const [deactivating, setDeactivating] = useState<SubjectGroupSummary | null>(
    null,
  );
  const { message } = App.useApp();
  const {
    data = [],
    isFetching,
    isFetchedAfterMount,
    isError,
  } = useSubjectGroups(params);
  const activate = useActivateSubjectGroup();
  async function activateGroup(group: SubjectGroupSummary) {
    try {
      await activate.mutateAsync(group.id);
      void message.success('Đã kích hoạt nhóm.');
    } catch (error) {
      message.error(
        error instanceof Error ? error.message : 'Không thể kích hoạt nhóm',
      );
    }
  }
  const columns: TableColumnsType<SubjectGroupSummary> = [
    {
      title: 'Mã nhóm',
      dataIndex: 'groupCode',
      width: 100,
      ellipsis: { showTitle: true },
    },
    {
      title: 'Tên nhóm',
      width: 200,
      ellipsis: { showTitle: true },
      render: (_value, group) => (
        <Link
          to={generatePath(ROUTES.subjectGroupDetail, { groupId: group.id })}
        >
          {group.groupName}
        </Link>
      ),
    },
    {
      title: 'Khoa',
      width: 160,
      ellipsis: { showTitle: true },
      render: (_value, group) => group.faculty.unitName,
    },
    {
      title: 'Thành viên',
      dataIndex: 'activeMemberCount',
      width: 110,
      align: 'right',
      onCell: () => ({ style: { fontVariantNumeric: 'tabular-nums' } }),
    },
    {
      title: 'Điều phối',
      width: 200,
      ellipsis: { showTitle: true },
      render: (_value, group) => <CoordinatorCell group={group} />,
    },
    {
      title: 'Trạng thái',
      width: 140,
      render: (_value, group) => (
        <Tag color={GROUP_STATUS_COLORS[group.status]}>
          {GROUP_STATUS_LABELS[group.status]}
        </Tag>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 88,
      align: 'center',
      fixed: 'right',
      render: (_: unknown, group: SubjectGroupSummary) => {
        const items: MenuProps['items'] = [
          {
            key: 'detail',
            icon: <EyeOutlined />,
            label: (
              <Link
                to={generatePath(ROUTES.subjectGroupDetail, {
                  groupId: group.id,
                })}
              >
                Chi tiết
              </Link>
            ),
          },
          ...(canManage
            ? [
                {
                  key: 'edit',
                  icon: <EditOutlined />,
                  label: 'Sửa',
                  onClick: () => {
                    setEditing(group);
                    setFormOpen(true);
                  },
                },
                { type: 'divider' as const },
                group.status === 'ACTIVE'
                  ? {
                      key: 'deactivate',
                      icon: <StopOutlined />,
                      label: 'Ngừng sử dụng',
                      danger: true,
                      onClick: () => setDeactivating(group),
                    }
                  : {
                      key: 'activate',
                      disabled: activate.isPending,
                      icon: <PlayCircleOutlined />,
                      label: 'Kích hoạt lại',
                      onClick: () => void activateGroup(group),
                    },
              ]
            : []),
        ];
        return (
          <RowActionMenu
            items={items}
            ariaLabel={`Thao tác nhóm ${group.groupCode}`}
          />
        );
      },
    },
  ];
  if (isError)
    return <Result status="error" title="Không tải được nhóm chuyên môn" />;
  return (
    <>
      <PageHeader
        title="Nhóm chuyên môn"
        actions={
          canManage && (
            <Button
              type="primary"
              onClick={() => {
                setEditing(undefined);
                setFormOpen(true);
              }}
            >
              Thêm nhóm
            </Button>
          )
        }
      />
      <FilterBar>
        <OrgUnitSelect
          popupMatchSelectWidth={false}
          types={['FACULTY']}
          style={{ width: 220 }}
          value={params.facultyId}
          onChange={(facultyId) =>
            setParams((current) => ({
              ...current,
              facultyId: facultyId ?? undefined,
            }))
          }
        />
        <Select
          allowClear
          placeholder="Trạng thái"
          popupMatchSelectWidth={false}
          value={params.status}
          onChange={(status) =>
            setParams((current) => ({ ...current, status }))
          }
          options={Object.entries(GROUP_STATUS_LABELS).map(
            ([value, label]) => ({ value, label }),
          )}
        />
      </FilterBar>
      <Card>
        <Table
          rowKey="id"
          loading={isFetching}
          columns={columns}
          dataSource={isFetching && !isFetchedAfterMount ? [] : data}
          tableLayout="fixed"
          scroll={{ x: 998 }}
          locale={{ emptyText: 'Chưa có nhóm chuyên môn' }}
        />
      </Card>
      <SubjectGroupFormModal
        open={formOpen}
        initial={editing}
        onClose={() => setFormOpen(false)}
      />
      <DeactivateGroupModal
        key={deactivating?.id ?? 'closed'}
        group={deactivating}
        onClose={() => setDeactivating(null)}
      />
    </>
  );
}

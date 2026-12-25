import {
  CloseOutlined,
  DeleteOutlined,
  EditOutlined,
  MergeCellsOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import {
  App,
  Button,
  Card,
  Input,
  Result,
  Space,
  Table,
  Tag,
  Tooltip,
} from 'antd';
import type { TableColumnsType } from 'antd';
import { useState } from 'react';
import { Link, generatePath, useSearchParams } from 'react-router';
import { ROUTES } from '../../../routes';
import {
  formatEmpty,
  PageHeader,
  RowActionMenu,
} from '../../../shared/design-system';
import { SectionNav } from '../../../shared/layout/SectionNav';
import {
  DEFAULT_PAGE_SIZE,
  PAGE_SIZE_OPTIONS,
} from '../../../shared/api/pagination';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { useCanEditSchoolWide } from '../../../shared/auth/useCan';
import { useMe } from '../../../shared/auth/useMe';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import type {
  EquivalenceGroup,
  EquivalenceGroupQuery,
} from '../api/equivalenceGroups';
import {
  AddMemberModal,
  type OtherGroupRef,
} from '../components/AddMemberModal';
import { EquivalenceGroupFormModal } from '../components/EquivalenceGroupFormModal';
import { MergeGroupsModal } from '../components/MergeGroupsModal';
import {
  useDissolveEquivalenceGroup,
  useEquivalenceGroupList,
  useRemoveEquivalenceMember,
} from '../hooks/useEquivalenceGroups';

export const DISSOLVE_CONFIRM_TEXT =
  'Các học phần trong nhóm sẽ không còn tương đương với nhau. Thao tác này không hoàn tác được.';

type Dialog =
  | { kind: 'form'; group?: EquivalenceGroup }
  | { kind: 'add'; group: EquivalenceGroup }
  | { kind: 'merge'; group: EquivalenceGroup; otherGroup?: OtherGroupRef };

export function EquivalenceGroupsPage() {
  const [searchParams] = useSearchParams();
  const [query, setQuery] = useState<EquivalenceGroupQuery>({
    page: 1,
    pageSize: DEFAULT_PAGE_SIZE,
    q: searchParams.get('q') ?? undefined,
  });
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const { data, isFetching, error } = useEquivalenceGroupList(query);
  const { data: me } = useMe();
  const hasEditPermission = useCanEditSchoolWide(PERMISSIONS.courseRelationEdit);
  const hasRoles = Array.isArray(me?.roles) && me.roles.length > 0;
  const canEdit =
    hasEditPermission &&
    (!hasRoles || me.roles.some((role) => role.roleCode === 'R1'));
  const { modal, message } = App.useApp();
  const removeMember = useRemoveEquivalenceMember();
  const dissolve = useDissolveEquivalenceGroup();

  const confirmRemove = (group: EquivalenceGroup, courseId: string) => {
    const member = group.members.find((item) => item.id === courseId);
    void modal
      .confirm({
        title: `Bỏ ${member?.courseCode ?? 'học phần'} khỏi nhóm ${group.groupCode}?`,
        okText: 'Bỏ khỏi nhóm',
        cancelText: 'Hủy',
        onOk: () =>
          removeMember
            .mutateAsync({ groupId: group.id, courseId })
            .catch((reason: unknown) => {
              void message.error(
                errorMessage(reason, 'Không bỏ được học phần khỏi nhóm.'),
              );
              throw reason;
            }),
      })
      .then(
        () => undefined,
        () => undefined,
      );
  };
  const confirmDissolve = (group: EquivalenceGroup) => {
    void modal
      .confirm({
        title: `Giải thể nhóm ${group.groupCode}?`,
        content: DISSOLVE_CONFIRM_TEXT,
        okText: 'Giải thể nhóm',
        cancelText: 'Hủy',
        okButtonProps: { danger: true },
        onOk: () =>
          dissolve.mutateAsync(group.id).catch((reason: unknown) => {
            void message.error(
              errorMessage(reason, 'Không giải thể được nhóm.'),
            );
            throw reason;
          }),
      })
      .then(
        () => undefined,
        () => undefined,
      );
  };

  const columns: TableColumnsType<EquivalenceGroup> = [
    {
      title: 'Mã nhóm',
      dataIndex: 'groupCode',
      width: 130,
      onCell: () => ({
        style: { whiteSpace: 'normal', overflowWrap: 'anywhere' },
      }),
    },
    {
      title: 'Học phần',
      width: 400,
      render: (_value, group) => (
        <Space size={[6, 6]} wrap>
          {group.members.map((member) => (
            <Tooltip key={member.id} title={member.courseName}>
              <Tag
                closable={
                  canEdit
                    ? {
                        closeIcon: (
                          <Tooltip title={`Bỏ ${member.courseCode} khỏi nhóm`}>
                            <button
                              type="button"
                              aria-label={`Bỏ ${member.courseCode} khỏi nhóm`}
                              style={{
                                border: 0,
                                background: 'transparent',
                                padding: '0 2px',
                                marginInlineStart: 4,
                                cursor: 'pointer',
                                color: 'inherit',
                                lineHeight: 1,
                                display: 'inline-flex',
                                alignItems: 'center',
                              }}
                            >
                              <CloseOutlined />
                            </button>
                          </Tooltip>
                        ),
                      }
                    : false
                }
                style={{
                  fontSize: 14,
                  padding: '2px 8px',
                  marginInlineEnd: 0,
                  lineHeight: 1.4,
                }}
                onClose={(event) => {
                  event.preventDefault();
                  confirmRemove(group, member.id);
                }}
              >
                <Link
                  to={generatePath(ROUTES.courseDetail, {
                    courseId: member.id,
                  })}
                >
                  {member.courseCode}
                </Link>
              </Tag>
            </Tooltip>
          ))}
        </Space>
      ),
    },
    {
      title: 'Ghi chú',
      dataIndex: 'note',
      width: 260,
      onCell: () => ({
        style: { whiteSpace: 'normal', overflowWrap: 'anywhere' },
      }),
      render: (note: string | null) => formatEmpty(note, 'Không có'),
    },
    ...(canEdit
      ? [
          {
            title: 'Thao tác',
            key: 'actions',
            width: 72,
            align: 'center' as const,
            fixed: 'right' as const,
            render: (_: unknown, group: EquivalenceGroup) => (
              <RowActionMenu
                ariaLabel={`Thao tác nhóm ${group.groupCode}`}
                items={[
                  {
                    key: 'add',
                    icon: <PlusOutlined />,
                    label: 'Thêm học phần',
                    onClick: () => setDialog({ kind: 'add', group }),
                  },
                  {
                    key: 'merge',
                    icon: <MergeCellsOutlined />,
                    label: 'Gộp với nhóm…',
                    onClick: () => setDialog({ kind: 'merge', group }),
                  },
                  {
                    key: 'edit',
                    icon: <EditOutlined />,
                    label: 'Sửa',
                    onClick: () => setDialog({ kind: 'form', group }),
                  },
                  { type: 'divider' as const },
                  {
                    key: 'dissolve',
                    icon: <DeleteOutlined />,
                    label: 'Giải thể',
                    danger: true,
                    onClick: () => confirmDissolve(group),
                  },
                ]}
              />
            ),
          },
        ]
      : []),
  ];

  if (error && !data)
    return (
      <Result
        status="error"
        title={errorMessage(error, 'Không tải được nhóm tương đương')}
      />
    );
  return (
    <>
      <PageHeader
        title="Nhóm học phần tương đương"
        actions={
          canEdit && (
            <Button type="primary" onClick={() => setDialog({ kind: 'form' })}>
              Tạo nhóm
            </Button>
          )
        }
      />
      <SectionNav section="courses" />
      <Card>
        <Input.Search
          allowClear
          defaultValue={query.q}
          placeholder="Tìm theo mã nhóm hoặc mã học phần"
          onSearch={(q) => setQuery({ ...query, q: q || undefined, page: 1 })}
          style={{ maxWidth: 420, marginBottom: 16 }}
        />
        <Table
          rowKey="id"
          tableLayout="fixed"
          loading={isFetching}
          columns={columns}
          dataSource={data?.items ?? []}
          scroll={{ x: 880 }}
          locale={{ emptyText: 'Chưa có nhóm tương đương' }}
          pagination={{
            current: query.page,
            pageSize: query.pageSize,
            total: data?.total ?? 0,
            pageSizeOptions: PAGE_SIZE_OPTIONS,
            showSizeChanger: true,
            onChange: (page, pageSize) =>
              setQuery({ ...query, page, pageSize }),
          }}
        />
      </Card>
      {dialog?.kind === 'form' && (
        <EquivalenceGroupFormModal
          group={dialog.group}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'add' && (
        <AddMemberModal
          group={dialog.group}
          onClose={() => setDialog(null)}
          onMerge={(otherGroup) =>
            setDialog({ kind: 'merge', group: dialog.group, otherGroup })
          }
        />
      )}
      {dialog?.kind === 'merge' && (
        <MergeGroupsModal
          group={dialog.group}
          otherGroup={dialog.otherGroup}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}

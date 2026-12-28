import {
  PlusOutlined,
  EyeOutlined,
  UnorderedListOutlined,
  EditOutlined,
  StopOutlined,
  PlayCircleOutlined,
} from '@ant-design/icons';
import {
  Alert,
  App,
  Button,
  Flex,
  Input,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { MenuProps } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useState } from 'react';
import { Link, generatePath } from 'react-router';
import { ROUTES } from '../../../routes';
import { withQuery } from '../../../shared/api/client';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { useCan } from '../../../shared/auth/useCan';
import {
  FilterBar,
  PageHeader,
  RowActionMenu,
} from '../../../shared/design-system';
import { palette } from '../../../shared/design-system/tokens';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import { OrgUnitSelect } from '../../../shared/org-units/OrgUnitSelect';
import type { MajorItemExtended, MajorStatus } from '../api/majors';
import { MajorFormModal } from '../components/MajorFormModal';
import {
  DEGREE_GROUP_OPTIONS,
  DEGREE_GROUP_SHORT_LABELS,
  FACULTY_UNIT_TYPES,
  MAJOR_STATUS_COLORS,
  MAJOR_STATUS_LABELS,
} from '../constants/majorLabels';
import { useMajors, useSetMajorStatus } from '../hooks/useMajors';

export function MajorsPage() {
  const { message, modal } = App.useApp();
  const canManage = useCan(PERMISSIONS.majorManage);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [q, setQ] = useState('');
  const [degreeGroup, setDegreeGroup] = useState<string | undefined>();
  const [status, setStatus] = useState<MajorStatus | undefined>('ACTIVE');
  const [facultyId, setFacultyId] = useState<string | undefined>();
  const [onlyWithPrograms, setOnlyWithPrograms] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MajorItemExtended | null>(null);

  const majors = useMajors({
    page,
    pageSize,
    q: q.trim() || undefined,
    degreeGroup,
    status,
    facultyId,
    hasPrograms: onlyWithPrograms ? true : undefined,
  });

  const statusMutation = useSetMajorStatus();

  const openCreate = () => {
    setEditing(null);
    setModalOpen(true);
  };

  const openEdit = (item: MajorItemExtended) => {
    setEditing(item);
    setModalOpen(true);
  };

  const handleStatusToggle = (row: MajorItemExtended) => {
    if (row.status === 'ACTIVE') {
      modal.confirm({
        title: `Ngừng sử dụng ngành ${row.majorCode}?`,
        content:
          'Ngành ngừng sử dụng sẽ không thể chọn khi tạo chương trình đào tạo mới; dữ liệu hiện có vẫn được giữ nguyên.',
        okText: 'Ngừng sử dụng',
        cancelText: 'Hủy',
        okButtonProps: { danger: true },
        onOk: () =>
          statusMutation
            .mutateAsync({ majorId: row.id, status: 'INACTIVE' })
            .then(() => {
              void message.success('Đã ngừng sử dụng ngành.');
            })
            .catch((err) => {
              void message.error(
                errorMessage(err, 'Không đổi được trạng thái ngành.'),
              );
              throw err;
            }),
      });
      return;
    }
    statusMutation.mutate(
      { majorId: row.id, status: 'ACTIVE' },
      {
        onSuccess: () => void message.success('Đã dùng lại ngành đào tạo.'),
        onError: (err) =>
          void message.error(
            errorMessage(err, 'Không đổi được trạng thái ngành.'),
          ),
      },
    );
  };

  const columns: ColumnsType<MajorItemExtended> = [
    {
      title: 'Mã ngành',
      dataIndex: 'majorCode',
      key: 'majorCode',
      width: 120,
      onCell: () => ({
        style: { whiteSpace: 'normal', overflowWrap: 'anywhere' },
      }),
      render: (code: string, row) => (
        <Link to={generatePath(ROUTES.majorDetail, { majorId: row.id })}>
          <Typography.Text strong>{code}</Typography.Text>
        </Link>
      ),
    },
    {
      title: 'Tên ngành đào tạo',
      key: 'majorName',
      ellipsis: { showTitle: true },
      render: (_, row) => (
        <Flex vertical>
          <Link to={generatePath(ROUTES.majorDetail, { majorId: row.id })}>
            <Typography.Text
              ellipsis={{ tooltip: true }}
              style={{ color: 'inherit' }}
            >
              {row.majorName}
            </Typography.Text>
          </Link>
        </Flex>
      ),
    },
    {
      title: 'Bậc đào tạo',
      dataIndex: 'degreeGroup',
      key: 'degreeGroup',
      width: 115,
      render: (val: string | null) =>
        val ? (
          <span style={{ color: palette.slate600 }}>
            {DEGREE_GROUP_SHORT_LABELS[val] ?? val}
          </span>
        ) : (
          <Typography.Text type="secondary">—</Typography.Text>
        ),
    },
    {
      title: 'Khoa phụ trách',
      key: 'faculty',
      width: 155,
      ellipsis: { showTitle: true },
      render: (_, row) =>
        row.faculty ? (
          <Tooltip title={row.faculty.unitName} trigger={['hover', 'focus']}>
            <Link
              to={withQuery(ROUTES.programs, { facultyId: row.faculty.id })}
              style={{
                display: 'block',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {row.faculty.unitName}
            </Link>
          </Tooltip>
        ) : (
          <Typography.Text type="secondary">
            Toàn trường / Chưa gán
          </Typography.Text>
        ),
    },
    {
      title: 'CTĐT',
      key: 'programCount',
      width: 140,
      align: 'right',
      render: (_, row) => {
        const programsUrl = withQuery(ROUTES.programs, {
          majorId: row.id,
          status: 'ALL',
        });
        if (row.programCount === 0) {
          return (
            <Link to={programsUrl} className="tabular">
              <Typography.Text type="secondary">0</Typography.Text>
            </Link>
          );
        }
        const label =
          row.activeProgramCount !== undefined
            ? `${row.programCount} (${row.activeProgramCount} đang đào tạo)`
            : `${row.programCount}`;
        return (
          <Tooltip title="Xem danh sách chương trình đào tạo thuộc ngành này">
            <Link to={programsUrl} className="tabular">
              {label}
            </Link>
          </Tooltip>
        );
      },
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 130,
      render: (val: MajorStatus) => (
        <Tag color={MAJOR_STATUS_COLORS[val]}>{MAJOR_STATUS_LABELS[val]}</Tag>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 84,
      align: 'center',
      fixed: 'right',
      render: (_: unknown, row: MajorItemExtended) => {
        const detailUrl = generatePath(ROUTES.majorDetail, { majorId: row.id });
        const programsUrl = withQuery(ROUTES.programs, {
          majorId: row.id,
          status: 'ALL',
        });
        const items: MenuProps['items'] = [
          {
            key: 'detail',
            icon: <EyeOutlined />,
            label: <Link to={detailUrl}>Chi tiết</Link>,
          },
          {
            key: 'programs',
            icon: <UnorderedListOutlined />,
            label: <Link to={programsUrl}>CTĐT</Link>,
          },
          ...(canManage
            ? [
                {
                  key: 'edit',
                  icon: <EditOutlined />,
                  label: 'Sửa',
                  onClick: () => openEdit(row),
                },
                { type: 'divider' as const },
                {
                  key: 'status',
                  icon:
                    row.status === 'ACTIVE' ? (
                      <StopOutlined />
                    ) : (
                      <PlayCircleOutlined />
                    ),
                  label: row.status === 'ACTIVE' ? 'Ngừng sử dụng' : 'Dùng lại',
                  danger: row.status === 'ACTIVE',
                  disabled: statusMutation.isPending,
                  onClick: () => handleStatusToggle(row),
                },
              ]
            : []),
        ];
        return (
          <RowActionMenu
            items={items}
            ariaLabel={`Thao tác ngành ${row.majorCode}`}
          />
        );
      },
    },
  ];

  return (
    <Flex vertical gap="middle">
      <PageHeader
        title="Danh mục ngành đào tạo"
        subtitle="Quản lý danh mục ngành đào tạo (Đại học, Thạc sĩ, Tiến sĩ) liên kết với các chương trình đào tạo."
        actions={
          canManage ? (
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              Thêm ngành
            </Button>
          ) : undefined
        }
      />
      <FilterBar>
        <Input.Search
          placeholder="Tìm mã, tên ngành..."
          allowClear
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
        <Select
          popupMatchSelectWidth={false}
          allowClear
          placeholder="Bậc đào tạo"
          options={DEGREE_GROUP_OPTIONS}
          value={degreeGroup}
          onChange={(val?: string) => {
            setDegreeGroup(val);
            setPage(1);
          }}
        />
        <OrgUnitSelect
          popupMatchSelectWidth={false}
          style={{ width: 220 }}
          types={FACULTY_UNIT_TYPES}
          placeholder="Khoa phụ trách"
          value={facultyId}
          onChange={(val) => {
            setFacultyId(val ?? undefined);
            setPage(1);
          }}
        />
        <Select
          popupMatchSelectWidth={false}
          allowClear
          placeholder="Trạng thái"
          options={[
            { value: 'ACTIVE', label: MAJOR_STATUS_LABELS.ACTIVE },
            { value: 'INACTIVE', label: MAJOR_STATUS_LABELS.INACTIVE },
          ]}
          value={status}
          onChange={(val?: MajorStatus) => {
            setStatus(val);
            setPage(1);
          }}
        />
        <Space size="small">
          <Switch
            id="only-with-programs-switch"
            checked={onlyWithPrograms}
            onChange={(checked) => {
              setOnlyWithPrograms(checked);
              setPage(1);
            }}
          />
          <Typography.Text>Chỉ ngành đã có CTĐT</Typography.Text>
        </Space>
      </FilterBar>
      {majors.isError ? (
        <Alert
          type="error"
          showIcon
          title={errorMessage(
            majors.error,
            'Không tải được danh mục ngành đào tạo.',
          )}
          action={
            <Button
              loading={majors.isFetching}
              onClick={() => void majors.refetch()}
            >
              Thử lại
            </Button>
          }
        />
      ) : (
        <Table<MajorItemExtended>
          rowKey="id"
          loading={majors.isPending}
          dataSource={majors.data?.items ?? []}
          columns={columns}
          scroll={{ x: 1020 }}
          pagination={{
            current: page,
            pageSize,
            total: majors.data?.total ?? 0,
            showSizeChanger: true,
            onChange: (nextPage, nextSize) => {
              setPage(nextPage);
              setPageSize(nextSize);
            },
          }}
        />
      )}
      <MajorFormModal
        open={modalOpen}
        editing={editing}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
      />
    </Flex>
  );
}

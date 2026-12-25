import { modalLock } from '../../../shared/design-system/modalLock';
import { useCan } from '../../../shared/auth/useCan';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { useDebouncedValue } from '../../../shared/hooks/useDebouncedValue';
import {
  CrownOutlined,
  PlusOutlined,
  UserAddOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  DatePicker,
  Empty,
  Flex,
  Form,
  Input,
  Modal,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import dayjs from 'dayjs';
import { useMemo, useState } from 'react';
import { generatePath, Link } from 'react-router';
import { palette } from '../../../shared/design-system/tokens';
import { ROUTES } from '../../../routes';
import { ApiError, getJson, withQuery } from '../../../shared/api/client';
import type { OrgUnit } from '../../../shared/org-units/orgUnits';
import {
  formatPeriod,
  ISO_DAY_FORMAT,
} from '../../../shared/validity/validity';
import { TemporaryPasswordModal } from '../../users/components/TemporaryPasswordModal';
import type {
  AddedOrgUnitMember,
  OrgUnitLeader,
  OrgUnitMember,
} from '../api/orgUnitAdmin';
import {
  useAddOrgUnitMember,
  useAppointOrgUnitLeader,
  useOrgUnitPersonnel,
  useRemoveOrgUnitLeader,
  useRemoveOrgUnitMember,
  useUpdateOrgUnitLeader,
  useUpdateOrgUnitMember,
} from '../hooks/useOrgUnitAdmin';

interface UserSearchPage {
  items: {
    id: string;
    userCode: string;
    fullName: string;
    username: string;
    orgUnit: { id: string; unitName: string } | null;
  }[];
}

interface OrgUnitPersonnelSectionProps {
  unit: OrgUnit;
}

export function OrgUnitPersonnelSection({
  unit,
}: OrgUnitPersonnelSectionProps) {
  const { message } = App.useApp();
  const canManageUsers = useCan(PERMISSIONS.userManage);
  const personnelQuery = useOrgUnitPersonnel(unit.id);
  const addMember = useAddOrgUnitMember(unit.id);
  const updateMember = useUpdateOrgUnitMember(unit.id);
  const removeMember = useRemoveOrgUnitMember(unit.id);
  const appointLeader = useAppointOrgUnitLeader(unit.id);
  const updateLeader = useUpdateOrgUnitLeader(unit.id);
  const removeLeader = useRemoveOrgUnitLeader(unit.id);

  const [memberSearch, setMemberSearch] = useState('');
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [addMode, setAddMode] = useState<'existing' | 'quick'>('existing');
  const [existingSearch, setExistingSearch] = useState('');
  const [editingMember, setEditingMember] = useState<OrgUnitMember | null>(
    null,
  );
  const [appointOpen, setAppointOpen] = useState(false);
  const [editingLeader, setEditingLeader] = useState<OrgUnitLeader | null>(
    null,
  );
  const [createdInfo, setCreatedInfo] = useState<AddedOrgUnitMember | null>(
    null,
  );

  const [addMemberForm] = Form.useForm();
  const [editMemberForm] = Form.useForm();
  const [leaderForm] = Form.useForm();

  const debouncedSearch = useDebouncedValue(existingSearch.trim(), 300);
  const existingUsersQuery = useQuery({
    queryKey: ['users', 'org-unit-picker', debouncedSearch],
    queryFn: () =>
      getJson<UserSearchPage>(
        withQuery('/users', {
          status: 'ACTIVE',
          q: debouncedSearch || undefined,
          page: 1,
          pageSize: 30,
        }),
      ),
    enabled: addMemberOpen && addMode === 'existing',
  });

  const personnel = personnelQuery.data;
  const leaders = personnel?.leaders ?? [];
  const members = useMemo(() => personnel?.members ?? [], [personnel?.members]);
  const leaderRoleCode = personnel?.leaderRoleCode ?? 'R2';
  const leaderSectionTitle =
    leaderRoleCode === 'R1'
      ? `Lãnh đạo / Chuyên viên Phòng Đào tạo và Bảo đảm chất lượng (${leaders.length})`
      : `Lãnh đạo đơn vị (${leaders.length})`;

  const eligibleLeaderCandidates = useMemo(
    () => members.filter((m) => m.status === 'ACTIVE' && !m.isLeader),
    [members],
  );

  const memberIds = useMemo(() => new Set(members.map((m) => m.id)), [members]);

  const filteredMembers = useMemo(() => {
    const keyword = memberSearch.trim().toLowerCase();
    if (!keyword) return members;
    return members.filter(
      (m) =>
        m.fullName.toLowerCase().includes(keyword) ||
        m.userCode.toLowerCase().includes(keyword) ||
        m.username.toLowerCase().includes(keyword),
    );
  }, [members, memberSearch]);

  const notifyError = (error: unknown, fallback: string) => {
    void message.error(error instanceof ApiError ? error.message : fallback);
  };

  async function handleAddMember(values: {
    userId?: string;
    fullName?: string;
    email?: string;
  }) {
    try {
      const result = await addMember.mutateAsync(
        addMode === 'existing'
          ? { userId: values.userId }
          : { fullName: values.fullName, email: values.email },
      );
      setAddMemberOpen(false);
      if (result.temporaryPassword) {
        setCreatedInfo(result);
      } else {
        void message.success(`Đã thêm ${result.member.fullName} vào đơn vị.`);
      }
    } catch (error) {
      notifyError(error, 'Không thêm được giảng viên.');
    }
  }

  async function handleUpdateMember(values: {
    fullName: string;
    email?: string;
  }) {
    if (!editingMember) return;
    try {
      await updateMember.mutateAsync({
        userId: editingMember.id,
        body: { fullName: values.fullName, email: values.email ?? null },
      });
      setEditingMember(null);
      void message.success('Đã cập nhật thông tin giảng viên.');
    } catch (error) {
      notifyError(error, 'Không cập nhật được thông tin.');
    }
  }

  async function handleRemoveMember(member: OrgUnitMember) {
    try {
      await removeMember.mutateAsync(member.id);
      void message.success(`Đã gỡ ${member.fullName} khỏi đơn vị.`);
    } catch (error) {
      notifyError(error, 'Không gỡ được giảng viên khỏi đơn vị.');
    }
  }

  async function handleSaveLeader(values: {
    userId?: string;
    validFrom?: dayjs.Dayjs;
    validTo?: dayjs.Dayjs | null;
  }) {
    const validFrom = values.validFrom?.format(ISO_DAY_FORMAT);
    const validTo = values.validTo
      ? values.validTo.format(ISO_DAY_FORMAT)
      : null;
    try {
      if (editingLeader) {
        await updateLeader.mutateAsync({
          assignmentId: editingLeader.assignmentId,
          body: { validFrom, validTo },
        });
        setEditingLeader(null);
        void message.success('Đã cập nhật thời hạn lãnh đạo.');
      } else if (values.userId) {
        await appointLeader.mutateAsync({
          userId: values.userId,
          validFrom,
          validTo,
        });
        setAppointOpen(false);
        void message.success('Đã bổ nhiệm lãnh đạo đơn vị.');
      }
    } catch (error) {
      notifyError(error, 'Không lưu được phân công lãnh đạo.');
    }
  }

  async function handleQuickPromote(member: OrgUnitMember) {
    try {
      await appointLeader.mutateAsync({ userId: member.id });
      void message.success(
        `Đã bổ nhiệm ${member.fullName} làm lãnh đạo đơn vị.`,
      );
    } catch (error) {
      notifyError(error, 'Không bổ nhiệm được lãnh đạo.');
    }
  }

  async function handleRemoveLeader(leader: OrgUnitLeader) {
    try {
      await removeLeader.mutateAsync(leader.assignmentId);
      void message.success(`Đã miễn nhiệm lãnh đạo ${leader.fullName}.`);
    } catch (error) {
      notifyError(error, 'Không miễn nhiệm được lãnh đạo.');
    }
  }

  function openAppointModal() {
    setEditingLeader(null);
    leaderForm.setFieldsValue({
      userId: undefined,
      validFrom: dayjs(),
      validTo: null,
    });
    setAppointOpen(true);
  }

  function openEditLeaderModal(leader: OrgUnitLeader) {
    setEditingLeader(leader);
    leaderForm.setFieldsValue({
      userId: leader.userId,
      validFrom: dayjs(leader.validFrom),
      validTo: leader.validTo ? dayjs(leader.validTo) : null,
    });
  }

  function openEditMemberModal(member: OrgUnitMember) {
    setEditingMember(member);
    editMemberForm.setFieldsValue({
      fullName: member.fullName,
      email: member.email ?? '',
    });
  }

  if (personnelQuery.isError)
    return (
      <Alert
        type="error"
        showIcon
        title="Không tải được danh sách nhân sự."
        action={
          <Button
            loading={personnelQuery.isFetching}
            onClick={() => void personnelQuery.refetch()}
          >
            Thử lại
          </Button>
        }
      />
    );
  return (
    <Flex vertical gap={14}>
      {/* Phần trên: Lãnh đạo đơn vị (chỉ bổ nhiệm từ danh sách giảng viên thuộc đơn vị) */}
      <Card
        size="small"
        title={
          <Space size={6}>
            <CrownOutlined style={{ color: palette.brand }} />
            <span>{leaderSectionTitle}</span>
          </Space>
        }
        extra={
          <Tooltip
            title={
              eligibleLeaderCandidates.length === 0
                ? 'Thêm giảng viên vào đơn vị bên dưới trước khi bổ nhiệm lãnh đạo'
                : undefined
            }
          >
            <Button
              size="small"
              type="primary"
              icon={<PlusOutlined />}
              disabled={eligibleLeaderCandidates.length === 0}
              onClick={openAppointModal}
            >
              Bổ nhiệm lãnh đạo
            </Button>
          </Tooltip>
        }
      >
        <Table<OrgUnitLeader>
          scroll={{ x: 'max-content' }}
          rowKey="assignmentId"
          size="small"
          loading={personnelQuery.isPending}
          dataSource={leaders}
          pagination={false}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Chưa bổ nhiệm lãnh đạo cho đơn vị này. Chọn từ danh sách giảng viên bên dưới."
              />
            ),
          }}
          columns={[
            {
              title: 'Mã',
              dataIndex: 'userCode',
              width: 86,
              render: (code: string) => (
                <Typography.Text code>{code}</Typography.Text>
              ),
            },
            {
              title: 'Họ tên',
              key: 'fullName',
              render: (_: unknown, row) =>
                canManageUsers ? (
                  <Link
                    to={generatePath(ROUTES.userDetail, { userId: row.userId })}
                  >
                    <Typography.Text strong>{row.fullName}</Typography.Text>
                  </Link>
                ) : (
                  row.fullName
                ),
            },
            {
              title: 'Thời hạn',
              key: 'period',
              width: 175,
              render: (_: unknown, row) =>
                formatPeriod(row.validFrom, row.validTo),
            },
            {
              title: 'Thao tác',
              key: 'actions',
              width: 208,
              align: 'right',
              render: (_: unknown, row) => (
                <Flex gap={8} justify="end">
                  <Button
                    aria-label={`Sửa lãnh đạo ${row.fullName}`}
                    onClick={() => openEditLeaderModal(row)}
                  >
                    Sửa
                  </Button>
                  <Popconfirm
                    title={`Miễn nhiệm lãnh đạo ${row.fullName}?`}
                    description="Giảng viên vẫn tiếp tục ở trong danh sách đơn vị."
                    okText="Miễn nhiệm"
                    cancelText="Hủy"
                    okButtonProps={{ danger: true }}
                    onConfirm={() => handleRemoveLeader(row)}
                  >
                    <Button danger aria-label={`Miễn nhiệm ${row.fullName}`}>
                      Miễn nhiệm
                    </Button>
                  </Popconfirm>
                </Flex>
              ),
            },
          ]}
        />
      </Card>

      {/* Phần dưới: Danh sách giảng viên / nhân sự thuộc đơn vị */}
      <Card
        size="small"
        title={`Giảng viên / Nhân sự thuộc đơn vị (${members.length})`}
        extra={
          <Button
            size="small"
            icon={<UserAddOutlined />}
            onClick={() => {
              setAddMode('existing');
              setExistingSearch('');
              setAddMemberOpen(true);
            }}
          >
            Thêm giảng viên
          </Button>
        }
      >
        <Flex vertical gap="small">
          {members.length > 5 && (
            <Input.Search
              size="small"
              allowClear
              placeholder="Tìm theo mã, họ tên hoặc tên đăng nhập..."
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
            />
          )}
          <Table<OrgUnitMember>
            scroll={{ x: 'max-content' }}
            rowKey="id"
            size="small"
            loading={personnelQuery.isPending}
            dataSource={filteredMembers}
            pagination={
              filteredMembers.length > 8
                ? { pageSize: 8, showSizeChanger: false }
                : false
            }
            locale={{
              emptyText: (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="Chưa có giảng viên nào thuộc đơn vị này."
                />
              ),
            }}
            columns={[
              {
                title: 'Mã',
                dataIndex: 'userCode',
                width: 86,
                render: (code: string) => (
                  <Typography.Text code>{code}</Typography.Text>
                ),
              },
              {
                title: 'Họ tên',
                key: 'fullName',
                render: (_: unknown, row) => (
                  <Space size={6} wrap>
                    {canManageUsers ? (
                      <Link
                        to={generatePath(ROUTES.userDetail, { userId: row.id })}
                      >
                        {row.fullName}
                      </Link>
                    ) : (
                      row.fullName
                    )}
                    {row.isLeader && (
                      <Tag color="blue" style={{ marginInlineEnd: 0 }}>
                        Lãnh đạo
                      </Tag>
                    )}
                    {row.status === 'DISABLED' && (
                      <Tag style={{ marginInlineEnd: 0 }}>Đã khóa</Tag>
                    )}
                  </Space>
                ),
              },
              {
                title: 'Tài khoản',
                dataIndex: 'username',
                width: 130,
                ellipsis: true,
              },
              {
                title: 'Thao tác',
                key: 'actions',
                width: 244,
                align: 'right',
                render: (_: unknown, row) => (
                  <Flex gap={8} justify="end">
                    {!row.isLeader && row.status === 'ACTIVE' && (
                      <Popconfirm
                        title={`Bổ nhiệm ${row.fullName} làm lãnh đạo đơn vị?`}
                        okText="Bổ nhiệm"
                        cancelText="Hủy"
                        onConfirm={() => handleQuickPromote(row)}
                      >
                        <Button aria-label={`Bổ nhiệm ${row.fullName}`}>
                          Bổ nhiệm
                        </Button>
                      </Popconfirm>
                    )}
                    <Button
                      aria-label={`Sửa ${row.fullName}`}
                      onClick={() => openEditMemberModal(row)}
                    >
                      Sửa
                    </Button>
                    {row.isLeader ? (
                      <Tooltip title="Cần miễn nhiệm lãnh đạo trước khi gỡ khỏi đơn vị">
                        <Button
                          danger
                          disabled
                          aria-label={`Gỡ ${row.fullName}`}
                        >
                          Gỡ
                        </Button>
                      </Tooltip>
                    ) : (
                      <Popconfirm
                        title={`Gỡ ${row.fullName} khỏi ${unit.unitName}?`}
                        description="Tài khoản không bị xóa, chỉ chuyển về trạng thái chưa gắn đơn vị."
                        okText="Gỡ khỏi đơn vị"
                        cancelText="Hủy"
                        okButtonProps={{ danger: true }}
                        onConfirm={() => handleRemoveMember(row)}
                      >
                        <Button danger aria-label={`Gỡ ${row.fullName}`}>
                          Gỡ
                        </Button>
                      </Popconfirm>
                    )}
                  </Flex>
                ),
              },
            ]}
          />
        </Flex>
      </Card>

      {/* Modal thêm giảng viên vào đơn vị */}
      <Modal
        open={addMemberOpen}
        title={`Thêm giảng viên vào ${unit.unitName}`}
        okText={addMode === 'existing' ? 'Thêm vào đơn vị' : 'Tạo & thêm'}
        cancelText="Hủy"
        confirmLoading={addMember.isPending}
        {...modalLock(addMember.isPending, () => setAddMemberOpen(false))}
        afterClose={() => {
          addMemberForm.resetFields();
          setExistingSearch('');
        }}
        onOk={() => addMemberForm.submit()}
      >
        <Flex vertical gap="middle">
          <Segmented
            block
            value={addMode}
            onChange={(value) => {
              setAddMode(value as 'existing' | 'quick');
              addMemberForm.resetFields();
            }}
            options={[
              { value: 'existing', label: 'Chọn từ tài khoản có sẵn' },
              { value: 'quick', label: 'Tạo nhanh giảng viên mới' },
            ]}
          />
          <Form
            form={addMemberForm}
            layout="vertical"
            onFinish={(values) => void handleAddMember(values)}
          >
            {addMode === 'existing' ? (
              <Form.Item
                name="userId"
                label="Giảng viên / Cán bộ"
                rules={[{ required: true, message: 'Chọn một tài khoản' }]}
              >
                <Select
                  showSearch={{
                    filterOption: false,
                    onSearch: setExistingSearch,
                  }}
                  loading={existingUsersQuery.isFetching}
                  placeholder="Tìm theo mã, tên hoặc tài khoản..."

                  options={(existingUsersQuery.data?.items ?? [])
                    .filter((u) => !memberIds.has(u.id))
                    .map((u) => ({
                      value: u.id,
                      label: `${u.userCode} — ${u.fullName} (${u.username})${u.orgUnit ? ` · ${u.orgUnit.unitName}` : ''}`,
                    }))}
                />
              </Form.Item>
            ) : (
              <>
                <Form.Item
                  name="fullName"
                  label="Họ tên giảng viên"
                  rules={[{ required: true, message: 'Nhập họ tên' }]}
                  extra="Hệ thống tự sinh mã người dùng, tên đăng nhập và cấp vai trò Giảng viên."
                >
                  <Input placeholder="Ví dụ: Nguyễn Văn Minh" />
                </Form.Item>
                <Form.Item
                  name="email"
                  label="Email (tùy chọn)"
                  rules={[{ type: 'email', message: 'Email không hợp lệ' }]}
                >
                  <Input placeholder="minh.nv@dut.udn.vn" />
                </Form.Item>
              </>
            )}
          </Form>
        </Flex>
      </Modal>

      {/* Modal sửa thông tin giảng viên */}
      <Modal
        forceRender
        open={editingMember !== null}
        title={`Sửa thông tin — ${editingMember?.fullName ?? ''}`}
        okText="Lưu"
        cancelText="Hủy"
        confirmLoading={updateMember.isPending}
        {...modalLock(updateMember.isPending, () => setEditingMember(null))}
        afterClose={() => editMemberForm.resetFields()}
        onOk={() => editMemberForm.submit()}
      >
        <Form
          form={editMemberForm}
          layout="vertical"
          onFinish={(values) => void handleUpdateMember(values)}
        >
          <Form.Item
            name="fullName"
            label="Họ tên"
            rules={[{ required: true, message: 'Nhập họ tên' }]}
          >
            <Input />
          </Form.Item>
          <Form.Item
            name="email"
            label="Email"
            rules={[{ type: 'email', message: 'Email không hợp lệ' }]}
          >
            <Input />
          </Form.Item>
        </Form>
      </Modal>

      {/* Modal bổ nhiệm / sửa thời hạn lãnh đạo */}
      <Modal
        forceRender
        open={appointOpen || editingLeader !== null}
        title={
          editingLeader
            ? `Sửa thời hạn lãnh đạo — ${editingLeader.fullName}`
            : `Bổ nhiệm lãnh đạo — ${unit.unitName}`
        }
        okText={editingLeader ? 'Lưu thay đổi' : 'Bổ nhiệm'}
        cancelText="Hủy"
        confirmLoading={appointLeader.isPending || updateLeader.isPending}
        {...modalLock(appointLeader.isPending || updateLeader.isPending, () => {
          setAppointOpen(false);
          setEditingLeader(null);
        })}
        afterClose={() => leaderForm.resetFields()}
        onOk={() => leaderForm.submit()}
      >
        <Form
          form={leaderForm}
          layout="vertical"
          onFinish={(values) => void handleSaveLeader(values)}
        >
          {!editingLeader && (
            <Form.Item
              name="userId"
              label="Chọn từ giảng viên thuộc đơn vị"
              rules={[{ required: true, message: 'Chọn một giảng viên' }]}
            >
              <Select
                showSearch={{ optionFilterProp: 'label' }}
                placeholder="Chọn giảng viên trong đơn vị này"
                options={eligibleLeaderCandidates.map((m) => ({
                  value: m.id,
                  label: `${m.userCode} — ${m.fullName} (${m.username})`,
                }))}
              />
            </Form.Item>
          )}
          <Form.Item
            name="validFrom"
            label="Có hiệu lực từ"
            rules={[{ required: true, message: 'Chọn ngày hiệu lực' }]}
          >
            <DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            name="validTo"
            dependencies={['validFrom']}
            rules={[
              ({ getFieldValue }) => ({
                async validator(_, value: dayjs.Dayjs | undefined) {
                  const start = getFieldValue('validFrom');
                  if (start && value?.isBefore(start, 'day'))
                    throw new Error(
                      'Ngày kết thúc không được trước ngày bắt đầu',
                    );
                },
              }),
            ]}
            label="Có hiệu lực đến (để trống nếu không thời hạn)"
          >
            <DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>

      <TemporaryPasswordModal
        username={createdInfo?.member.username ?? ''}
        userCode={createdInfo?.member.userCode}
        temporaryPassword={createdInfo?.temporaryPassword ?? null}
        onClose={() => setCreatedInfo(null)}
      />
    </Flex>
  );
}

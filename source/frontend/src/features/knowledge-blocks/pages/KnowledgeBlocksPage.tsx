import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import {
  Alert,
  App,
  Button,
  Card,
  Flex,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import type { TableColumnsType } from 'antd';
import { useState } from 'react';
import { PageHeader } from '../../../shared/design-system';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import type {
  DirectorRoutingCourse,
  KnowledgeBlockItem,
} from '../api/knowledgeBlocks';
import {
  useCreateKnowledgeBlock,
  useDeleteKnowledgeBlock,
  useDirectorRoutingCourses,
  useKnowledgeBlocks,
  useSetBlockDirectorApproval,
  useSetCourseDirectorOverride,
  useUpdateKnowledgeBlock,
} from '../hooks/useKnowledgeBlocks';

interface BlockFormValues {
  blockCode: string;
  blockName: string;
  requiresDirectorApproval: boolean;
}

export function KnowledgeBlocksPage() {
  const { message, modal } = App.useApp();
  const blocks = useKnowledgeBlocks();
  const createBlock = useCreateKnowledgeBlock();
  const updateBlock = useUpdateKnowledgeBlock();
  const deleteBlock = useDeleteKnowledgeBlock();
  const setBlockRouting = useSetBlockDirectorApproval();
  const setCourseOverride = useSetCourseDirectorOverride();

  const [editing, setEditing] = useState<KnowledgeBlockItem | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form] = Form.useForm<BlockFormValues>();

  const [selectedBlockId, setSelectedBlockId] = useState<string | undefined>();
  const [courseSearch, setCourseSearch] = useState('');
  const routingCourses = useDirectorRoutingCourses({
    blockId: selectedBlockId,
    q: courseSearch.trim() || undefined,
  });

  const openCreate = () => {
    setEditing(null);
    form.setFieldsValue({
      blockCode: '',
      blockName: '',
      requiresDirectorApproval: true,
    });
    setModalOpen(true);
  };

  const openEdit = (row: KnowledgeBlockItem) => {
    setEditing(row);
    form.setFieldsValue({
      blockCode: row.blockCode,
      blockName: row.blockName,
      requiresDirectorApproval: row.requiresDirectorApproval,
    });
    setModalOpen(true);
  };

  const handleSaveBlock = async (values: BlockFormValues) => {
    try {
      if (editing) {
        await updateBlock.mutateAsync({
          id: editing.id,
          body: {
            blockName: values.blockName,
            requiresDirectorApproval: values.requiresDirectorApproval,
          },
        });
        void message.success('Đã cập nhật khối kiến thức.');
      } else {
        await createBlock.mutateAsync({
          blockCode: values.blockCode,
          blockName: values.blockName,
          requiresDirectorApproval: values.requiresDirectorApproval,
          sortOrder: (blocks.data?.length ?? 0) + 1,
        });
        void message.success('Đã thêm khối kiến thức mới.');
      }
      setModalOpen(false);
    } catch (error) {
      void message.error(errorMessage(error, 'Không lưu được khối kiến thức.'));
    }
  };

  function confirmBlockRouting(
    block: KnowledgeBlockItem,
    requiresDirectorApproval: boolean,
  ) {
    const rule = requiresDirectorApproval ? 'qua Cấp 2' : 'bỏ qua Cấp 2';
    modal.confirm({
      title: `Áp dụng quy định ${rule} cho toàn khối ${block.blockName}?`,
      content: `Thao tác này đổi mặc định của khối thành “${rule}” và xóa tất cả ngoại lệ theo từng học phần trong khối. Mọi học phần sẽ dùng mặc định mới.`,
      okText: 'Áp dụng cho toàn khối',
      cancelText: 'Hủy',
      onOk: async () => {
        try {
          await setBlockRouting.mutateAsync({
            id: block.id,
            requiresDirectorApproval,
            resetCourseOverrides: true,
          });
          void message.success(
            `Đã cập nhật mặc định và xóa các ngoại lệ của khối ${block.blockName}.`,
          );
        } catch (error) {
          void message.error(
            errorMessage(
              error,
              'Không cập nhật được quy định duyệt cho toàn khối.',
            ),
          );
        }
      },
    });
  }

  const blockColumns: TableColumnsType<KnowledgeBlockItem> = [
    {
      title: 'Mã khối',
      dataIndex: 'blockCode',
      width: 140,
      render: (code: string) => <Tag>{code}</Tag>,
    },
    {
      title: 'Tên khối kiến thức',
      dataIndex: 'blockName',
    },
    {
      title: 'Số học phần',
      dataIndex: 'courseCount',
      width: 120,
      align: 'right',
    },
    {
      title: 'Mặc định qua GĐ CTĐT (Cấp 2)',
      width: 240,
      render: (_v, row) => (
        <Space>
          <Switch
            checked={row.requiresDirectorApproval}
            loading={setBlockRouting.isPending}
            onChange={(checked) =>
              setBlockRouting.mutate(
                { id: row.id, requiresDirectorApproval: checked },
                {
                  onSuccess: () =>
                    void message.success(
                      checked
                        ? `Khối ${row.blockName}: bắt buộc qua Giám đốc CTĐT.`
                        : `Khối ${row.blockName}: bỏ qua bước Giám đốc CTĐT.`,
                    ),
                  onError: (err) =>
                    void message.error(
                      errorMessage(err, 'Không cập nhật được cấu hình.'),
                    ),
                },
              )
            }
          />
          <Tag color={row.requiresDirectorApproval ? 'blue' : 'default'}>
            {row.requiresDirectorApproval
              ? 'Bắt buộc qua Cấp 2'
              : 'Bỏ qua Cấp 2'}
          </Tag>
        </Space>
      ),
    },
    {
      title: 'Thao tác',
      width: 130,
      render: (_v, row) => (
        <Space size="small">
          <Button
            size="small"
            icon={<EditOutlined />}
            aria-label={`Sửa ${row.blockName}`}
            onClick={() => openEdit(row)}
          />
          <Popconfirm
            title={`Xóa khối kiến thức "${row.blockName}"?`}
            description="Các học phần thuộc khối này sẽ chuyển sang chưa gắn khối kiến thức."
            okText="Xóa"
            cancelText="Hủy"
            onConfirm={() =>
              deleteBlock.mutate(row.id, {
                onSuccess: () => void message.success('Đã xóa khối kiến thức.'),
                onError: (err) =>
                  void message.error(errorMessage(err, 'Không xóa được khối.')),
              })
            }
          >
            <Button
              size="small"
              danger
              icon={<DeleteOutlined />}
              aria-label={`Xóa ${row.blockName}`}
            />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const routingColumns: TableColumnsType<DirectorRoutingCourse> = [
    {
      title: 'Mã HP',
      dataIndex: 'courseCode',
      width: 110,
    },
    {
      title: 'Tên học phần',
      dataIndex: 'courseName',
    },
    {
      title: 'Số TC',
      dataIndex: 'credits',
      width: 72,
      align: 'right',
    },
    {
      title: 'Khối kiến thức',
      width: 200,
      render: (_v, row) =>
        row.knowledgeBlockName ? (
          <Tag>{row.knowledgeBlockName}</Tag>
        ) : (
          <Typography.Text type="secondary">Chưa gán</Typography.Text>
        ),
    },
    {
      title: 'Hiệu lực hiện tại',
      width: 165,
      render: (_v, row) => (
        <Tag color={row.effectiveRequiresDirector ? 'blue' : 'gold'}>
          {row.effectiveRequiresDirector
            ? 'Qua GĐ CTĐT (Cấp 2)'
            : 'Bỏ qua Cấp 2'}
        </Tag>
      ),
    },
    {
      title: 'Quy định riêng cho học phần',
      width: 230,
      render: (_v, row) => (
        <Select<string>
          size="small"
          style={{ width: '100%' }}
          value={
            row.courseOverride === null
              ? 'DEFAULT'
              : row.courseOverride
                ? 'REQUIRE'
                : 'SKIP'
          }
          onChange={(val) => {
            const next =
              val === 'DEFAULT' ? null : val === 'REQUIRE' ? true : false;
            setCourseOverride.mutate(
              { courseId: row.id, override: next },
              {
                onSuccess: () =>
                  void message.success(
                    `Đã cập nhật ngoại lệ cho ${row.courseCode}.`,
                  ),
                onError: (err) =>
                  void message.error(
                    errorMessage(err, 'Không cập nhật được ngoại lệ.'),
                  ),
              },
            );
          }}
          options={[
            {
              value: 'DEFAULT',
              label: `Theo khối (${row.blockDefaultRequiresDirector ? 'Qua Cấp 2' : 'Bỏ qua'})`,
            },
            { value: 'REQUIRE', label: 'Bắt buộc qua GĐ CTĐT' },
            { value: 'SKIP', label: 'Bỏ qua GĐ CTĐT' },
          ]}
        />
      ),
    },
  ];

  const selectedBlock = (blocks.data ?? []).find(
    (b) => b.id === selectedBlockId,
  );

  return (
    <Flex vertical gap="middle">
      <PageHeader
        title="Khối kiến thức & Cấu hình duyệt Cấp 2"
        subtitle="Quản lý danh mục khối kiến thức động và quy định học phần nào cần đi qua Giám đốc CTĐT khi thay đổi ĐCCT/Học phần."
        actions={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            Thêm khối kiến thức
          </Button>
        }
      />
      <Alert
        type="info"
        showIcon
        title="Nguyên tắc áp dụng cấu hình Cấp 2 (Giám đốc CTĐT)"
        description="Học phần áp dụng quy định Cấp 2 của khối kiến thức, trừ khi có ngoại lệ riêng. Khối Giáo dục đại cương mặc định bỏ qua Cấp 2. Phòng Đào tạo và Bảo đảm chất lượng có thể thay đổi mặc định của khối hoặc đặt ngoại lệ cho từng học phần."
      />
      {blocks.isError && (
        <Alert
          type="error"
          showIcon
          title="Không tải được danh mục khối kiến thức."
          action={
            <Button
              loading={blocks.isFetching}
              onClick={() => void blocks.refetch()}
            >
              Thử lại
            </Button>
          }
        />
      )}
      <Card>
        <Tabs
          items={[
            {
              key: 'blocks',
              label: 'Danh mục Khối kiến thức',
              children: blocks.isError ? null : (
                <Table<KnowledgeBlockItem>
                  scroll={{ x: 'max-content' }}
                  rowKey="id"
                  size="small"
                  loading={blocks.isPending}
                  columns={blockColumns}
                  dataSource={blocks.data ?? []}
                  pagination={false}
                />
              ),
            },
            {
              key: 'routing',
              label: 'Cấu hình ngoại lệ theo Học phần',
              children: (
                <Flex vertical gap="middle">
                  <Flex wrap gap="small" align="center" justify="space-between">
                    <Space wrap>
                      <Select
                        allowClear
                        style={{ width: 280 }}
                        placeholder="Lọc theo khối kiến thức"
                        value={selectedBlockId}
                        onChange={(v) => setSelectedBlockId(v)}
                        options={[
                          ...(blocks.data ?? []).map((b) => ({
                            value: b.id,
                            label: `${b.blockName} (${b.courseCount} HP)`,
                          })),
                          {
                            value: '__UNASSIGNED__',
                            label: 'Chưa gán khối kiến thức',
                          },
                        ]}
                      />
                      <Input.Search
                        allowClear
                        style={{ width: 260 }}
                        placeholder="Tìm mã hoặc tên học phần..."
                        value={courseSearch}
                        onChange={(e) => setCourseSearch(e.target.value)}
                      />
                    </Space>
                    {selectedBlock && (
                      <Space>
                        <Typography.Text type="secondary">
                          Áp dụng cho cả khối {selectedBlock.blockName}:
                        </Typography.Text>
                        <Button
                          size="small"
                          disabled={blocks.isError || setBlockRouting.isPending}
                          onClick={() =>
                            confirmBlockRouting(selectedBlock, true)
                          }
                        >
                          Bật tất cả (qua Cấp 2)
                        </Button>
                        <Button
                          size="small"
                          disabled={blocks.isError || setBlockRouting.isPending}
                          onClick={() =>
                            confirmBlockRouting(selectedBlock, false)
                          }
                        >
                          Tắt tất cả (bỏ qua Cấp 2)
                        </Button>
                      </Space>
                    )}
                  </Flex>
                  {routingCourses.isError ? (
                    <Alert
                      type="error"
                      showIcon
                      title="Không tải được danh sách học phần."
                      action={
                        <Button
                          loading={routingCourses.isFetching}
                          onClick={() => void routingCourses.refetch()}
                        >
                          Thử lại
                        </Button>
                      }
                    />
                  ) : (
                    <Table<DirectorRoutingCourse>
                      scroll={{ x: 'max-content' }}
                      rowKey="id"
                      size="small"
                      loading={routingCourses.isPending}
                      columns={routingColumns}
                      dataSource={routingCourses.data ?? []}
                      pagination={{ pageSize: 20, showSizeChanger: true }}
                    />
                  )}
                </Flex>
              ),
            },
          ]}
        />
      </Card>

      <Modal
        open={modalOpen}
        title={editing ? 'Cập nhật khối kiến thức' : 'Thêm khối kiến thức'}
        okText="Lưu"
        cancelText="Hủy"
        confirmLoading={createBlock.isPending || updateBlock.isPending}
        onOk={() => form.submit()}
        onCancel={() => setModalOpen(false)}
        destroyOnHidden
      >
        <Form<BlockFormValues>
          form={form}
          layout="vertical"
          onFinish={(values) => void handleSaveBlock(values)}
        >
          <Form.Item
            name="blockCode"
            label="Mã khối kiến thức"
            rules={[{ required: true, message: 'Nhập mã khối kiến thức.' }]}
          >
            <Input
              disabled={Boolean(editing)}
              placeholder="Ví dụ: GDDC, CSN, CN"
            />
          </Form.Item>
          <Form.Item
            name="blockName"
            label="Tên khối kiến thức"
            rules={[{ required: true, message: 'Nhập tên khối kiến thức.' }]}
          >
            <Input placeholder="Ví dụ: Giáo dục đại cương" />
          </Form.Item>
          <Form.Item
            name="requiresDirectorApproval"
            label="Mặc định yêu cầu Giám đốc CTĐT duyệt (Cấp 2)"
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </Flex>
  );
}

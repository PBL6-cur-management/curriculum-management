import {
  DeleteOutlined,
  PlusOutlined,
  StarFilled,
  StarOutlined,
} from '@ant-design/icons';
import {
  Alert,
  App,
  Button,
  Card,
  Checkbox,
  Flex,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { TableColumnsType } from 'antd';
import { useState } from 'react';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import type { CourseDetail, CourseLecturer } from '../api/courses';
import { PRIMARY_LECTURER_TAG_TEXT_COLOR } from '../constants/courseLabels';
import {
  useAddCourseLecturer,
  useCourseLecturerCandidates,
  useRemoveCourseLecturer,
  useUpdateCourseLecturer,
} from '../hooks/useCourses';

export function CourseLecturersSection({ course }: { course: CourseDetail }) {
  const { message } = App.useApp();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [pickedUserId, setPickedUserId] = useState<string | undefined>();
  const [knownLabels, setKnownLabels] = useState<Record<string, string>>({});
  const [asPrimary, setAsPrimary] = useState(false);

  const addMutation = useAddCourseLecturer(course.id);
  const updateMutation = useUpdateCourseLecturer(course.id);
  const removeMutation = useRemoveCourseLecturer(course.id);
  const saving =
    addMutation.isPending ||
    updateMutation.isPending ||
    removeMutation.isPending;

  const candidates = useCourseLecturerCandidates(
    course.id,
    search,
    open && course.canManageLecturers,
  );

  const lecturers = course.lecturers ?? [];
  const existingIds = new Set(lecturers.map((l) => l.lecturerId));
  const candidateOptions = (candidates.data ?? [])
    .filter((u) => !existingIds.has(u.id))
    .map((u) => ({
      value: u.id,
      label: `${u.fullName} (${u.userCode}${u.orgUnit ? ` · ${u.orgUnit.unitName}` : ''})`,
    }));
  const options =
    pickedUserId &&
    !candidateOptions.some((option) => option.value === pickedUserId) &&
    knownLabels[pickedUserId]
      ? [
          { value: pickedUserId, label: knownLabels[pickedUserId] },
          ...candidateOptions,
        ]
      : candidateOptions;

  const closeModal = () => {
    setOpen(false);
    setPickedUserId(undefined);
    setSearch('');
    setAsPrimary(false);
  };

  const handleAdd = async () => {
    if (!pickedUserId) {
      void message.warning('Chọn giảng viên cần phân công.');
      return;
    }
    try {
      await addMutation.mutateAsync({
        lecturerId: pickedUserId,
        isPrimary: asPrimary,
      });
      void message.success('Đã thêm giảng viên giảng dạy học phần.');
      closeModal();
    } catch (error) {
      void message.error(errorMessage(error, 'Không thêm được giảng viên.'));
    }
  };

  const columns: TableColumnsType<CourseLecturer> = [
    {
      title: 'Vai trò giảng dạy',
      width: 170,
      render: (_v, row) =>
        row.isPrimary ? (
          <Tag
            color="gold"
            icon={<StarFilled />}
            style={{ color: PRIMARY_LECTURER_TAG_TEXT_COLOR }}
          >
            Giảng viên chính
          </Tag>
        ) : (
          <Tag>Đồng giảng dạy</Tag>
        ),
    },
    {
      title: 'Mã CB',
      dataIndex: 'userCode',
      width: 100,
    },
    {
      title: 'Họ tên giảng viên',
      dataIndex: 'fullName',
    },
    {
      title: 'Đơn vị',
      render: (_v, row) => row.orgUnit?.unitName ?? '—',
    },
    ...(course.canManageLecturers
      ? [
          {
            title: 'Thao tác',
            width: 240,
            render: (_v: unknown, row: CourseLecturer) => (
              <Space size="small">
                {!row.isPrimary && (
                  <Button
                    size="small"
                    icon={<StarOutlined />}
                    disabled={saving}
                    loading={
                      updateMutation.isPending &&
                      updateMutation.variables.lecturerId === row.lecturerId
                    }
                    onClick={() =>
                      updateMutation.mutate(
                        { lecturerId: row.lecturerId, isPrimary: true },
                        {
                          onSuccess: () =>
                            void message.success(
                              `Đã đặt ${row.fullName} làm giảng viên phụ trách chính.`,
                            ),
                          onError: (err) =>
                            void message.error(
                              errorMessage(err, 'Không cập nhật được.'),
                            ),
                        },
                      )
                    }
                  >
                    Đặt làm GV chính
                  </Button>
                )}
                <Popconfirm
                  disabled={saving}
                  title={`Gỡ ${row.fullName} khỏi học phần này?`}
                  okText="Gỡ"
                  cancelText="Hủy"
                  onConfirm={() =>
                    removeMutation
                      .mutateAsync(row.lecturerId)
                      .then(() => {
                        void message.success('Đã gỡ giảng viên khỏi học phần.');
                      })
                      .catch((err: unknown) => {
                        void message.error(errorMessage(err, 'Không gỡ được.'));
                        throw err;
                      })
                  }
                >
                  <Button
                    size="small"
                    danger
                    disabled={saving}
                    loading={
                      removeMutation.isPending &&
                      removeMutation.variables === row.lecturerId
                    }
                    icon={<DeleteOutlined />}
                    aria-label={`Gỡ giảng viên ${row.fullName}`}
                  >
                    Gỡ
                  </Button>
                </Popconfirm>
              </Space>
            ),
          },
        ]
      : []),
  ];

  return (
    <Card
      title="Giảng viên phụ trách & tham gia giảng dạy"
      extra={
        course.canManageLecturers && (
          <Button
            type="primary"
            size="small"
            icon={<PlusOutlined />}
            disabled={saving}
            onClick={() => setOpen(true)}
          >
            Thêm giảng viên
          </Button>
        )
      }
    >
      <Table<CourseLecturer>
        rowKey="id"
        size="small"
        pagination={false}
        scroll={{ x: 800 }}
        columns={columns}
        dataSource={lecturers}
        locale={{
          emptyText: 'Chưa phân công giảng viên giảng dạy cho học phần này.',
        }}
      />
      <Modal
        open={open && course.canManageLecturers}
        centered
        title="Phân công giảng viên giảng dạy học phần"
        okText="Lưu"
        cancelText="Hủy"
        confirmLoading={addMutation.isPending}
        closable={!addMutation.isPending}
        mask={{ closable: !addMutation.isPending }}
        keyboard={!addMutation.isPending}
        cancelButtonProps={{ disabled: addMutation.isPending }}
        okButtonProps={{ disabled: candidates.isError }}
        onOk={() => void handleAdd()}
        onCancel={() => {
          if (!addMutation.isPending) closeModal();
        }}
        destroyOnHidden
      >
        <Flex vertical gap="middle">
          <Typography.Text type="secondary">
            Phân công có hiệu lực ngay khi lưu. Nếu không chọn vai trò chính,
            giảng viên sẽ được phân công đồng giảng dạy.
          </Typography.Text>
          {candidates.isError && (
            <Alert
              type="error"
              showIcon
              title="Không tải được danh sách giảng viên."
              action={
                <Button
                  size="small"
                  loading={candidates.isFetching}
                  onClick={() => void candidates.refetch()}
                >
                  Thử lại
                </Button>
              }
            />
          )}
          <Select
            aria-label="Giảng viên cần phân công"
            showSearch={{
              onSearch: (text) => {
                setSearch(text);
                if (text) setPickedUserId(undefined);
              },
              filterOption: false,
            }}
            allowClear
            disabled={addMutation.isPending}
            notFoundContent={
              candidates.isFetching || candidates.isError
                ? null
                : 'Không có giảng viên phù hợp chưa được phân công.'
            }
            placeholder="Tìm theo tên hoặc mã cán bộ..."
            value={pickedUserId}
            onChange={(val, option) => {
              setPickedUserId(val);
              if (
                val &&
                option &&
                !Array.isArray(option) &&
                typeof option.label === 'string'
              ) {
                setKnownLabels((prev) => ({ ...prev, [val]: option.label }));
              }
            }}
            loading={candidates.isFetching}
            options={options}
          />
          <Checkbox
            disabled={addMutation.isPending}
            checked={asPrimary}
            aria-describedby={asPrimary ? 'primary-lecturer-help' : undefined}
            onChange={(e) => setAsPrimary(e.target.checked)}
          >
            Đặt làm Giảng viên phụ trách chính (chịu trách nhiệm soạn ĐCCT)
          </Checkbox>
          {asPrimary && (
            <Typography.Text id="primary-lecturer-help" type="secondary">
              Giảng viên được chọn sẽ thay thế giảng viên phụ trách chính hiện
              tại (nếu có).
            </Typography.Text>
          )}
        </Flex>
      </Modal>
    </Card>
  );
}

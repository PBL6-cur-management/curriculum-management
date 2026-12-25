import {
  Alert,
  App,
  Button,
  Checkbox,
  Form,
  Table,
  Tag,
  Input,
  Modal,
  Select,
  Typography,
} from 'antd';
import { useState } from 'react';
import { errorMessage } from '../forms/applyFieldErrors';
import {
  datedSemesterOptions,
  semesterLabel,
  todayInVietnam,
  type RescheduleInput,
  type Semester,
} from './semesters';
import { ImpactTable } from './ImpactTable';
import { useSemesters } from './useReleaseOptions';

interface RescheduleEffectiveSemesterModalProps {
  current: Semester | null;
  hasGradingChanges?: boolean;
  scope: string;
  linkedCohorts?: { id: string; cohortCode: string }[];
  versions?: {
    id: string;
    programCode: string;
    versionNumber: string | null;
  }[];
  pending: boolean;
  onSave: (body: RescheduleInput) => Promise<{ status: string }>;
  onClose: () => void;
}

export function RescheduleEffectiveSemesterModal({
  current,
  hasGradingChanges,
  scope,
  linkedCohorts,
  versions,
  pending,
  onSave,
  onClose,
}: RescheduleEffectiveSemesterModalProps) {
  const { message } = App.useApp();
  const [form] = Form.useForm<RescheduleInput>();
  const moveCohorts = Form.useWatch('moveCohorts', form) ?? true;
  const semesters = useSemesters();
  const [today, setToday] = useState(todayInVietnam);
  const [selectedId, setSelectedId] = useState<string>();
  const [confirmed, setConfirmed] = useState(false);
  const selected = semesters.data?.find((row) => row.id === selectedId);
  const started = Boolean(selected?.startDate && selected.startDate <= today);
  const blocked =
    pending ||
    semesters.isError ||
    !selected?.startDate ||
    selected.id === current?.id ||
    (started && (hasGradingChanges || !confirmed));

  async function submit(values: RescheduleInput) {
    if (blocked) return;
    const now = todayInVietnam();
    if (
      now !== today &&
      selected?.startDate &&
      selected.startDate <= now &&
      !started
    ) {
      setToday(now);
      void message.warning(
        'Ngày hiện tại đã chuyển sang học kỳ bắt đầu, vui lòng xác nhận lại.',
      );
      return;
    }
    try {
      const result = await onSave({
        ...values,
        reason: values.reason.trim(),
        allowPastSemester: started && !!confirmed,
      });
      void message.success(
        result.status === 'ACTIVE' || result.status === 'EFFECTIVE'
          ? 'Đã đổi học kỳ và áp dụng ngay.'
          : `Đã đổi học kỳ hiệu lực sang ${selected?.semesterCode}.`,
      );
      onClose();
    } catch (error) {
      void message.error(
        errorMessage(
          error,
          'Không đổi được học kỳ hiệu lực. Vui lòng thử lại.',
        ),
      );
    }
  }
  return (
    <Modal
      open
      centered
      destroyOnHidden
      width={640}
      title="Đổi học kỳ hiệu lực"
      okText={started && !hasGradingChanges ? 'Áp dụng ngay' : 'Lưu thay đổi'}
      okButtonProps={{
        disabled: blocked,
        danger: started && !hasGradingChanges,
      }}
      confirmLoading={pending}
      cancelText="Hủy"
      closable={!pending}
      keyboard={!pending}
      mask={{ closable: !pending }}
      cancelButtonProps={{ disabled: pending }}
      styles={{
        body: {
          maxHeight: 'calc(100vh - 200px)',
          overflowY: 'auto',
          paddingInlineEnd: 4,
        },
      }}
      onCancel={() => !pending && onClose()}
      onOk={() => form.submit()}
    >
      <Typography.Paragraph strong>{scope}</Typography.Paragraph>
      {semesters.isError && (
        <Alert
          showIcon
          type="error"
          title="Không tải được danh sách học kỳ."
          action={
            <Button onClick={() => void semesters.refetch()}>Thử lại</Button>
          }
        />
      )}
      <Form
        form={form}
        layout="vertical"
        initialValues={{ moveCohorts: true }}
        onFinish={submit}
        disabled={pending}
      >
        <Form.Item
          name="effectiveSemesterId"
          label="Học kỳ hiệu lực mới"
          required
        >
          <Select
            loading={semesters.isPending}
            showSearch={{ optionFilterProp: 'label' }}
            placeholder="Chọn học kỳ có ngày bắt đầu"
            notFoundContent="Không có học kỳ phù hợp"
            options={datedSemesterOptions(
              semesters.data ?? [],
              today,
              current?.id,
            )}
            onChange={(id) => {
              setSelectedId(id);
              setConfirmed(false);
              setToday(todayInVietnam());
              form.setFieldValue('allowPastSemester', false);
            }}
          />
        </Form.Item>
        {started &&
          (hasGradingChanges ? (
            <Alert
              type="error"
              showIcon
              title="Nội dung có thay đổi công thức đánh giá/trọng số điểm nên không thể áp dụng cho học kỳ đã bắt đầu. Vui lòng chọn học kỳ sắp tới."
            />
          ) : (
            <>
              <Form.Item
                name="allowPastSemester"
                valuePropName="checked"
                preserve={false}
              >
                <Checkbox
                  onChange={(event) => setConfirmed(event.target.checked)}
                >
                  Áp dụng khẩn cấp ngay lập tức cho học kỳ đã bắt đầu (phiên bản
                  sẽ chuyển sang Đang hiệu lực ngay sau khi lưu)
                </Checkbox>
              </Form.Item>
            </>
          ))}
        <Form.Item
          name="reason"
          label="Lý do đổi học kỳ"
          rules={[
            {
              required: true,
              whitespace: true,
              message: 'Nhập lý do đổi học kỳ.',
            },
          ]}
        >
          <Input.TextArea rows={3} maxLength={2000} showCount />
        </Form.Item>
        <Form.Item name="moveCohorts" valuePropName="checked">
          <Checkbox>
            Chuyển luôn lịch áp dụng các khóa đang gắn từ học kỳ cũ sang học kỳ
            mới
          </Checkbox>
        </Form.Item>
      </Form>
      <Table
        size="small"
        rowKey="label"
        pagination={false}
        scroll={{ x: 510 }}
        columns={[
          { title: 'Nội dung', dataIndex: 'label', width: '30%' },
          { title: 'Trước', dataIndex: 'before', width: '30%' },
          { title: 'Sau', dataIndex: 'after' },
        ]}
        dataSource={[
          {
            label: 'Học kỳ hiệu lực',
            before: current ? semesterLabel(current) : 'Chưa chọn',
            after: selected ? (
              <strong>{semesterLabel(selected)}</strong>
            ) : (
              'Chọn học kỳ mới'
            ),
          },
          {
            label: 'Trạng thái sau khi lưu',
            before: <Tag color="gold">Chờ hiệu lực</Tag>,
            after:
              started && hasGradingChanges ? (
                <Tag color="red">Không thể áp dụng</Tag>
              ) : started ? (
                <Tag color="red" style={{ whiteSpace: 'normal' }}>
                  <strong>Đang hiệu lực NGAY LẬP TỨC</strong>
                </Tag>
              ) : (
                <Tag color="gold">Chờ hiệu lực</Tag>
              ),
          },
          {
            label: 'Lịch gán khóa đi kèm',
            before: `Lịch từ HK ${current?.semesterCode ?? 'cũ'}`,
            after: moveCohorts ? (
              <strong>Chuyển sang HK {selected?.semesterCode ?? 'mới'}</strong>
            ) : (
              'Giữ nguyên học kỳ đã gán'
            ),
          },
        ]}
      />
      {versions && versions.length > 0 && (
        <ImpactTable
          label="Tìm CTĐT đổi học kỳ"
          rowKey="id"
          rows={versions}
          searchText={(row) => row.programCode}
          columns={[
            { title: 'CTĐT chờ hiệu lực', dataIndex: 'programCode' },
            { title: 'Phiên bản', dataIndex: 'versionNumber' },
            {
              title: 'Học kỳ mới',
              render: () => selected?.semesterCode ?? 'Chưa chọn',
            },
          ]}
        />
      )}
      {linkedCohorts && linkedCohorts.length > 0 && (
        <ImpactTable
          label="Tìm khóa có lịch đi kèm"
          rowKey="id"
          rows={linkedCohorts}
          searchText={(row) => row.cohortCode}
          columns={[
            { title: 'Khóa', dataIndex: 'cohortCode' },
            { title: 'Học kỳ hiện tại', render: () => current?.semesterCode },
            {
              title: 'Sau khi lưu',
              render: () =>
                moveCohorts
                  ? (selected?.semesterCode ?? 'Chưa chọn')
                  : 'Giữ nguyên',
            },
          ]}
        />
      )}
      <Alert
        style={{ marginTop: 12 }}
        showIcon
        type={started ? 'warning' : 'info'}
        title={<strong>Cảnh báo rủi ro</strong>}
        description={
          <>
            {started && !hasGradingChanges && (
              <Typography.Text strong type="danger">
                Lưu thay đổi sẽ áp dụng ngay từ HK {selected?.semesterCode}. Kết
                quả tra cứu có thể thay đổi.{' '}
              </Typography.Text>
            )}
            <strong>Bắt buộc ghi lý do</strong> để lưu vào lịch sử thay đổi. Khi
            đã có hiệu lực, <strong>không thể hoàn tác</strong> bằng cách đổi
            kỳ. Nếu có sai sót, hãy ban hành bản <strong>Đính chính</strong>.
            {!moveCohorts &&
              ' Lịch gán khóa không được bắt đầu trước kỳ hiệu lực mới.'}
          </>
        }
      />
    </Modal>
  );
}

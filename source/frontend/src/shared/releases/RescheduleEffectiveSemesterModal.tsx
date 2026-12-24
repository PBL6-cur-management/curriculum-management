import {
  Alert,
  App,
  Button,
  Checkbox,
  Form,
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
import { useSemesters } from './useReleaseOptions';

interface RescheduleEffectiveSemesterModalProps {
  current: Semester | null;
  hasGradingChanges?: boolean;
  scope: string;
  pending: boolean;
  onSave: (body: RescheduleInput) => Promise<{ status: string }>;
  onClose: () => void;
}

export function RescheduleEffectiveSemesterModal({
  current,
  hasGradingChanges,
  scope,
  pending,
  onSave,
  onClose,
}: RescheduleEffectiveSemesterModalProps) {
  const { message } = App.useApp();
  const [form] = Form.useForm<RescheduleInput>();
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
      title="Đổi học kỳ hiệu lực"
      okText={started && !hasGradingChanges ? 'Áp dụng ngay' : 'Lưu thay đổi'}
      okButtonProps={{ disabled: blocked }}
      confirmLoading={pending}
      cancelText="Hủy"
      closable={!pending}
      cancelButtonProps={{ disabled: pending }}
      onCancel={() => !pending && onClose()}
      onOk={() => form.submit()}
    >
      <Typography.Paragraph>
        {scope}
        {current && ` · Lịch hiện tại: ${semesterLabel(current)}`}
      </Typography.Paragraph>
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
              title="Nội dung có thay đổi công thức đánh giá/trọng số điểm nên không thể áp dụng cho học kỳ đã bắt đầu (theo quy định BR-16). Vui lòng chọn học kỳ sắp tới."
            />
          ) : (
            <>
              <Alert
                type="warning"
                showIcon
                title="Học kỳ này đã bắt đầu. Sau khi lưu, lịch mới có hiệu lực ngay."
              />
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
    </Modal>
  );
}

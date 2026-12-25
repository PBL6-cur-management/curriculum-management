import {
  App,
  Button,
  Checkbox,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
} from 'antd';
import {
  datedSemesterOptions,
  todayInVietnam,
} from '../../../shared/releases/semesters';
import { useSemesters } from '../../../shared/releases/useReleaseOptions';
import { useState } from 'react';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import { ReleaseImpact, correctionNumber } from './ReleaseImpact';
import type { IssueCorrectionInput, VersionRef } from '../api/releases';
import {
  CORRECTION_CONFIRM_TITLE,
  CORRECTION_REASON_REQUIRED,
  REASON_MAX,
} from '../constants/releaseLabels';

interface CorrectionIssueFormProps {
  programCode: string;
  baseNumber: string | null;
  original?: VersionRef;
  history?: VersionRef[];
  issuing: boolean;
  discarding: boolean;
  onIssue: (body: IssueCorrectionInput) => Promise<unknown>;
  onDiscard: () => Promise<unknown>;
}

interface Values {
  effectiveSemesterId?: string;
  reason: string;
  moveCohorts: boolean;
}

// MH-49: the reason is mandatory and the cohort move is on by default but never hidden (US-076 AC2, AC4).
export function CorrectionIssueForm({
  programCode,
  baseNumber,
  original,
  history,
  issuing,
  discarding,
  onIssue,
  onDiscard,
}: CorrectionIssueFormProps) {
  const canChangeSemester = original?.status === 'PENDING';
  const semesters = useSemesters(canChangeSemester);
  const today = todayInVietnam();
  const options = datedSemesterOptions(
    (semesters.data ?? []).filter(
      (term) => term.startDate && term.startDate > today,
    ),
    today,
  );
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const [confirming, setConfirming] = useState<Values | null>(null);

  async function issue(values: Values) {
    try {
      await onIssue({
        effectiveSemesterId: canChangeSemester
          ? values.effectiveSemesterId
          : undefined,
        reason: values.reason,
        moveCohorts: values.moveCohorts,
      });
    } catch (error) {
      void message.error(
        errorMessage(error, 'Không ban hành được đính chính.'),
      );
    } finally {
      setConfirming(null);
    }
  }

  return (
    <>
      <Form<Values>
        form={form}
        layout="vertical"
        style={{ maxWidth: 560 }}
        initialValues={{ moveCohorts: true }}
        onFinish={setConfirming}
      >
        <Form.Item
          name="reason"
          label="Lý do đính chính"
          rules={[
            {
              required: true,
              whitespace: true,
              message: CORRECTION_REASON_REQUIRED,
            },
            {
              max: REASON_MAX,
              message: `Lý do đính chính tối đa ${REASON_MAX} ký tự.`,
            },
          ]}
        >
          <Input.TextArea rows={3} maxLength={REASON_MAX} showCount />
        </Form.Item>
        {canChangeSemester && (
          <Form.Item
            name="effectiveSemesterId"
            label="Đổi học kỳ hiệu lực (nếu cần)"
            extra={
              semesters.isError
                ? 'Không tải được học kỳ. Hãy tải lại trang nếu cần đổi lịch.'
                : 'Chọn học kỳ sắp tới. Để áp dụng ngay, hãy ban hành đính chính rồi đổi học kỳ trên trang phiên bản.'
            }
          >
            <Select
              allowClear
              showSearch={{ optionFilterProp: 'label' }}
              loading={semesters.isPending}
              placeholder="Giữ nguyên học kỳ hiệu lực"
              options={options}
            />
          </Form.Item>
        )}
        <Form.Item name="moveCohorts" valuePropName="checked">
          <Checkbox>Chuyển các khóa đang áp dụng sang bản đính chính</Checkbox>
        </Form.Item>
        <Space>
          <Button type="primary" htmlType="submit" loading={issuing}>
            Ban hành đính chính
          </Button>
          <Popconfirm
            title="Hủy bản nháp đính chính?"
            description="Bản nháp bị xóa; phiên bản gốc không đổi."
            okText="Hủy bản nháp"
            cancelText="Giữ lại"
            okButtonProps={{ danger: true }}
            onConfirm={() => onDiscard()}
          >
            <Button danger loading={discarding}>
              Hủy bản nháp
            </Button>
          </Popconfirm>
        </Space>
      </Form>
      <Modal
        open={confirming !== null}
        width={640}
        destroyOnHidden
        title={CORRECTION_CONFIRM_TITLE}
        okText="Ban hành"
        cancelText="Hủy"
        confirmLoading={issuing}
        closable={!issuing}
        keyboard={!issuing}
        mask={{ closable: !issuing }}
        cancelButtonProps={{ disabled: issuing }}
        onOk={() => confirming && void issue(confirming)}
        onCancel={() => !issuing && setConfirming(null)}
      >
        {confirming && (
          <ReleaseImpact
            programCode={programCode}
            number={correctionNumber(baseNumber, history ?? [])}
            decision={original?.decisionNumber}
            signedDate={original?.signedDate}
            semester={
              confirming.effectiveSemesterId
                ? semesters.data?.find(
                    (row) => row.id === confirming.effectiveSemesterId,
                  )
                : original?.effectiveSemester
            }
            cohorts={original?.cohorts}
            correction={{
              base: baseNumber,
              status: original?.status,
              hasNewerActive: history?.some(
                (row) => row.status === 'ACTIVE' && row.id !== original?.id,
              ),
              move: confirming.moveCohorts,
              reason: confirming.reason,
              previousSemester: original?.effectiveSemester,
            }}
          />
        )}
      </Modal>
    </>
  );
}

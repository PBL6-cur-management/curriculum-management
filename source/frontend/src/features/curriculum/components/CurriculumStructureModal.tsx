import {
  App,
  Button,
  Col,
  Flex,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Space,
  Typography,
} from 'antd';
import { palette, radius } from '../../../shared/design-system/tokens';
import {
  applyFieldErrors,
  errorMessage,
} from '../../../shared/forms/applyFieldErrors';
import { CreditsGapHint } from '../../programs/components/CreditsGapHint';
import { useUpdateVersionInfo } from '../../programs/hooks/usePrograms';
import {
  PROGRAM_RULES,
  SEMESTERS_MAX,
  SEMESTERS_MIN,
} from '../../programs/schema/programRules';
import type { Curriculum } from '../api/curriculum';

interface CurriculumStructureModalProps {
  curriculum: Curriculum;
  onClose: () => void;
}

interface StructureValues {
  semesterCount: number;
  totalCredits: string;
  compulsoryCredits: string;
  electiveCredits: string;
}

export function CurriculumStructureModal({
  curriculum,
  onClose,
}: CurriculumStructureModalProps) {
  const { message } = App.useApp();
  const [form] = Form.useForm<StructureValues>();
  const update = useUpdateVersionInfo(curriculum.version.id);
  const total = Form.useWatch('totalCredits', form);
  const compulsory = Form.useWatch('compulsoryCredits', form);
  const elective = Form.useWatch('electiveCredits', form);
  const { computed, declared } = curriculum.programCredits;

  const syncWithComputed = () => {
    form.setFieldsValue({
      totalCredits: computed.total,
      compulsoryCredits: computed.compulsory,
      electiveCredits: computed.elective,
    });
  };

  const onFinish = (values: StructureValues) => {
    update.mutate(
      {
        semesterCount: values.semesterCount,
        totalCredits: values.totalCredits,
        compulsoryCredits: values.compulsoryCredits,
        electiveCredits: values.electiveCredits,
      },
      {
        onSuccess: () => {
          void message.success('Đã cập nhật số học kỳ và định mức tín chỉ.');
          onClose();
        },
        onError: (err) => {
          if (!applyFieldErrors(form, err)) {
            void message.error(
              errorMessage(err, 'Không cập nhật được số học kỳ và tín chỉ.'),
            );
          }
        },
      },
    );
  };

  return (
    <Modal
      open
      centered
      title="Định mức tín chỉ và số học kỳ"
      width={560}
      closable={!update.isPending}
      keyboard={!update.isPending}
      mask={{ closable: !update.isPending }}
      cancelButtonProps={{ disabled: update.isPending }}
      onCancel={() => {
        if (!update.isPending) onClose();
      }}
      destroyOnHidden
      footer={
        <Space>
          <Button
            disabled={update.isPending}
            onClick={() => {
              if (!update.isPending) onClose();
            }}
          >
            Hủy
          </Button>
          <Button
            type="primary"
            loading={update.isPending}
            onClick={() => form.submit()}
          >
            Lưu
          </Button>
        </Space>
      }
    >
      <Flex vertical gap="middle">
        <Flex
          wrap
          align="center"
          justify="space-between"
          gap={8}
          className="tabular"
          style={{
            background: palette.slate50,
            border: `1px solid ${palette.slate200}`,
            borderRadius: radius.md,
            padding: '8px 12px',
          }}
        >
          <Typography.Text type="secondary" style={{ fontSize: 14 }}>
            Tính từ khung hiện tại:{' '}
            <Typography.Text strong>{computed.total} TC</Typography.Text> (Bắt
            buộc: {computed.compulsory} · Tự chọn: {computed.elective})
          </Typography.Text>
          <Button size="small" onClick={syncWithComputed}>
            Điền theo khung hiện tại
          </Button>
        </Flex>
        <Form<StructureValues>
          form={form}
          layout="vertical"
          initialValues={{
            semesterCount: curriculum.version.semesterCount,
            totalCredits: declared.total,
            compulsoryCredits: declared.compulsory,
            electiveCredits: declared.elective,
          }}
          onFinish={onFinish}
        >
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="semesterCount"
                label="Số học kỳ"
                rules={PROGRAM_RULES.semesterCount}
              >
                <InputNumber
                  style={{ width: '100%' }}
                  min={SEMESTERS_MIN}
                  max={SEMESTERS_MAX}
                  precision={0}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="totalCredits"
                label="Tổng số tín chỉ"
                rules={PROGRAM_RULES.totalCredits}
              >
                <Input inputMode="decimal" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="compulsoryCredits"
                label="Tín chỉ bắt buộc"
                rules={PROGRAM_RULES.compulsoryCredits}
              >
                <Input inputMode="decimal" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="electiveCredits"
                label="Tín chỉ tự chọn"
                rules={PROGRAM_RULES.electiveCredits}
                extra={
                  <CreditsGapHint
                    total={total}
                    compulsory={compulsory}
                    elective={elective}
                  />
                }
              >
                <Input inputMode="decimal" />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Flex>
    </Modal>
  );
}

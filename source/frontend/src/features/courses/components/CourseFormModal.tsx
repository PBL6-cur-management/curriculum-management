import { App, Col, Form, Input, Modal, Row, Select, Switch } from 'antd';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { useCan } from '../../../shared/auth/useCan';
import {
  applyFieldErrors,
  errorMessage,
} from '../../../shared/forms/applyFieldErrors';
import { OrgUnitSelect } from '../../../shared/org-units/OrgUnitSelect';
import { useOrgUnits } from '../../../shared/org-units/useOrgUnits';
import { useSubjectGroups } from '../../../shared/subject-groups/useSubjectGroups';
import { useKnowledgeBlocks } from '../../knowledge-blocks/hooks/useKnowledgeBlocks';
import type { CourseDetail, CourseType } from '../api/courses';
import { COURSE_TYPE_LABELS } from '../constants/courseLabels';
import { useCreateCourse } from '../hooks/useCourses';
import { COURSE_RULES } from '../schema/courseRules';

interface CourseFormModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (course: CourseDetail) => void;
}

interface CourseModalValues {
  courseCode?: string;
  courseSymbol?: string;
  courseName: string;
  credits: string;
  courseType: CourseType;
  knowledgeBlockId?: string | null;
  isCore?: boolean;
  ownerFacultyId: string;
  ownerGroupId?: string | null;
}

const TYPE_OPTIONS = (Object.keys(COURSE_TYPE_LABELS) as CourseType[]).map(
  (value) => ({ value, label: COURSE_TYPE_LABELS[value] }),
);

function facultyCodePrefix(unitCode?: string | null): string | null {
  if (!unitCode) return null;
  if (unitCode === 'KHOA_CNTT') return '102';
  const match = unitCode.match(/(\d{3})/);
  return match ? match[1] : '999';
}

export function CourseFormModal({
  open,
  onClose,
  onCreated,
}: CourseFormModalProps) {
  const { message } = App.useApp();
  const [form] = Form.useForm<CourseModalValues>();
  const facultyId = Form.useWatch('ownerFacultyId', form);
  const canPickGroup = useCan(PERMISSIONS.subjectGroupView);
  const { data: orgUnits = [] } = useOrgUnits();
  const blocks = useKnowledgeBlocks(open);
  const { data: groups = [] } = useSubjectGroups(
    { facultyId, status: 'ACTIVE' },
    open && canPickGroup && Boolean(facultyId),
  );
  const create = useCreateCourse();

  const selectedFaculty = orgUnits.find((unit) => unit.id === facultyId);
  const codePrefix = facultyCodePrefix(selectedFaculty?.unitCode);

  const groupOptions = groups.map((group) => ({
    value: group.id,
    label: `${group.groupCode} — ${group.groupName}`,
  }));

  const handleFinish = (values: CourseModalValues) => {
    const manualCode = values.courseCode?.trim().toUpperCase();
    create.mutate(
      {
        ...(manualCode ? { courseCode: manualCode } : {}),
        ...(values.courseSymbol?.trim()
          ? { courseSymbol: values.courseSymbol.trim() }
          : {}),
        courseName: values.courseName,
        credits: values.credits,
        courseType: values.courseType,
        knowledgeBlockId: values.knowledgeBlockId ?? null,
        isCore: Boolean(values.isCore),
        ownerFacultyId: values.ownerFacultyId,
        ...(values.ownerGroupId ? { ownerGroupId: values.ownerGroupId } : {}),
      },
      {
        onSuccess: (saved) => {
          void message.success(`Đã thêm học phần ${saved.courseCode}.`);
          onCreated?.(saved);
          onClose();
        },
        onError: (error: unknown) => {
          if (!applyFieldErrors(form, error))
            void message.error(errorMessage(error, 'Không lưu được học phần.'));
        },
      },
    );
  };

  return (
    <Modal
      open={open}
      centered
      title="Thêm học phần"
      okText="Lưu"
      cancelText="Hủy"
      width={600}
      confirmLoading={create.isPending}
      closable={!create.isPending}
      mask={{ closable: !create.isPending }}
      keyboard={!create.isPending}
      cancelButtonProps={{ disabled: create.isPending }}
      onOk={() => form.submit()}
      onCancel={() => {
        if (!create.isPending) onClose();
      }}
      afterClose={() => form.resetFields()}
      styles={{
        body: {
          maxHeight: 'calc(100vh - 200px)',
          overflowY: 'auto',
          overflowX: 'hidden',
          paddingInline: 6,
        },
      }}
      destroyOnHidden
    >
      <Form<CourseModalValues>
        form={form}
        layout="vertical"
        onFinish={handleFinish}
      >
        <Form.Item
          name="ownerFacultyId"
          label="Khoa phụ trách"
          rules={COURSE_RULES.ownerFacultyId}
        >
          <OrgUnitSelect
            types={['FACULTY']}
            allowClear={false}
            placeholder="Chọn khoa phụ trách"
            onChange={() => form.setFieldValue('ownerGroupId', null)}
          />
        </Form.Item>
        <Form.Item
          name="courseCode"
          label="Mã học phần"
          rules={COURSE_RULES.courseCode}
          normalize={(value: string) => value?.toUpperCase() ?? ''}
          extra="Để trống để hệ thống tự sinh mã theo khoa phụ trách."
        >
          <Input
            placeholder={codePrefix ? `${codePrefix}xxxx` : 'Tự sinh theo khoa'}
          />
        </Form.Item>
        <Form.Item
          name="courseName"
          label="Tên học phần"
          rules={COURSE_RULES.courseName}
        >
          <Input placeholder="Ví dụ: Kỹ thuật lập trình" />
        </Form.Item>
        <Row gutter={12}>
          <Col span={10}>
            <Form.Item
              name="credits"
              label="Số tín chỉ"
              rules={COURSE_RULES.credits}
            >
              <Input inputMode="decimal" placeholder="Ví dụ 3 hoặc 2.5" />
            </Form.Item>
          </Col>
          <Col span={14}>
            <Form.Item
              name="courseType"
              label="Loại học phần"
              rules={COURSE_RULES.courseType}
            >
              <Select options={TYPE_OPTIONS} placeholder="Chọn loại học phần" />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item
          name="knowledgeBlockId"
          label="Khối kiến thức"
          rules={COURSE_RULES.knowledgeBlockId}
          extra="Thuộc danh mục khối kiến thức chuẩn của trường (dùng cho ĐCCT và cấu hình duyệt Cấp 2)."
        >
          <Select
            loading={blocks.isFetching}
            status={blocks.isError ? 'error' : undefined}
            notFoundContent={
              blocks.isError
                ? 'Không tải được khối kiến thức. Hãy mở lại biểu mẫu.'
                : 'Chưa có khối kiến thức.'
            }
            placeholder="Chọn khối kiến thức"
            options={(blocks.data ?? []).map((b) => ({
              value: b.id,
              label: `${b.blockName} (${b.blockCode})`,
            }))}
          />
        </Form.Item>
        <Row gutter={12}>
          <Col span={14}>
            <Form.Item
              name="courseSymbol"
              label="Ký hiệu học phần (tùy chọn)"
              rules={COURSE_RULES.courseSymbol}
            >
              <Input placeholder="Ví dụ: IT101" />
            </Form.Item>
          </Col>
          <Col span={10}>
            <Form.Item
              name="isCore"
              label="Học phần cốt lõi"
              valuePropName="checked"
            >
              <Switch />
            </Form.Item>
          </Col>
        </Row>
        {canPickGroup && (
          <Form.Item name="ownerGroupId" label="Nhóm phụ trách">
            <Select
              allowClear
              placeholder="Chọn nhóm chuyên môn (tùy chọn)"
              options={groupOptions}
            />
          </Form.Item>
        )}
      </Form>
    </Modal>
  );
}

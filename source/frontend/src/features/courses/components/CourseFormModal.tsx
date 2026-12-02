import { useEffect } from 'react';
import { App, Col, Form, Input, Modal, Row, Select } from 'antd';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { useCan } from '../../../shared/auth/useCan';
import {
  applyFieldErrors,
  errorMessage,
} from '../../../shared/forms/applyFieldErrors';
import { OrgUnitSelect } from '../../../shared/org-units/OrgUnitSelect';
import { useOrgUnits } from '../../../shared/org-units/useOrgUnits';
import { useSubjectGroups } from '../../../shared/subject-groups/useSubjectGroups';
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
  courseName: string;
  englishName?: string;
  credits: string;
  courseType: CourseType;
  ownerFacultyId: string;
  ownerGroupId?: string | null;
}

const TYPE_OPTIONS = (Object.keys(COURSE_TYPE_LABELS) as CourseType[]).map(
  (value) => ({ value, label: COURSE_TYPE_LABELS[value] }),
);

function facultyCodePrefix(unitCode?: string | null): string {
  if (!unitCode) return '102';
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
  const { data: groups = [] } = useSubjectGroups(
    { facultyId, status: 'ACTIVE' },
    open && canPickGroup && Boolean(facultyId),
  );
  const create = useCreateCourse();

  useEffect(() => {
    if (!open) form.resetFields();
  }, [open, form]);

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
        courseName: values.courseName,
        englishName: values.englishName,
        credits: values.credits,
        courseType: values.courseType,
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
            void message.error(
              errorMessage(error, 'Không lưu được học phần.'),
            );
        },
      },
    );
  };

  return (
    <Modal
      open={open}
      title="Thêm học phần"
      okText="Lưu"
      cancelText="Hủy"
      width={600}
      confirmLoading={create.isPending}
      onOk={() => form.submit()}
      onCancel={onClose}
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
          extra={`Để trống để hệ thống tự sinh mã theo khoa (vd: ${codePrefix}xxxx).`}
        >
          <Input placeholder={`Tự sinh (${codePrefix}xxxx) nếu để trống`} />
        </Form.Item>
        <Form.Item
          name="courseName"
          label="Tên tiếng Việt"
          rules={COURSE_RULES.courseName}
        >
          <Input placeholder="Ví dụ: Kỹ thuật lập trình" />
        </Form.Item>
        <Form.Item
          name="englishName"
          label="Tên tiếng Anh"
          rules={COURSE_RULES.englishName}
        >
          <Input placeholder="Ví dụ: Programming Techniques" />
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

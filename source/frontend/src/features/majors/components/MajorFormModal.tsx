import { App, Form, Input, Modal, Select } from 'antd';
import { useEffect, useMemo } from 'react';
import {
  applyFieldErrors,
  errorMessage,
} from '../../../shared/forms/applyFieldErrors';
import { OrgUnitSelect } from '../../../shared/org-units/OrgUnitSelect';
import type { CreateMajorRequest, MajorItem } from '../api/majors';
import {
  DEGREE_GROUP_OPTIONS,
  DEGREE_GROUP_PREFIX,
  FACULTY_UNIT_TYPES,
} from '../constants/majorLabels';
import { useCreateMajor, useUpdateMajor } from '../hooks/useMajors';
import {
  buildDegreeGroupRules,
  buildMajorCodeRules,
  MAJOR_NAME_RULES,
} from '../schema/majorRules';

interface MajorFormModalProps {
  open: boolean;
  editing: MajorItem | null;
  onClose: () => void;
}

export function MajorFormModal({
  open,
  editing,
  onClose,
}: MajorFormModalProps) {
  const { message } = App.useApp();
  const [form] = Form.useForm<CreateMajorRequest>();
  const selectedDegreeGroup = Form.useWatch('degreeGroup', form);
  const createMutation = useCreateMajor();
  const updateMutation = useUpdateMajor();
  const isSaving = createMutation.isPending || updateMutation.isPending;

  const isEditing = Boolean(editing);
  const majorCodeRules = useMemo(
    () => buildMajorCodeRules(isEditing),
    [isEditing],
  );
  const degreeGroupRules = useMemo(
    () => buildDegreeGroupRules(editing?.majorCode),
    [editing?.majorCode],
  );
  const expectedPrefix = selectedDegreeGroup
    ? DEGREE_GROUP_PREFIX[selectedDegreeGroup]
    : undefined;

  useEffect(() => {
    if (!open) return;
    if (editing) {
      form.setFieldsValue({
        majorCode: editing.majorCode,
        majorName: editing.majorName,
        englishName: editing.englishName ?? '',
        degreeGroup: editing.degreeGroup ?? undefined,
        facultyId: editing.faculty?.id ?? undefined,
      });
    } else {
      form.resetFields();
    }
  }, [open, editing, form]);

  const handleSave = (values: CreateMajorRequest) => {
    const onSuccess = (saved: MajorItem) => {
      void message.success(
        editing
          ? 'Đã cập nhật ngành đào tạo.'
          : `Đã thêm ngành đào tạo mới (${saved.majorCode}).`,
      );
      form.resetFields();
      onClose();
    };
    const onError = (err: unknown) => {
      if (!applyFieldErrors(form, err)) {
        void message.error(errorMessage(err, 'Không lưu được ngành đào tạo.'));
      }
    };

    if (editing) {
      updateMutation.mutate(
        {
          majorId: editing.id,
          body: {
            majorName: values.majorName,
            englishName: values.englishName || null,
            degreeGroup: values.degreeGroup ?? null,
            facultyId: values.facultyId ?? null,
          },
        },
        { onSuccess, onError },
      );
      return;
    }

    const trimmedCode = values.majorCode?.trim();
    createMutation.mutate(
      {
        majorName: values.majorName,
        ...(trimmedCode ? { majorCode: trimmedCode } : {}),
        englishName: values.englishName || null,
        degreeGroup: values.degreeGroup ?? null,
        facultyId: values.facultyId ?? null,
      },
      { onSuccess, onError },
    );
  };

  return (
    <Modal
      open={open}
      title={
        editing
          ? `Cập nhật ngành ${editing.majorCode}`
          : 'Thêm ngành đào tạo mới'
      }
      okText={editing ? 'Lưu thay đổi' : 'Tạo ngành'}
      cancelText="Hủy"
      onCancel={onClose}
      onOk={() => form.submit()}
      confirmLoading={isSaving}
    >
      <Form<CreateMajorRequest>
        form={form}
        layout="vertical"
        onFinish={handleSave}
      >
        <Form.Item
          name="degreeGroup"
          label="Bậc đào tạo"
          rules={degreeGroupRules}
        >
          <Select
            allowClear
            placeholder="Chọn bậc đào tạo"
            options={DEGREE_GROUP_OPTIONS}
          />
        </Form.Item>
        <Form.Item
          name="majorCode"
          label="Mã ngành"
          dependencies={['degreeGroup']}
          rules={majorCodeRules}
          extra={
            editing
              ? undefined
              : expectedPrefix
                ? `Để trống để hệ thống tự sinh mã 7 chữ số đầu "${expectedPrefix}" theo bậc đào tạo.`
                : 'Nhập mã ngành thủ công hoặc chọn bậc đào tạo để hệ thống tự sinh.'
          }
        >
          <Input
            disabled={isEditing}
            placeholder={
              expectedPrefix
                ? `Để trống để tự sinh (${expectedPrefix}xxxxxx) hoặc nhập, vd: ${expectedPrefix}480201`
                : 'Ví dụ: 7480201 (hoặc chọn bậc đào tạo để tự sinh)'
            }
          />
        </Form.Item>
        <Form.Item
          name="majorName"
          label="Tên ngành (tiếng Việt)"
          rules={MAJOR_NAME_RULES}
        >
          <Input placeholder="Ví dụ: Công nghệ Thông tin" />
        </Form.Item>
        <Form.Item name="englishName" label="Tên ngành (tiếng Anh)">
          <Input placeholder="Ví dụ: Information Technology" />
        </Form.Item>
        <Form.Item name="facultyId" label="Khoa phụ trách">
          <OrgUnitSelect
            types={FACULTY_UNIT_TYPES}
            placeholder="Chọn khoa phụ trách"
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}

import { useEffect } from 'react';
import {
  Alert,
  App,
  Button,
  Flex,
  Form,
  Input,
  Result,
  Select,
  Space,
  Switch,
} from 'antd';
import { generatePath, Link, useNavigate, useParams } from 'react-router';
import { ROUTES } from '../../../routes';
import { ApiError, withQuery } from '../../../shared/api/client';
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
import type {
  CourseDetail,
  CourseType,
  UpdateCourseRequest,
} from '../api/courses';
import { ProgramsUsingList } from '../../../shared/courses/ProgramsUsingList';
import { COURSE_TYPE_LABELS } from '../constants/courseLabels';
import {
  useCourse,
  useCreateCourse,
  useUpdateCourse,
} from '../hooks/useCourses';
import { COURSE_RULES } from '../schema/courseRules';
import { PageHeader, PageSkeleton } from '../../../shared/design-system';

interface CourseFormValues {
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

function toFormValues(course: CourseDetail): CourseFormValues {
  return {
    courseCode: course.courseCode,
    courseSymbol: course.courseSymbol ?? undefined,
    courseName: course.courseName,
    credits: course.credits,
    courseType: course.courseType,
    knowledgeBlockId: course.knowledgeBlock?.id ?? null,
    isCore: course.isCore,
    ownerFacultyId: course.ownerFaculty.id,
    ownerGroupId: course.ownerGroup?.id ?? null,
  };
}

export function CourseFormPage() {
  const { courseId } = useParams();
  const editing = courseId !== undefined;
  const { message } = App.useApp();
  const courseQuery = useCourse(courseId ?? '', editing);
  const { data: course, isPending } = courseQuery;
  const [form] = Form.useForm<CourseFormValues>();
  const facultyId = Form.useWatch('ownerFacultyId', form);
  const canPickGroup = useCan(PERMISSIONS.subjectGroupView);
  const { data: orgUnits = [] } = useOrgUnits();
  const { data: knowledgeBlocks = [] } = useKnowledgeBlocks();
  const selectedFaculty = orgUnits.find((unit) => unit.id === facultyId);
  const codePrefix = facultyCodePrefix(selectedFaculty?.unitCode);
  const { data: groups = [] } = useSubjectGroups(
    { facultyId, status: 'ACTIVE' },
    canPickGroup && Boolean(facultyId),
  );
  const create = useCreateCourse();
  const update = useUpdateCourse();
  const navigate = useNavigate();
  useEffect(() => {
    if (course) form.setFieldsValue(toFormValues(course));
  }, [course, form]);

  const groupOptions = groups.map((group) => ({
    value: group.id,
    label: `${group.groupCode} — ${group.groupName}`,
  }));
  const current = course?.ownerGroup;
  if (
    current &&
    course.ownerFaculty.id === facultyId &&
    !groupOptions.some((option) => option.value === current.id)
  )
    groupOptions.push({
      value: current.id,
      label: `${current.groupCode} — ${current.groupName}`,
    });

  const onFinish = (values: CourseFormValues) => {
    const onSuccess = (saved: CourseDetail) =>
      void navigate(generatePath(ROUTES.courseDetail, { courseId: saved.id }));
    const onError = (error: unknown) => {
      if (!applyFieldErrors(form, error))
        void message.error(errorMessage(error, 'Không lưu được học phần.'));
    };
    if (editing) {
      // ownerGroupId is sent only when the field is rendered: a hidden field would clear the group.
      const body: UpdateCourseRequest = {
        courseSymbol: values.courseSymbol?.trim() || null,
        courseName: values.courseName,
        englishName: course?.englishName ?? null,
        credits: values.credits,
        courseType: values.courseType,
        knowledgeBlockId: values.knowledgeBlockId ?? null,
        isCore: Boolean(values.isCore),
        ownerFacultyId: values.ownerFacultyId,
        ...(canPickGroup ? { ownerGroupId: values.ownerGroupId ?? null } : {}),
      };
      update.mutate({ courseId, body }, { onSuccess, onError });
    } else {
      create.mutate(
        {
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
        { onSuccess, onError },
      );
    }
  };

  if (editing && isPending) return <PageSkeleton />;
  if (editing && courseQuery.isError) {
    const status =
      courseQuery.error instanceof ApiError &&
      (courseQuery.error.status === 403 || courseQuery.error.status === 404)
        ? courseQuery.error.status
        : 'error';
    return (
      <Result
        status={status}
        title={
          status === 403
            ? 'Bạn không có quyền sửa học phần này'
            : status === 404
              ? 'Không tìm thấy học phần'
              : 'Không tải được thông tin học phần'
        }
        subTitle={status === 'error' ? 'Vui lòng thử lại sau.' : undefined}
        extra={
          <Button onClick={() => void navigate(ROUTES.courses)}>
            Về danh mục học phần
          </Button>
        }
      />
    );
  }
  if (editing && course?.editPath === 'VIA_REQUEST') {
    return (
      <Result
        status="info"
        title="Học phần đã thuộc phiên bản ban hành"
        subTitle="Không thể sửa trực tiếp; hãy tạo đề xuất thay đổi để đi qua quy trình phê duyệt."
        extra={
          <Space wrap>
            <Link to={generatePath(ROUTES.courseDetail, { courseId })}>
              Về chi tiết học phần
            </Link>
            <Link
              to={withQuery(ROUTES.changeRequestNew, {
                type: 'COURSE_RELATION',
                targetType: 'COURSE',
                targetId: course.id,
              })}
            >
              Tạo đề xuất thay đổi
            </Link>
          </Space>
        }
      />
    );
  }
  if (
    editing &&
    course &&
    course.editPath !== undefined &&
    course.editPath !== 'DIRECT'
  ) {
    return (
      <Result
        status="403"
        title="Bạn không có quyền sửa trực tiếp học phần này"
        extra={
          <Link to={generatePath(ROUTES.courseDetail, { courseId })}>
            Về chi tiết học phần
          </Link>
        }
      />
    );
  }
  return (
    <Flex vertical gap="middle">
      <PageHeader
        title={
          <>
            {editing
              ? `Sửa học phần ${course?.courseCode ?? ''}`
              : 'Thêm học phần'}
          </>
        }
      />
      {course &&
        (course.programsUsing.length > 0 ? (
          <Alert
            type="warning"
            showIcon
            title="Học phần đang được dùng ở các chương trình sau"
            description={<ProgramsUsingList programs={course.programsUsing} />}
          />
        ) : (
          <ProgramsUsingList programs={[]} />
        ))}
      <Form<CourseFormValues>
        form={form}
        layout="vertical"
        onFinish={onFinish}
        style={{ maxWidth: 640 }}
      >
        {editing ? (
          <Form.Item name="courseCode" label="Mã học phần">
            <Input disabled />
          </Form.Item>
        ) : (
          <Form.Item
            label="Mã học phần"
            extra="Hệ thống tự sinh mã 7 chữ số theo khoa phụ trách khi lưu."
          >
            <Input
              aria-label="Mã học phần"
              disabled
              value={
                codePrefix
                  ? `${codePrefix}xxxx (tự sinh)`
                  : 'Tự sinh theo khoa phụ trách'
              }
            />
          </Form.Item>
        )}
        <Form.Item
          name="courseName"
          label="Tên học phần"
          rules={COURSE_RULES.courseName}
        >
          <Input />
        </Form.Item>
        <Form.Item
          name="credits"
          label="Số tín chỉ"
          rules={COURSE_RULES.credits}
        >
          <Input inputMode="decimal" placeholder="Ví dụ 3 hoặc 2.5" />
        </Form.Item>
        <Form.Item
          name="courseType"
          label="Loại học phần"
          rules={COURSE_RULES.courseType}
        >
          <Select options={TYPE_OPTIONS} placeholder="Chọn loại học phần" />
        </Form.Item>
        <Form.Item
          name="knowledgeBlockId"
          label="Khối kiến thức"
          rules={COURSE_RULES.knowledgeBlockId}
        >
          <Select
            allowClear
            placeholder="Chọn khối kiến thức"
            options={knowledgeBlocks.map((b) => ({
              value: b.id,
              label: `${b.blockName} (${b.blockCode})`,
            }))}
          />
        </Form.Item>
        <Form.Item
          name="courseSymbol"
          label="Ký hiệu học phần (tùy chọn)"
          rules={COURSE_RULES.courseSymbol}
        >
          <Input placeholder="Ví dụ: IT101" />
        </Form.Item>
        <Form.Item
          name="isCore"
          label="Học phần cốt lõi"
          valuePropName="checked"
        >
          <Switch />
        </Form.Item>
        <Form.Item
          name="ownerFacultyId"
          label="Khoa phụ trách"
          rules={COURSE_RULES.ownerFacultyId}
        >
          <OrgUnitSelect
            types={['FACULTY']}
            allowClear={false}
            onChange={() => form.setFieldValue('ownerGroupId', null)}
          />
        </Form.Item>
        {canPickGroup && (
          <Form.Item
            name="ownerGroupId"
            label="Nhóm phụ trách"
            extra="Để trống với học phần của khoa khác."
          >
            <Select
              allowClear
              placeholder="Chọn nhóm chuyên môn"
              options={groupOptions}
            />
          </Form.Item>
        )}
        <Space>
          <Button
            type="primary"
            htmlType="submit"
            loading={create.isPending || update.isPending}
          >
            Lưu
          </Button>
          <Button
            onClick={() =>
              void navigate(
                course
                  ? generatePath(ROUTES.courseDetail, { courseId: course.id })
                  : ROUTES.courses,
              )
            }
          >
            Hủy
          </Button>
        </Space>
      </Form>
    </Flex>
  );
}

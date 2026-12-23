import {
  DownOutlined,
  EditOutlined,
  FileTextOutlined,
} from '@ant-design/icons';
import {
  Button,
  Card,
  ConfigProvider,
  Divider,
  Dropdown,
  Flex,
  Result,
  Tabs,
} from 'antd';
import type { MenuProps } from 'antd';
import { generatePath, Link, useParams } from 'react-router';
import { ROUTES } from '../../../routes';
import { ApiError, withQuery } from '../../../shared/api/client';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { useCan } from '../../../shared/auth/useCan';
import { CourseEditButton } from '../components/CourseEditButton';
import { CourseHistorySection } from '../components/CourseHistorySection';
import { CourseInfoCard } from '../components/CourseInfoCard';
import { CourseLecturersSection } from '../components/CourseLecturersSection';
import { CourseRelationsSection } from '../components/CourseRelationsSection';
import { CourseStatusActions } from '../components/CourseStatusActions';
import { CourseSyllabusInlineSection } from '../components/CourseSyllabusInlineSection';
import { EquivalentCoursesCard } from '../components/EquivalentCoursesCard';
import { ProgramsUsingList } from '../../../shared/courses/ProgramsUsingList';
import { PROGRAMS_USING_TITLE, SYLLABUS_LINK } from '../constants/courseLabels';
import { useCourse } from '../hooks/useCourses';
import {
  BackLink,
  PageHeader,
  PageSkeleton,
} from '../../../shared/design-system';

export function CourseDetailPage() {
  const { courseId = '' } = useParams();
  const { data: course, isPending, error } = useCourse(courseId);
  const canViewSyllabus = useCan(PERMISSIONS.syllabusView);
  const canViewRequests = useCan(PERMISSIONS.changeRequestView);
  const canCreateRequest = useCan(PERMISSIONS.changeRequestCreate);
  const canEditSyllabus = useCan(PERMISSIONS.syllabusEdit);
  if (isPending) return <PageSkeleton />;
  if (!course) {
    if (error instanceof ApiError && error.status === 403)
      return (
        <Result status="403" title="Bạn không có quyền xem học phần này" />
      );
    if (error instanceof ApiError && error.status === 404)
      return <Result status="404" title="Không tìm thấy học phần" />;
    return (
      <Result
        status="error"
        title="Không tải được thông tin học phần"
        extra={<Link to={ROUTES.courses}>Về danh mục học phần</Link>}
      />
    );
  }
  const proposeMenuItems: MenuProps['items'] = [
    ...(canEditSyllabus
      ? [
          {
            key: 'syllabus',
            label: (
              <Link
                to={withQuery(ROUTES.changeRequestNew, {
                  type: 'SYLLABUS_CONTENT',
                  targetType: 'COURSE',
                  targetId: course.id,
                })}
              >
                Đề xuất sửa đề cương
              </Link>
            ),
          },
        ]
      : []),
    {
      key: 'course-relation',
      label: (
        <Link
          to={withQuery(ROUTES.changeRequestNew, {
            type: 'COURSE_RELATION',
            targetType: 'COURSE',
            targetId: course.id,
          })}
        >
          Đề xuất sửa quan hệ học phần
        </Link>
      ),
    },
  ];
  return (
    <Flex vertical gap="middle">
      <BackLink to={ROUTES.courses}>Danh mục học phần</BackLink>
      <PageHeader
        title={
          <>
            {course.courseCode} — {course.courseName}
          </>
        }
        actions={
          <>
            {canViewSyllabus && (
              <Link to={generatePath(ROUTES.syllabus, { courseId: course.id })}>
                <Button icon={<FileTextOutlined />}>{SYLLABUS_LINK}</Button>
              </Link>
            )}
            {course.editPath === 'VIA_REQUEST' ? (
              canCreateRequest && (
                <Dropdown
                  menu={{ items: proposeMenuItems }}
                  trigger={['click']}
                >
                  <Button icon={<EditOutlined />}>
                    Đề xuất thay đổi <DownOutlined />
                  </Button>
                </Dropdown>
              )
            ) : (
              <CourseEditButton course={course} />
            )}
            {course.canChangeStatus && <CourseStatusActions course={course} />}
          </>
        }
      />
      <Tabs
        items={[
          {
            key: 'overview',
            label: 'Thông tin & Đề cương chi tiết',
            children: (
              <Card>
                <ConfigProvider
                  card={{
                    variant: 'borderless',
                    styles: {
                      root: {
                        borderRadius: 0,
                        boxShadow: 'none',
                        background: 'transparent',
                      },
                      header: { padding: 0, borderBottom: 0 },
                      body: { padding: '8px 0 0' },
                    },
                  }}
                >
                  <CourseInfoCard course={course} />
                  <Divider />
                  <CourseRelationsSection
                    key={`relations:${course.id}`}
                    course={course}
                  />
                  <Divider />
                  <EquivalentCoursesCard
                    key={`equivalent:${course.id}`}
                    course={course}
                  />
                  <Divider />
                  <CourseLecturersSection key={course.id} course={course} />
                  {canViewSyllabus && (
                    <>
                      <Divider />
                      <CourseSyllabusInlineSection courseId={course.id} />
                    </>
                  )}
                  <Divider />
                  <Card title={PROGRAMS_USING_TITLE}>
                    <ProgramsUsingList programs={course.programsUsing} />
                  </Card>
                </ConfigProvider>
              </Card>
            ),
          },
          {
            key: 'history',
            label: 'Lịch sử điều chỉnh',
            children: (
              <CourseHistorySection
                courseId={course.id}
                canViewSyllabus={canViewSyllabus}
                canViewRequests={canViewRequests}
              />
            ),
          },
        ]}
      />
    </Flex>
  );
}

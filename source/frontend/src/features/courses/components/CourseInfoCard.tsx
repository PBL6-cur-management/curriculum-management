import { Card, Descriptions, Tag } from 'antd';
import type { CourseDetail } from '../api/courses';
import {
  COURSE_TYPE_LABELS,
  FOREIGN_COURSE_LABEL,
} from '../constants/courseLabels';
import { CourseStatusTag } from './CourseStatusTag';

interface CourseInfoCardProps {
  course: CourseDetail;
}

const EMPTY = '—';

export function CourseInfoCard({ course }: CourseInfoCardProps) {
  return (
    <Card title="Thông tin học phần">
      <Descriptions column={{ xs: 1, md: 2 }}>
        <Descriptions.Item label="Mã học phần">
          {course.courseCode}
        </Descriptions.Item>
        <Descriptions.Item label="Ký hiệu học phần">
          {course.courseSymbol ?? EMPTY}
        </Descriptions.Item>
        <Descriptions.Item label="Trạng thái">
          <CourseStatusTag status={course.status} />
        </Descriptions.Item>
        <Descriptions.Item label="Học phần cốt lõi">
          {course.isCore ? <Tag color="blue">Học phần cốt lõi</Tag> : 'Không'}
        </Descriptions.Item>
        <Descriptions.Item label="Tên tiếng Việt">
          {course.courseName}
        </Descriptions.Item>
        <Descriptions.Item label="Tên tiếng Anh">
          {course.englishName ?? EMPTY}
        </Descriptions.Item>
        <Descriptions.Item label="Số tín chỉ">
          {course.credits}
        </Descriptions.Item>
        <Descriptions.Item label="Loại học phần">
          {COURSE_TYPE_LABELS[course.courseType]}
        </Descriptions.Item>
        <Descriptions.Item label="Khối kiến thức">
          {course.knowledgeBlock ? (
            <Tag color="geekblue">{course.knowledgeBlock.blockName}</Tag>
          ) : (
            EMPTY
          )}
        </Descriptions.Item>
        <Descriptions.Item label="Khoa phụ trách">
          {course.ownerFaculty.unitName}
          {course.isForeign ? ` (${FOREIGN_COURSE_LABEL})` : ''}
        </Descriptions.Item>
        <Descriptions.Item label="Nhóm chuyên môn phụ trách">
          {course.ownerGroup
            ? `${course.ownerGroup.groupCode} — ${course.ownerGroup.groupName}`
            : EMPTY}
        </Descriptions.Item>
      </Descriptions>
    </Card>
  );
}

import { Tag } from 'antd';
import type { CourseStatus } from '../api/courses';
import {
  COURSE_STATUS_COLORS,
  COURSE_STATUS_LABELS,
} from '../constants/courseLabels';

interface CourseStatusTagProps {
  status: CourseStatus;
}

export function CourseStatusTag({ status }: CourseStatusTagProps) {
  return (
    <Tag
      color={COURSE_STATUS_COLORS[status]}
      style={{
        maxWidth: '100%',
        whiteSpace: 'normal',
        overflowWrap: 'anywhere',
        marginInlineEnd: 0,
        height: 'auto',
        lineHeight: 1.35,
      }}
    >
      {COURSE_STATUS_LABELS[status]}
    </Tag>
  );
}

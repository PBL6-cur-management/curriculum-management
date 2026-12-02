import { Collapse, List, Typography } from 'antd';
import { EmptyState } from '../../../shared/design-system';
import type { GraduationResult } from '../schema/graduation';
import {
  EXTRA_SHORTFALL_CODE_LABELS,
  SHORTFALL_LABELS,
} from '../constants/graduationLabels';
import { displayCredits } from './graduationPresentation';

interface GraduationShortfallsProps {
  shortfalls: GraduationResult['shortfalls'];
}
const SECTIONS = [
  { category: 'MANDATORY_COURSE', label: 'Học phần bắt buộc' },
  { category: 'ELECTIVE_GROUP', label: 'Nhóm tự chọn' },
  { category: 'TOTAL_CREDITS', label: 'Tổng tín chỉ' },
  { category: 'CONDITIONAL_COURSE', label: 'Học phần điều kiện' },
  { category: 'GPA', label: 'Điểm trung bình tích lũy' },
  { category: 'TRACK', label: 'Định hướng / chuyên ngành con' },
] as const;
function shortfallDetail(
  item: GraduationResult['shortfalls'][number],
): string {
  switch (item.code) {
    case 'MANDATORY_COURSE_MISSING':
    case 'CONDITIONAL_COURSE_MISSING':
      return `${item.course.courseCode} — ${item.course.courseName}. ${item.message}`;
    case 'ELECTIVE_CREDITS_MISSING':
      return `${item.groupCode} — ${item.groupName}: yêu cầu ${displayCredits(item.requiredCredits)}, đã đạt ${displayCredits(item.earnedCredits)}, còn thiếu ${displayCredits(item.missingCredits)} tín chỉ. ${item.message}`;
    case 'ELECTIVE_COURSES_MISSING':
      return `${item.groupCode} — ${item.groupName}: yêu cầu ${item.requiredCourses}, đã đạt ${item.earnedCourses}, còn thiếu ${item.missingCourses} học phần. ${item.message}`;
    case 'TOTAL_CREDITS_MISSING':
      return `Yêu cầu ${displayCredits(item.requiredCredits)}, đã đạt ${displayCredits(item.earnedCredits)}, còn thiếu ${displayCredits(item.missingCredits)} tín chỉ. ${item.message}`;
    case 'LOW_GPA':
      return `GPA tích lũy đạt ${item.actualGpa}, yêu cầu tối thiểu ${item.requiredGpa}. ${item.message}`;
    case 'TRACK_NOT_SELECTED':
      return item.message;
  }
}
export function GraduationShortfalls({
  shortfalls,
}: GraduationShortfallsProps) {
  const activeKeys = SECTIONS.filter((section) =>
    shortfalls.some((item) => item.category === section.category),
  ).map((section) => section.category);
  return (
    <>
      {!shortfalls.length && (
        <EmptyState description="Không còn thiếu hạng mục nào" />
      )}
      <Collapse
        defaultActiveKey={activeKeys}
        items={SECTIONS.map((section) => ({
          key: section.category,
          label: (
            <Typography.Title level={4} style={{ margin: 0 }}>
              {section.label}
            </Typography.Title>
          ),
          children: (
            <List
              dataSource={shortfalls.filter(
                (item) => item.category === section.category,
              )}
              locale={{ emptyText: 'Không thiếu hạng mục trong nhóm này' }}
              renderItem={(item) => (
                <List.Item>
                  <List.Item.Meta
                    title={
                      SHORTFALL_LABELS[item.code] ??
                      EXTRA_SHORTFALL_CODE_LABELS[item.code] ??
                      item.code
                    }
                    description={shortfallDetail(item)}
                  />
                </List.Item>
              )}
            />
          ),
        }))}
      />
    </>
  );
}

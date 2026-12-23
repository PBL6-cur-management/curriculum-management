import { Button, Card, Flex, Typography } from 'antd';
import { useId, useState } from 'react';
import { Link, generatePath } from 'react-router';
import { ROUTES } from '../../../routes';
import type { CourseDetail } from '../api/courses';
import { NO_EQUIVALENT_GROUP_TEXT } from '../constants/relationLabels';

interface EquivalentCoursesCardProps {
  course: CourseDetail;
}

export function EquivalentCoursesCard({ course }: EquivalentCoursesCardProps) {
  const group = course.equivalenceGroup;
  const [expanded, setExpanded] = useState(false);
  const membersId = useId();
  const collapsible = (group?.members.length ?? 0) > 3;
  return (
    <Card title="Học phần tương đương">
      {group ? (
        <Flex vertical gap="small" align="start">
          <Typography.Text>
            Nhóm{' '}
            <Link
              to={`${ROUTES.equivalenceGroups}?q=${encodeURIComponent(group.groupCode)}`}
            >
              {group.groupCode}
            </Link>
          </Typography.Text>
          {collapsible && (
            <Button
              aria-controls={membersId}
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded
                ? 'Thu gọn danh sách'
                : `Xem ${group.members.length} học phần tương đương`}
            </Button>
          )}
          <ul
            id={membersId}
            hidden={collapsible && !expanded}
            style={{ margin: 0, paddingLeft: 20 }}
          >
            {(!collapsible || expanded) &&
              group.members.map((member) => (
                <li key={member.id}>
                  <Link
                    to={generatePath(ROUTES.courseDetail, {
                      courseId: member.id,
                    })}
                  >
                    {member.courseCode} — {member.courseName}
                  </Link>{' '}
                  ({member.credits} TC)
                </li>
              ))}
          </ul>
        </Flex>
      ) : (
        <Typography.Text type="secondary">
          {NO_EQUIVALENT_GROUP_TEXT}
        </Typography.Text>
      )}
    </Card>
  );
}

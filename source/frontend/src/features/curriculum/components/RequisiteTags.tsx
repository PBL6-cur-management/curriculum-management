import { Flex, Tag, Tooltip } from 'antd';
import type { CSSProperties } from 'react';
import type { CurriculumItem } from '../api/curriculum';
import {
  REQUISITE_LATER_TOOLTIP,
  REQUISITE_TYPE_LABELS,
} from '../constants/curriculumLabels';

interface RequisiteTagsProps {
  item: CurriculumItem;
}

// EC-10 allows the same planned semester. Registration checks are separate.
const ORDERED_TYPES = ['PRIOR', 'PREREQUISITE'];

const WRAPPING_TAG_STYLE: CSSProperties = {
  marginInlineEnd: 0,
  whiteSpace: 'normal',
  maxWidth: '100%',
  overflowWrap: 'anywhere',
  height: 'auto',
  lineHeight: 1.35,
};

export function RequisiteTags({ item }: RequisiteTagsProps) {
  if (item.requisites.length === 0) return null;
  return (
    <Flex wrap gap={4} style={{ minWidth: 0, maxWidth: '100%' }}>
      {item.requisites.map((requisite) => {
        const later =
          ORDERED_TYPES.includes(requisite.relationType) &&
          requisite.sourceSemester !== null &&
          requisite.sourceSemester > item.plannedSemester;
        const tag = (
          <Tag
            key={requisite.id}
            color={later ? 'error' : undefined}
            variant={later ? 'outlined' : undefined}
            style={WRAPPING_TAG_STYLE}
          >
            {REQUISITE_TYPE_LABELS[requisite.relationType]}:{' '}
            {requisite.sourceCourse.courseCode}
            {requisite.minScore !== null && ` ≥ ${requisite.minScore}`}
          </Tag>
        );
        return later && requisite.sourceSemester !== null ? (
          <Tooltip
            key={requisite.id}
            title={REQUISITE_LATER_TOOLTIP(requisite.sourceSemester)}
          >
            {tag}
          </Tooltip>
        ) : (
          tag
        );
      })}
    </Flex>
  );
}

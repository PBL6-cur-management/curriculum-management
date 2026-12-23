import { useEffect, useState } from 'react';
import { Input, Select } from 'antd';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { useCan } from '../../../shared/auth/useCan';
import { FilterBar } from '../../../shared/design-system';
import { OrgUnitSelect } from '../../../shared/org-units/OrgUnitSelect';
import { useSubjectGroups } from '../../../shared/subject-groups/useSubjectGroups';
import { useKnowledgeBlocks } from '../../knowledge-blocks/hooks/useKnowledgeBlocks';
import type { CourseQuery, CourseStatus, CourseType } from '../api/courses';
import {
  COURSE_STATUS_LABELS,
  COURSE_TYPE_LABELS,
} from '../constants/courseLabels';

export const COURSE_SEARCH_DEBOUNCE_MS = 300;

interface CourseFiltersProps {
  value: CourseQuery;
  onChange: (filters: Partial<CourseQuery>) => void;
}

function options<T extends string>(labels: Record<T, string>) {
  return (Object.keys(labels) as T[]).map((key) => ({
    value: key,
    label: labels[key],
  }));
}

export function CourseFilters({ value, onChange }: CourseFiltersProps) {
  const [search, setSearch] = useState(value.q ?? '');
  const canEdit = useCan(PERMISSIONS.courseEdit);
  const canViewGroups = useCan(PERMISSIONS.subjectGroupView);
  const blocks = useKnowledgeBlocks();
  const { data: groups = [] } = useSubjectGroups(
    { facultyId: value.ownerFacultyId },
    canViewGroups,
  );
  const wanted = search.trim();
  useEffect(() => {
    if (wanted === (value.q ?? '')) return;
    const timer = setTimeout(
      () => onChange({ q: wanted || undefined }),
      COURSE_SEARCH_DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
  }, [wanted, value.q, onChange]);
  const statuses = canEdit
    ? COURSE_STATUS_LABELS
    : {
        ACTIVE: COURSE_STATUS_LABELS.ACTIVE,
        DISCONTINUED: COURSE_STATUS_LABELS.DISCONTINUED,
      };
  return (
    <FilterBar className="course-list-filters">
      <Input.Search
        allowClear
        placeholder="Tìm mã, tên học phần..."
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <OrgUnitSelect
        placeholder="Khoa phụ trách"
        popupMatchSelectWidth={false}
        types={['FACULTY']}
        style={{ width: 220 }}
        value={value.ownerFacultyId}
        onChange={(ownerFacultyId) =>
          onChange({
            ownerFacultyId: ownerFacultyId ?? undefined,
            ownerGroupId: undefined,
          })
        }
      />
      {canViewGroups && (
        <Select
          popupMatchSelectWidth={false}
          allowClear
          showSearch
          optionFilterProp="label"
          placeholder="Nhóm chuyên môn"
          aria-label="Nhóm chuyên môn"
          value={value.ownerGroupId}
          options={groups.map((group) => ({
            value: group.id,
            label: group.groupName,
          }))}
          onChange={(ownerGroupId?: string) => onChange({ ownerGroupId })}
        />
      )}
      <Select
        popupMatchSelectWidth={false}
        allowClear
        placeholder="Loại học phần"
        aria-label="Loại học phần"
        value={value.courseType}
        options={options<CourseType>(COURSE_TYPE_LABELS)}
        onChange={(courseType?: CourseType) => onChange({ courseType })}
      />
      <Select
        aria-label="Lọc theo khối kiến thức"
        placeholder="Khối kiến thức"
        popupMatchSelectWidth={false}
        allowClear
        loading={blocks.isFetching}
        notFoundContent={
          blocks.isError
            ? 'Không tải được khối kiến thức.'
            : 'Chưa có khối kiến thức.'
        }
        value={value.knowledgeBlockId}
        options={(blocks.data ?? []).map((b) => ({
          value: b.id,
          label: b.blockName,
        }))}
        onChange={(knowledgeBlockId?: string) => onChange({ knowledgeBlockId })}
      />
      <Select
        aria-label="Lọc học phần cốt lõi"
        placeholder="Học phần cốt lõi"
        popupMatchSelectWidth={false}
        allowClear
        value={value.isCore?.toString()}
        options={[
          { value: 'true', label: 'Cốt lõi' },
          { value: 'false', label: 'Không cốt lõi' },
        ]}
        onChange={(next?: string) =>
          onChange({ isCore: next === undefined ? undefined : next === 'true' })
        }
      />
      <Select
        popupMatchSelectWidth={false}
        allowClear
        placeholder="Trạng thái"
        aria-label="Trạng thái"
        value={value.status?.[0]}
        options={options<CourseStatus>(
          statuses as Record<CourseStatus, string>,
        )}
        onChange={(status?: CourseStatus) =>
          onChange({ status: status ? [status] : undefined })
        }
      />
    </FilterBar>
  );
}

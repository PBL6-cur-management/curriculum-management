import { useEffect, useState } from 'react';
import { Input, Select } from 'antd';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { useCan } from '../../../shared/auth/useCan';
import { FilterBar } from '../../../shared/design-system';
import { OrgUnitSelect } from '../../../shared/org-units/OrgUnitSelect';
import { useSubjectGroups } from '../../../shared/subject-groups/useSubjectGroups';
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
        placeholder="Tìm theo mã hoặc tên học phần"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <OrgUnitSelect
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
        value={value.courseType}
        options={options<CourseType>(COURSE_TYPE_LABELS)}
        onChange={(courseType?: CourseType) => onChange({ courseType })}
      />
      <Select
        popupMatchSelectWidth={false}
        allowClear
        placeholder="Trạng thái"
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

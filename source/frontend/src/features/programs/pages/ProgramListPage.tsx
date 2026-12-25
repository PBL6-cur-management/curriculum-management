import './ProgramListPage.css';
import { useEffect, useState } from 'react';
import {
  DatePicker,
  Flex,
  Input,
  Result,
  Select,
  Tooltip,
  Typography,
} from 'antd';
import dayjs from 'dayjs';
import type { TableColumnsType } from 'antd';
import { Link, generatePath } from 'react-router';
import { ROUTES } from '../../../routes';
import { DEFAULT_PAGE_SIZE } from '../../../shared/api/pagination';
import { useDebouncedValue } from '../../../shared/hooks/useDebouncedValue';
import { useUrlQuery } from '../../../shared/hooks/useUrlQuery';
import { OrgUnitSelect } from '../../../shared/org-units/OrgUnitSelect';
import type {
  DegreeLevel,
  ProgramQuery,
  ProgramStatus,
  ProgramSummary,
} from '../api/programs';
import { CohortLinks } from '../components/CohortLinks';
import { ProgramStatusTag } from '../components/ProgramStatusTag';
import {
  ALL_STATUSES_LABEL,
  DEGREE_LEVEL_LABELS,
  PROGRAM_COLUMN_LABELS,
  PROGRAM_FILTER_LABELS,
  PROGRAM_STATUS_LABELS,
} from '../constants/programLabels';
import { ReleasedVersionLinks } from '../components/ReleasedVersionLinks';
import { useMajorOptions, useProgramList } from '../hooks/usePrograms';
import {
  DataTable,
  FilterBar,
  PageHeader,
} from '../../../shared/design-system';
import { palette } from '../../../shared/design-system/tokens';

export const PROGRAM_SEARCH_DEBOUNCE_MS = 300;
const ALL_STATUSES = 'ALL';
const NO_DIRECTOR_LABEL = 'Chưa gán';

const levelOptions = (Object.keys(DEGREE_LEVEL_LABELS) as DegreeLevel[]).map(
  (value) => ({ value, label: DEGREE_LEVEL_LABELS[value] }),
);
const statusOptions = [
  { value: ALL_STATUSES, label: ALL_STATUSES_LABEL },
  ...(Object.keys(PROGRAM_STATUS_LABELS) as ProgramStatus[]).map((value) => ({
    value,
    label: PROGRAM_STATUS_LABELS[value],
  })),
];

type ProgramListQuery = Omit<ProgramQuery, 'status'> & {
  status?: ProgramStatus | 'ALL';
};
const INITIAL_QUERY: ProgramListQuery = {
  page: 1,
  pageSize: DEFAULT_PAGE_SIZE,
  status: 'ACTIVE',
};
const QUERY_KINDS = {
  page: 'number',
  pageSize: 'number',
  releaseYear: 'number',
  intakeYear: 'number',
} as const;
const FACULTY_UNIT_TYPES = ['FACULTY'] as const;
const YEAR_PICKER_FORMAT = 'YYYY';
const yearToPicker = (year?: number) =>
  year === undefined ? null : dayjs(`${year}-01-01`);

export function ProgramListPage() {
  // Filters and page live in the URL so the back link from a program returns here unchanged.
  const [query, setQuery] = useUrlQuery(INITIAL_QUERY, QUERY_KINDS);
  const page =
    query.page !== undefined &&
    Number.isSafeInteger(query.page) &&
    query.page >= 1
      ? query.page
      : 1;
  const filters = {
    facultyId: query.facultyId,
    majorId: query.majorId,
    degreeLevel: levelOptions.find(({ value }) => value === query.degreeLevel)
      ?.value,
    releaseYear: query.releaseYear,
    intakeYear: query.intakeYear,
    status: query.status === ALL_STATUSES ? undefined : query.status,
  };
  const [search, setSearch] = useState(query.q ?? '');
  const q = useDebouncedValue(search.trim(), PROGRAM_SEARCH_DEBOUNCE_MS);
  useEffect(() => {
    setQuery((current) =>
      (current.q ?? '') === q
        ? current
        : { ...current, q: q || undefined, page: 1 },
    );
  }, [q, setQuery]);
  const { data, isFetching, isError } = useProgramList({
    ...query,
    ...filters,
    page,
  });
  const { data: majorsPage } = useMajorOptions();
  const majorOptions = (majorsPage?.items ?? []).map((major) => ({
    value: major.id,
    label: `${major.majorCode} — ${major.majorName}`,
  }));
  const applyFilters = (next: typeof filters) =>
    setQuery((current) => ({ ...current, ...next, page: 1 }));
  const columns: TableColumnsType<ProgramSummary> = [
    {
      title: 'Chương trình',
      key: 'program',
      width: 200,
      ellipsis: { showTitle: false },
      render: (_value, row) => (
        <Link to={generatePath(ROUTES.programDetail, { programId: row.id })}>
          <Flex vertical style={{ minWidth: 0 }}>
            <Tooltip title={row.programName} trigger={['hover', 'focus']}>
              <Typography.Text
                strong
                ellipsis
                style={{ color: 'inherit', display: 'block', maxWidth: '100%' }}
              >
                {row.programName}
              </Typography.Text>
            </Tooltip>
            <Typography.Text
              type="secondary"
              style={{
                fontVariantNumeric: 'tabular-nums',
                overflowWrap: 'anywhere',
              }}
            >
              {row.programCode}
            </Typography.Text>
          </Flex>
        </Link>
      ),
    },
    {
      title: 'Ngành đào tạo',
      key: 'major-group',
      children: [
        {
          title: PROGRAM_COLUMN_LABELS.MAJOR_CODE,
          dataIndex: 'majorCode',
          width: 115,
          onCell: () => ({
            style: { whiteSpace: 'normal', overflowWrap: 'anywhere' },
          }),
          render: (code: string) => (
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>{code}</span>
          ),
        },
        {
          title: 'Tên ngành',
          dataIndex: 'majorName',
          width: 125,
          ellipsis: true,
        },
        {
          title: PROGRAM_FILTER_LABELS.DEGREE_LEVEL,
          dataIndex: 'degreeLevel',
          width: 75,
          render: (level: DegreeLevel) => (
            <span style={{ color: palette.slate600 }}>
              {DEGREE_LEVEL_LABELS[level]}
            </span>
          ),
        },
      ],
    },
    {
      title: 'Phiên bản',
      width: 155,
      render: (_value, row) => (
        <ReleasedVersionLinks
          programId={row.id}
          versions={row.releasedVersions}
        />
      ),
    },
    {
      title: PROGRAM_COLUMN_LABELS.COHORTS,
      width: 88,
      render: (_value, row) => (
        <CohortLinks programId={row.id} versions={row.releasedVersions} />
      ),
    },
    {
      title: 'Quản lý',
      key: 'management-group',
      children: [
        {
          title: 'Khoa',
          key: 'faculty',
          width: 135,
          ellipsis: true,
          render: (_value, row) => row.faculty.unitName,
        },
        {
          title: 'Giám đốc CTĐT',
          key: 'directors',
          width: 125,
          ellipsis: true,
          render: (_value, row) =>
            row.directors.length ? (
              row.directors.map((user) => user.fullName).join(', ')
            ) : (
              <Typography.Text type="warning">
                {NO_DIRECTOR_LABEL}
              </Typography.Text>
            ),
        },
      ],
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 140,
      render: (status: ProgramStatus, row) => (
        <ProgramStatusTag
          status={status}
          hasReleasedVersion={row.releasedVersions.length > 0}
        />
      ),
    },
  ];
  if (isError)
    return (
      <Result status="error" title="Không thể tải danh sách chương trình" />
    );
  return (
    <Flex vertical gap="middle">
      <PageHeader title="Chương trình đào tạo" />
      <FilterBar className="program-list-filters">
        <Input.Search
          allowClear
          placeholder="Tìm mã, tên CTĐT..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <OrgUnitSelect
          popupMatchSelectWidth={false}
          types={FACULTY_UNIT_TYPES}
          placeholder={PROGRAM_FILTER_LABELS.FACULTY}
          value={filters.facultyId}
          onChange={(facultyId) =>
            applyFilters({ ...filters, facultyId: facultyId ?? undefined })
          }
        />
        <Select
          popupMatchSelectWidth={false}
          allowClear
          showSearch={{ optionFilterProp: 'label' }}
          aria-label={PROGRAM_FILTER_LABELS.MAJOR}
          placeholder={PROGRAM_FILTER_LABELS.MAJOR}
          value={filters.majorId}
          options={majorOptions}
          onChange={(majorId?: string) => applyFilters({ ...filters, majorId })}
        />
        <Select
          popupMatchSelectWidth={false}
          allowClear
          aria-label={PROGRAM_FILTER_LABELS.DEGREE_LEVEL}
          placeholder={PROGRAM_FILTER_LABELS.DEGREE_LEVEL}
          value={filters.degreeLevel}
          options={levelOptions}
          onChange={(degreeLevel?: DegreeLevel) =>
            applyFilters({ ...filters, degreeLevel })
          }
        />
        <DatePicker
          picker="year"
          allowClear
          format={YEAR_PICKER_FORMAT}
          placeholder={PROGRAM_FILTER_LABELS.RELEASE_YEAR}
          aria-label={PROGRAM_FILTER_LABELS.RELEASE_YEAR}
          value={yearToPicker(filters.releaseYear)}
          onChange={(date) =>
            applyFilters({ ...filters, releaseYear: date?.year() })
          }
        />
        <DatePicker
          picker="year"
          allowClear
          format={YEAR_PICKER_FORMAT}
          placeholder={PROGRAM_FILTER_LABELS.INTAKE_YEAR}
          aria-label={PROGRAM_FILTER_LABELS.INTAKE_YEAR}
          value={yearToPicker(filters.intakeYear)}
          onChange={(date) =>
            applyFilters({ ...filters, intakeYear: date?.year() })
          }
        />
        <Select
          popupMatchSelectWidth={false}
          allowClear
          aria-label="Trạng thái"
          value={filters.status ?? ALL_STATUSES}
          options={statusOptions}
          onChange={(status?: ProgramStatus | typeof ALL_STATUSES) =>
            applyFilters({
              ...filters,
              status: status === ALL_STATUSES ? undefined : status,
            })
          }
        />
      </FilterBar>
      <DataTable<ProgramSummary>
        className="program-list-table"
        tableLayout="fixed"
        scroll={{ x: 1160 }}
        rowKey="id"
        columns={columns}
        dataSource={data?.items ?? []}
        total={data?.total ?? 0}
        page={page}
        pageSize={query.pageSize}
        loading={isFetching}
        emptyText="Không có chương trình khớp bộ lọc"
        onPageChange={(page, pageSize) =>
          setQuery((current) => ({ ...current, page, pageSize }))
        }
      />
    </Flex>
  );
}

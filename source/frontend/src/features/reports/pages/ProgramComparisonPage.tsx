import {
  Alert,
  Card,
  Flex,
  Select,
  Table,
  Tabs,
  Tag,
  Typography,
  type TableColumnsType,
} from 'antd';
import { useId, useState } from 'react';
import {
  EmptyState,
  FilterBar,
  PageHeader,
  SummaryStrip,
} from '../../../shared/design-system';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import { versionWithDecision } from '../../../shared/constants/versionLabels';
import { useProgram } from '../../programs/hooks/usePrograms';
import type { ComparisonCourse, ProgramComparison } from '../api/reports';
import { ReportProgramSelect } from '../components/VersionPicker';
import { DIFFERENCE_LABELS } from '../constants/reportLabels';
import { useProgramComparison } from '../hooks/useReports';

type Side = 'left' | 'right';

function sideColumns(side: Side): TableColumnsType<ComparisonCourse> {
  return [
    {
      title: 'HK',
      key: `${side}-semester`,
      width: 64,
      align: 'center',
      render: (_, row) => row[side]?.plannedSemester,
    },
    {
      title: 'TC',
      key: `${side}-credits`,
      width: 64,
      align: 'right',
      render: (_, row) => row[side]?.credits,
    },
    {
      title: 'Loại',
      key: `${side}-type`,
      width: 96,
      render: (_, row) =>
        row[side] ? (row[side].isElective ? 'Tự chọn' : 'Bắt buộc') : null,
    },
  ];
}

const COURSE_COLUMNS: TableColumnsType<ComparisonCourse> = [
  { title: 'Mã HP', dataIndex: 'courseCode', key: 'code', width: 112 },
  { title: 'Tên học phần', dataIndex: 'courseName', key: 'name' },
];

function exclusiveColumns(side: Side): TableColumnsType<ComparisonCourse> {
  return [...COURSE_COLUMNS, ...sideColumns(side)];
}

function ComparisonResult({ data }: { data: ProgramComparison }) {
  const leftVersion = data.left.versionNumber ?? '—';
  const rightVersion = data.right.versionNumber ?? '—';
  const leftName = `PB ${leftVersion}`;
  const rightName = `PB ${rightVersion}`;
  const sharedColumns: TableColumnsType<ComparisonCourse> = [
    ...COURSE_COLUMNS,
    {
      title: `Phiên bản ${leftVersion}`,
      key: 'left-group',
      children: sideColumns('left'),
    },
    {
      title: `Phiên bản ${rightVersion}`,
      key: 'right-group',
      children: sideColumns('right'),
    },
    {
      title: 'Khác nhau',
      key: 'differences',
      render: (_, row) =>
        row.differences.map((key) => (
          <Tag key={key} color="gold">
            {DIFFERENCE_LABELS[key] ?? key}
          </Tag>
        )),
    },
  ];
  const table = (
    rows: ComparisonCourse[],
    columns: TableColumnsType<ComparisonCourse>,
  ) => (
    <Table
      bordered
      rowKey="courseCode"
      size="small"
      columns={columns}
      dataSource={rows}
      pagination={rows.length > 50 ? { pageSize: 50 } : false}
      scroll={{ x: 'max-content' }}
      locale={{ emptyText: 'Không có học phần' }}
    />
  );
  return (
    <Flex vertical gap="middle">
      <SummaryStrip
        items={[
          { label: 'Học phần chung', value: data.summary.sharedCount },
          {
            label: `Tín chỉ chung (${leftName} / ${rightName})`,
            value: `${data.summary.sharedCreditsLeft} / ${data.summary.sharedCreditsRight}`,
          },
          { label: 'Cặp tương đương', value: data.summary.equivalentCount },
          { label: `Chỉ có ở ${leftName}`, value: data.summary.leftOnlyCount },
          {
            label: `Chỉ có ở ${rightName}`,
            value: data.summary.rightOnlyCount,
          },
        ]}
      />
      <Card>
        <Tabs
          items={[
            {
              key: 'shared',
              label: `Học phần chung (${data.shared.length})`,
              children: table(data.shared, sharedColumns),
            },
            {
              key: 'equivalent',
              label: `Tương đương (${data.equivalent.length})`,
              children: (
                <Table
                  scroll={{ x: 'max-content' }}
                  rowKey={(pair) =>
                    `${pair.left.courseCode}:${pair.right.courseCode}`
                  }
                  size="small"
                  dataSource={data.equivalent}
                  pagination={false}
                  locale={{ emptyText: 'Không có cặp tương đương' }}
                  columns={[
                    {
                      title: `HP ${leftName}`,
                      key: 'left',
                      render: (_, pair) =>
                        `${pair.left.courseCode} — ${pair.left.courseName}`,
                    },
                    {
                      title: `HP ${rightName}`,
                      key: 'right',
                      render: (_, pair) =>
                        `${pair.right.courseCode} — ${pair.right.courseName}`,
                    },
                  ]}
                />
              ),
            },
            {
              key: 'left',
              label: `Chỉ có ở ${leftName} (${data.leftOnly.length})`,
              children: table(data.leftOnly, exclusiveColumns('left')),
            },
            {
              key: 'right',
              label: `Chỉ có ở ${rightName} (${data.rightOnly.length})`,
              children: table(data.rightOnly, exclusiveColumns('right')),
            },
          ]}
        />
      </Card>
    </Flex>
  );
}

export default function ProgramComparisonPage() {
  const selectId = useId();
  const [programId, setProgramId] = useState('');
  const [picks, setPicks] = useState<Partial<Record<Side, string>>>({});
  const program = useProgram(programId);
  const versions = (program.data?.releasedVersions ?? []).toSorted((a, b) =>
    (b.versionNumber ?? '').localeCompare(a.versionNumber ?? '', 'vi', {
      numeric: true,
    }),
  );
  const left =
    versions.find((version) => version.id === picks.left) ??
    versions.find((version) => version.id !== picks.right);
  const rightOptions = versions.filter((version) => version.id !== left?.id);
  const right =
    rightOptions.find((version) => version.id === picks.right) ??
    rightOptions[0];
  const comparison = useProgramComparison(left?.id ?? '', right?.id ?? '');
  const options = versions.map((version) => ({
    value: version.id,
    label: `PB ${versionWithDecision(version)}`,
  }));

  return (
    <Flex vertical gap="middle">
      <PageHeader
        title="So sánh chương trình"
        subtitle="Đối chiếu học phần, tín chỉ và học kỳ giữa hai phiên bản đã ban hành của cùng một chương trình."
      />
      <FilterBar>
        <Flex vertical gap={4} style={{ flexBasis: 340 }}>
          <Typography.Text>Chương trình đào tạo</Typography.Text>
          <ReportProgramSelect
            label="Chương trình đào tạo"
            programId={programId}
            onChange={(chosen) => {
              if (chosen.id === programId) return;
              setProgramId(chosen.id);
              setPicks({});
            }}
          />
        </Flex>
        <Flex vertical gap={4} style={{ flexBasis: 220 }}>
          <Typography.Text>Phiên bản A</Typography.Text>
          <Select
            id={`${selectId}-left`}
            aria-label="Phiên bản A"
            placeholder="Chọn phiên bản"
            popupMatchSelectWidth={false}
            style={{ minWidth: 'min(220px, 100%)' }}
            loading={Boolean(programId) && program.isPending}
            disabled={versions.length === 0}
            value={left?.id}
            options={options.map((option) => ({
              ...option,
              disabled: option.value === right?.id,
            }))}
            onChange={(id) => setPicks({ left: id, right: right?.id })}
          />
        </Flex>
        <Flex vertical gap={4} style={{ flexBasis: 220 }}>
          <Typography.Text>Phiên bản B</Typography.Text>
          <Select
            id={`${selectId}-right`}
            aria-label="Phiên bản B"
            placeholder="Chọn phiên bản"
            popupMatchSelectWidth={false}
            style={{ minWidth: 'min(220px, 100%)' }}
            loading={Boolean(programId) && program.isPending}
            disabled={versions.length < 2}
            value={right?.id}
            options={options.map((option) => ({
              ...option,
              disabled: option.value === left?.id,
            }))}
            onChange={(id) => setPicks({ left: left?.id, right: id })}
          />
        </Flex>
      </FilterBar>
      {program.isError && (
        <Alert
          type="error"
          showIcon
          title={errorMessage(program.error, 'Không tải được các phiên bản.')}
        />
      )}
      {comparison.isError && (
        <Alert
          type="error"
          showIcon
          title={errorMessage(comparison.error, 'Không so sánh được.')}
        />
      )}
      {!programId && (
        <EmptyState description="Chọn chương trình đào tạo để so sánh phiên bản." />
      )}
      {program.data && versions.length < 2 && (
        <Alert
          type="info"
          showIcon
          title={
            versions.length === 1
              ? 'Chương trình này hiện chỉ có 1 phiên bản đã ban hành, chưa thể so sánh.'
              : 'Chương trình này chưa có phiên bản đã ban hành.'
          }
        />
      )}
      {comparison.isLoading && <Card loading />}
      {comparison.data && <ComparisonResult data={comparison.data} />}
    </Flex>
  );
}

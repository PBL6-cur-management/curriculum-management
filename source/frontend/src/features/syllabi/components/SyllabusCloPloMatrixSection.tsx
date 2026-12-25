import {
  Alert,
  Button,
  Flex,
  Select,
  Spin,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { TableColumnsType } from 'antd';
import { useState } from 'react';
import { generatePath, Link } from 'react-router';
import { ROUTES } from '../../../routes';
import { ApiError } from '../../../shared/api/client';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { useCan } from '../../../shared/auth/useCan';
import type { CourseUsage, Syllabus } from '../api/syllabi';
import { useSyllabusCloPloMatrix } from '../hooks/useSyllabusCloPloMatrix';
import { SectionEmptyState } from './SectionEmptyState';

interface SyllabusCloPloMatrixSectionProps {
  syllabus: Syllabus;
  programsUsing: CourseUsage[];
}

interface MatrixRow {
  key: string;
  cloId?: string;
  label: string;
  description?: string;
}

function programKey(program: CourseUsage) {
  return program.curriculumItemId ?? program.versionId ?? program.programId;
}

function programLabel(program: CourseUsage) {
  return `${program.programCode} — ${program.programName}${program.versionLabel ? ` (${program.versionLabel})` : ''}`;
}

function programOptions(programs: CourseUsage[]) {
  const counts = new Map<string, number>();
  const options = programs.map((program) => {
    const label = programLabel(program);
    const position = (counts.get(label) ?? 0) + 1;
    counts.set(label, position);
    return { program, label, position };
  });
  return options.map(({ program, label, position }) => {
    const value = programKey(program);
    if (counts.get(label) === 1) return { value, label, title: label };

    const detail = `Học kỳ ${program.plannedSemester} · Dòng ${position}`;
    return {
      value,
      title: `${detail} · ${label}`,
      label: (
        <>
          <span>{detail} · </span>
          {label}
        </>
      ),
    };
  });
}

export function SyllabusCloPloMatrixSection({
  syllabus,
  programsUsing,
}: SyllabusCloPloMatrixSectionProps) {
  const canViewOutcomes = useCan(PERMISSIONS.outcomeView);
  const programs = [
    ...new Map(
      programsUsing.map((program) => [programKey(program), program]),
    ).values(),
  ];
  const [selectedKey, setSelectedKey] = useState<string>();
  const selected =
    programs.find((program) => programKey(program) === selectedKey) ??
    programs[0];
  const { item, course, enabled } = useSyllabusCloPloMatrix(
    selected?.curriculumItemId,
    selected?.versionId,
  );

  if (!selected) {
    return (
      <SectionEmptyState description="Học phần chưa gắn vào chương trình đào tạo nào có ma trận CLO–PLO." />
    );
  }

  const unavailable = [item.error, course.error].some(
    (error) => error instanceof ApiError && [403, 404].includes(error.status),
  );
  const plos = course.data?.plos ?? [];
  const cells =
    course.data?.rows.find((row) => row.itemId === selected.curriculumItemId)
      ?.cells ?? [];
  const clos = syllabus.clos ?? item.data?.clos ?? [];
  const links = item.data?.links ?? [];
  const hasMatchingLinks = links.some(
    (link) =>
      clos.some((clo) => clo.id === link.cloId) &&
      plos.some((plo) => plo.id === link.ploId),
  );
  const rows: MatrixRow[] = [
    { key: 'course', label: 'Đóng góp của Học phần' },
    ...clos.map((clo) => ({
      key: `clo:${clo.id}`,
      cloId: clo.id,
      label: clo.cloCode,
      description: clo.description,
    })),
  ];
  const columns: TableColumnsType<MatrixRow> = [
    {
      title: 'PLO',
      key: 'label',
      fixed: 'left',
      width: 190,
      render: (_, row) => (
        <Tooltip title={row.description}>
          <Typography.Text strong>{row.label}</Typography.Text>
        </Tooltip>
      ),
    },
    ...plos.map((plo): TableColumnsType<MatrixRow>[number] => ({
      key: plo.id,
      title: <Tooltip title={plo.description}>{plo.ploCode}</Tooltip>,
      align: 'center',
      width: 100,
      render: (_, row) => {
        if (row.key === 'course') {
          const cell = cells.find((entry) => entry.ploId === plo.id);
          return cell ? (
            <Tag color="blue">{cell.contributionLevel?.trim() || '✓'}</Tag>
          ) : (
            '—'
          );
        }
        return links.some(
          (link) => link.cloId === row.cloId && link.ploId === plo.id,
        ) ? (
          <Tag color="green">✓</Tag>
        ) : (
          '—'
        );
      },
    })),
  ];

  return (
    <Flex vertical gap="small">
      <Flex justify="space-between" align="center" wrap gap="small">
        <Flex align="center" wrap gap="small">
          <Typography.Text>
            Chương trình đào tạo ({programs.length}):
          </Typography.Text>
          <Select
            aria-label="Chương trình đào tạo cho ma trận CLO–PLO"
            showSearch={{ optionFilterProp: 'title' }}
            style={{ width: '100%', maxWidth: 540 }}
            value={programKey(selected)}
            onChange={setSelectedKey}
            options={programOptions(programs)}
          />
        </Flex>
        {enabled && !unavailable && selected.versionId && canViewOutcomes && (
          <Link
            to={generatePath(ROUTES.cloPloMatrix, {
              programId: selected.programId,
              versionId: selected.versionId,
            })}
          >
            Mở ma trận CLO–PLO
          </Link>
        )}
      </Flex>
      {!enabled || unavailable ? (
        <SectionEmptyState description="Không có quyền xem chi tiết ma trận của CTĐT này hoặc chưa cấu hình PLO." />
      ) : item.isError || course.isError ? (
        <Alert
          type="error"
          showIcon
          title="Không tải được ma trận CLO–PLO của CTĐT này."
          action={
            <Button
              size="small"
              onClick={() => {
                if (item.isError) void item.refetch();
                if (course.isError) void course.refetch();
              }}
            >
              Thử lại
            </Button>
          }
        />
      ) : item.isPending || course.isPending ? (
        <Spin />
      ) : plos.length === 0 ? (
        <SectionEmptyState description="CTĐT này chưa khai báo danh sách PLO." />
      ) : (
        <>
          {clos.length > 0 && !hasMatchingLinks && (
            <Typography.Text type="secondary">
              Chưa có liên kết CLO–PLO khớp với phiên bản đề cương đang xem.
            </Typography.Text>
          )}
          <Table<MatrixRow>
            bordered
            size="small"
            rowKey="key"
            pagination={false}
            columns={columns}
            dataSource={rows}
            scroll={{ x: 190 + plos.length * 100 }}
          />
        </>
      )}
    </Flex>
  );
}

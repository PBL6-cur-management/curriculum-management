import { Flex, Select, Spin, Table, Tag, Tooltip, Typography } from 'antd';
import type { TableColumnsType } from 'antd';
import { useState } from 'react';
import { generatePath, Link } from 'react-router';
import { ROUTES } from '../../../routes';
import type { CourseUsage, Syllabus } from '../api/syllabi';
import { useSyllabusCloPloMatrix } from '../hooks/useSyllabusCloPloMatrix';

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

export function SyllabusCloPloMatrixSection({
  syllabus,
  programsUsing,
}: SyllabusCloPloMatrixSectionProps) {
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
      <Typography.Text type="secondary">
        Học phần chưa gắn vào chương trình đào tạo nào có ma trận CLO–PLO.
      </Typography.Text>
    );
  }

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
            showSearch
            optionFilterProp="label"
            style={{ width: '100%', maxWidth: 540 }}
            value={programKey(selected)}
            onChange={setSelectedKey}
            options={programs.map((program) => ({
              value: programKey(program),
              label: `${program.programCode} — ${program.programName}${program.versionLabel ? ` (${program.versionLabel})` : ''}`,
            }))}
          />
        </Flex>
        <Link
          to={
            selected.versionId
              ? generatePath(ROUTES.cloPloMatrix, {
                  programId: selected.programId,
                  versionId: selected.versionId,
                })
              : generatePath(ROUTES.programDetail, {
                  programId: selected.programId,
                })
          }
        >
          Mở ma trận CLO–PLO
        </Link>
      </Flex>
      {!enabled || item.isError || course.isError ? (
        <Typography.Text type="secondary">
          Không có quyền xem chi tiết ma trận của CTĐT này hoặc chưa cấu hình
          PLO.
        </Typography.Text>
      ) : item.isPending || course.isPending ? (
        <Spin />
      ) : plos.length === 0 ? (
        <Typography.Text type="secondary">
          CTĐT này chưa khai báo danh sách PLO.
        </Typography.Text>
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

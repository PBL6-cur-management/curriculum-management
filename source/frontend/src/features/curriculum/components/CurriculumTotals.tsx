import {
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  InfoCircleOutlined,
} from '@ant-design/icons';
import { Card, Col, Flex, Row, Table, Tag, Tooltip, Typography } from 'antd';
import type { TableColumnsType } from 'antd';
import { useMemo, type ReactNode } from 'react';
import { palette, radius } from '../../../shared/design-system/tokens';
import type {
  BlockTotal,
  CreditBreakdown,
  Curriculum,
  CurriculumItem,
  SemesterTotal,
} from '../api/curriculum';
import { NO_BLOCK_LABEL } from '../constants/curriculumLabels';

interface CurriculumTotalsProps {
  curriculum: Curriculum;
  // When a block is filtered, its total is the one worth reading.
  highlightedBlock?: string | null;
  // When filtered by common frame or a track, recompute semester/block breakdowns for that scope.
  scopedItems?: CurriculumItem[];
  scopeLabel?: string;
}

export interface AllTracksSummary {
  trackCount: number;
  common: CreditBreakdown;
  minTotal: string;
  maxTotal: string;
  mismatchCount: number;
}

const SEMESTER_COLUMNS: TableColumnsType<SemesterTotal> = [
  { title: 'Học kỳ', dataIndex: 'semester' },
  { title: 'Số HP', dataIndex: 'itemCount', align: 'right' },
  { title: 'Bắt buộc', dataIndex: 'compulsoryCredits', align: 'right' },
  { title: 'Tự chọn', dataIndex: 'electiveCredits', align: 'right' },
  { title: 'Tổng TC', dataIndex: 'totalCredits', align: 'right' },
];

function toCents(value: string): number {
  const num = Number(value);
  return Number.isFinite(num) ? Math.round(num * 100) : 0;
}

function formatCents(cents: number): string {
  const whole = Math.trunc(cents / 100);
  const frac = Math.abs(cents % 100);
  if (frac === 0) return String(whole);
  const padded = String(frac).padStart(2, '0').replace(/0+$/, '');
  return `${whole}.${padded}`;
}

function computeScopedTotals(
  items: readonly CurriculumItem[],
  semesterCount: number,
): { semesters: SemesterTotal[]; blocks: BlockTotal[] } {
  const semesters: SemesterTotal[] = Array.from(
    { length: semesterCount },
    (_, index) => {
      const semester = index + 1;
      const rows = items.filter((item) => item.plannedSemester === semester);
      let compulsory = 0;
      let elective = 0;
      for (const row of rows) {
        const c = toCents(row.course.credits);
        if (row.isElective) elective += c;
        else compulsory += c;
      }
      return {
        semester,
        itemCount: rows.length,
        compulsoryCredits: formatCents(compulsory),
        electiveCredits: formatCents(elective),
        totalCredits: formatCents(compulsory + elective),
      };
    },
  );

  const blockMap = new Map<
    string | null,
    { blockName: string | null; itemCount: number; totalCents: number }
  >();
  for (const item of items) {
    const key = item.blockSymbol ?? null;
    const entry = blockMap.get(key) ?? {
      blockName: item.blockName ?? null,
      itemCount: 0,
      totalCents: 0,
    };
    entry.itemCount += 1;
    entry.totalCents += toCents(item.course.credits);
    if (!entry.blockName && item.blockName) entry.blockName = item.blockName;
    blockMap.set(key, entry);
  }
  const blocks: BlockTotal[] = [...blockMap.entries()]
    .sort(([a], [b]) => (a ?? '').localeCompare(b ?? '', 'vi'))
    .map(([symbol, entry]) => ({
      symbol,
      blockName: entry.blockName,
      itemCount: entry.itemCount,
      totalCredits: formatCents(entry.totalCents),
    }));

  return { semesters, blocks };
}

export function ProgramCreditsLine({
  credits,
  trackCode,
  label,
  showDeclared = true,
  allTracksSummary,
  semesterCount,
  action,
  inline = false,
}: {
  credits: Curriculum['programCredits'];
  trackCode?: string;
  label?: string;
  showDeclared?: boolean;
  allTracksSummary?: AllTracksSummary;
  semesterCount?: number;
  action?: ReactNode;
  inline?: boolean;
}) {
  const { computed, declared, mismatch } = credits;
  const heading = label ?? (trackCode ? `Khung chung + ${trackCode}` : undefined);

  const content = allTracksSummary ? (
    <Flex wrap align="center" gap={12} className="tabular">
      <Typography.Text strong>
        Toàn CTĐT ({allTracksSummary.trackCount} định hướng)
      </Typography.Text>
      <Flex wrap align="center" gap={10}>
        <Typography.Text style={{ fontSize: 14 }}>
          <Typography.Text type="secondary">Khung chung: </Typography.Text>
          <Typography.Text strong>
            {allTracksSummary.common.total} TC
          </Typography.Text>
          <Typography.Text type="secondary">
            {' '}
            (BB {allTracksSummary.common.compulsory} · TC{' '}
            {allTracksSummary.common.elective})
          </Typography.Text>
        </Typography.Text>
        <Typography.Text
          type="secondary"
          aria-hidden="true"
          style={{ fontSize: 14 }}
        >
          ·
        </Typography.Text>
        <Typography.Text style={{ fontSize: 14 }}>
          <Typography.Text type="secondary">Mỗi định hướng: </Typography.Text>
          <Typography.Text strong>
            {allTracksSummary.minTotal === allTracksSummary.maxTotal
              ? `${allTracksSummary.minTotal} TC`
              : `${allTracksSummary.minTotal}–${allTracksSummary.maxTotal} TC`}
          </Typography.Text>
        </Typography.Text>
        {semesterCount !== undefined && (
          <>
            <Typography.Text
              type="secondary"
              aria-hidden="true"
              style={{ fontSize: 14 }}
            >
              ·
            </Typography.Text>
            <Typography.Text style={{ fontSize: 14 }}>
              <Typography.Text type="secondary">Số HK: </Typography.Text>
              <Typography.Text strong>{semesterCount}</Typography.Text>
            </Typography.Text>
          </>
        )}
      </Flex>
      <Flex align="center" gap={6}>
        {allTracksSummary.mismatchCount > 0 ? (
          <Tag
            color="warning"
            icon={<ExclamationCircleOutlined />}
            style={{ marginInlineEnd: 0 }}
          >
            Lệch khai báo ({allTracksSummary.mismatchCount} ĐH)
          </Tag>
        ) : (
          <Tag
            color="success"
            icon={<CheckCircleOutlined />}
            style={{ marginInlineEnd: 0 }}
          >
            Khớp khai báo
          </Tag>
        )}
        <Tooltip title="Mỗi định hướng chuyên sâu được tính và đối chiếu độc lập (Khung chung + riêng định hướng). Chọn từng định hướng bên dưới để xem chi tiết.">
          <InfoCircleOutlined
            aria-label="Giải thích cách tính tín chỉ"
            style={{ color: palette.slate400, fontSize: 14, cursor: 'help' }}
          />
        </Tooltip>
        {action}
      </Flex>
    </Flex>
  ) : (
    <Flex wrap align="center" gap={12} className="tabular">
      {heading && <Typography.Text strong>{heading}</Typography.Text>}
      <Flex wrap align="center" gap={10}>
        <Typography.Text style={{ fontSize: 14 }}>
          <Typography.Text type="secondary">Tổng TC: </Typography.Text>
          <Typography.Text strong>
            {showDeclared
              ? `${computed.total} / ${declared.total}`
              : computed.total}
          </Typography.Text>
        </Typography.Text>
        <Typography.Text
          type="secondary"
          aria-hidden="true"
          style={{ fontSize: 14 }}
        >
          ·
        </Typography.Text>
        <Typography.Text style={{ fontSize: 14 }}>
          <Typography.Text type="secondary">Bắt buộc: </Typography.Text>
          <Typography.Text strong>
            {showDeclared
              ? `${computed.compulsory} / ${declared.compulsory}`
              : computed.compulsory}
          </Typography.Text>
        </Typography.Text>
        <Typography.Text
          type="secondary"
          aria-hidden="true"
          style={{ fontSize: 14 }}
        >
          ·
        </Typography.Text>
        <Typography.Text style={{ fontSize: 14 }}>
          <Typography.Text type="secondary">Tự chọn: </Typography.Text>
          <Typography.Text strong>
            {showDeclared
              ? `${computed.elective} / ${declared.elective}`
              : computed.elective}
          </Typography.Text>
        </Typography.Text>
        {semesterCount !== undefined && (
          <>
            <Typography.Text
              type="secondary"
              aria-hidden="true"
              style={{ fontSize: 14 }}
            >
              ·
            </Typography.Text>
            <Typography.Text style={{ fontSize: 14 }}>
              <Typography.Text type="secondary">Số HK: </Typography.Text>
              <Typography.Text strong>{semesterCount}</Typography.Text>
            </Typography.Text>
          </>
        )}
      </Flex>
      <Flex align="center" gap={6}>
        {showDeclared &&
          (mismatch ? (
            <Tag
              color="warning"
              icon={<ExclamationCircleOutlined />}
              style={{ marginInlineEnd: 0 }}
            >
              Lệch khai báo
            </Tag>
          ) : (
            <Tag
              color="success"
              icon={<CheckCircleOutlined />}
              style={{ marginInlineEnd: 0 }}
            >
              Khớp khai báo
            </Tag>
          ))}
        <Tooltip
          title={
            showDeclared
              ? 'Tổng tín chỉ tính từ khung / khai báo (nhóm tự chọn tính theo mức tối thiểu)'
              : 'Tổng tín chỉ tính từ các học phần và nhóm tự chọn trong phạm vi đang chọn'
          }
        >
          <InfoCircleOutlined
            aria-label="Giải thích cách tính tín chỉ"
            style={{ color: palette.slate400, fontSize: 14, cursor: 'help' }}
          />
        </Tooltip>
        {action}
      </Flex>
    </Flex>
  );
  if (inline) return content;
  return (
    <Flex
      wrap
      align="center"
      justify="space-between"
      gap={12}
      style={{
        background: palette.white,
        border: `1px solid ${palette.slate200}`,
        borderRadius: radius.md,
        padding: '8px 14px',
      }}
    >
      {content}
    </Flex>
  );
}

// Totals come from the server when viewing all rows; when scoped to common core or a single track,
// compute matching per-semester and per-block breakdowns so tracks do not double-count.
export function CurriculumTotals({
  curriculum,
  highlightedBlock,
  scopedItems,
  scopeLabel,
}: CurriculumTotalsProps) {
  const scoped = useMemo(
    () =>
      scopedItems
        ? computeScopedTotals(scopedItems, curriculum.version.semesterCount)
        : null,
    [scopedItems, curriculum.version.semesterCount],
  );
  const semesters = scoped ? scoped.semesters : curriculum.semesters;
  const blocks = scoped ? scoped.blocks : curriculum.blocks;

  const blockColumns: TableColumnsType<BlockTotal> = [
    {
      title: 'Khối kiến thức',
      render: (_value, block) => (
        <span title={block.blockName ?? undefined}>
          {block.symbol ?? NO_BLOCK_LABEL}
          {block.blockName ? ` — ${block.blockName}` : ''}
        </span>
      ),
    },
    { title: 'Số HP', dataIndex: 'itemCount', align: 'right' },
    { title: 'Tổng TC', dataIndex: 'totalCredits', align: 'right' },
  ];
  return (
    <Row gutter={[16, 16]}>
      <Col xs={24} lg={14}>
        <Card
          size="small"
          title={
            scopeLabel
              ? `Tín chỉ theo học kỳ (${scopeLabel})`
              : 'Tín chỉ theo học kỳ'
          }
        >
          <Table<SemesterTotal>
            size="small"
            rowKey="semester"
            pagination={false}
            columns={SEMESTER_COLUMNS}
            dataSource={semesters}
          />
        </Card>
      </Col>
      <Col xs={24} lg={10}>
        <Card
          size="small"
          title={
            scopeLabel
              ? `Tín chỉ theo khối kiến thức (${scopeLabel})`
              : 'Tín chỉ theo khối kiến thức'
          }
        >
          <Table<BlockTotal>
            size="small"
            rowKey={(block) => block.symbol ?? '\u0000none'}
            pagination={false}
            columns={blockColumns}
            dataSource={blocks}
            rowClassName={(block) =>
              highlightedBlock !== undefined &&
              block.symbol === highlightedBlock
                ? 'ant-table-row-selected'
                : ''
            }
          />
        </Card>
      </Col>
    </Row>
  );
}

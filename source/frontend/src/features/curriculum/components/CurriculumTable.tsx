import { CheckOutlined } from '@ant-design/icons';
import { closestCenter, DndContext } from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { Flex, Space, Table, Tag, Tooltip } from 'antd';
import type { TableColumnsType } from 'antd';
import type { CSSProperties } from 'react';
import { generatePath, Link } from 'react-router';
import { ROUTES } from '../../../routes';
import {
  DragHandle,
  SortableRow,
} from '../../../shared/components/SortableRow';
import type { Curriculum, CurriculumItem } from '../api/curriculum';
import {
  ELECTIVE_KIND_LABELS,
  HT_DA_LABEL,
  NO_SYLLABUS_TAG,
  TQ_DA_LABEL,
} from '../constants/curriculumLabels';
import { useSemesterReorder } from '../hooks/useSemesterReorder';
import { curriculumSyllabusTo } from '../utils/syllabusLink';
import { CurriculumItemActions } from './CurriculumItemActions';
import { itemElementId } from './CurriculumWarningsPanel';
import { RequisiteTags } from './RequisiteTags';

interface CurriculumTableProps {
  curriculum: Curriculum;
  items: CurriculumItem[];
  // Drag is off while a filter hides rows, or when the caller may not reorder.
  sortable: boolean;
  onEdit: (item: CurriculumItem) => void;
  onRequisites: (item: CurriculumItem) => void;
  // Row to highlight, from the consistency result's `focus` parameter.
  focusId?: string | null;
  selectedItemIds?: string[];
  onSelectItems?: (ids: string[]) => void;
}

const flag = (on: boolean) => (on ? <CheckOutlined aria-label="Có" /> : null);

const WRAPPING_TAG_STYLE: CSSProperties = {
  maxWidth: '100%',
  whiteSpace: 'normal',
  overflowWrap: 'anywhere',
  height: 'auto',
  marginInlineEnd: 0,
  lineHeight: 1.35,
};

export function CurriculumTable({
  curriculum,
  items,
  sortable,
  onEdit,
  onRequisites,
  focusId,
  selectedItemIds,
  onSelectItems,
}: CurriculumTableProps) {
  const { sensors, onDragEnd, isSaving } = useSemesterReorder(curriculum);
  const columns: TableColumnsType<CurriculumItem> = [
    ...(sortable
      ? [{ key: 'drag', width: 40, render: () => <DragHandle /> }]
      : []),
    {
      title: 'TT',
      dataIndex: 'displayOrder',
      width: 42,
      align: 'center',
      className: 'ctdt-compact-num-col',
    },
    {
      title: 'Mã HP',
      width: 78,
      render: (_value, item) => (
        <Link
          to={generatePath(ROUTES.courseDetail, { courseId: item.course.id })}
          style={{ overflowWrap: 'anywhere', whiteSpace: 'normal' }}
        >
          {item.course.courseCode}
        </Link>
      ),
    },
    {
      title: 'Tên học phần',
      width: 190,
      render: (_value, item) => (
        <Space
          size={4}
          wrap
          style={{ overflowWrap: 'anywhere', whiteSpace: 'normal' }}
        >
          <span style={{ overflowWrap: 'anywhere' }}>
            {item.course.courseName}
          </span>
          {!item.hasSyllabus && <Tag color="warning">{NO_SYLLABUS_TAG}</Tag>}
        </Space>
      ),
    },
    {
      title: 'TC',
      width: 44,
      align: 'right',
      render: (_value, item) => item.course.credits,
    },
    { title: 'HK', dataIndex: 'plannedSemester', width: 44, align: 'center' },
    {
      title: 'Khối kiến thức',
      width: 160,
      ellipsis: true,
      render: (_value, item) =>
        (item.blockName || item.blockSymbol) && (
          <Tooltip title={item.blockName ?? item.blockSymbol ?? undefined}>
            <span>{item.blockName ?? item.blockSymbol}</span>
          </Tooltip>
        ),
    },
    {
      title: 'Loại',
      width: 108,
      render: (_value, item) => (
        <Flex wrap gap={4} style={{ minWidth: 0, maxWidth: '100%' }}>
          <span>
            {item.isElective
              ? ELECTIVE_KIND_LABELS.elective
              : ELECTIVE_KIND_LABELS.compulsory}
          </span>
          {item.electiveGroup && (
            <Tag style={WRAPPING_TAG_STYLE}>{item.electiveGroup.groupCode}</Tag>
          )}
          {item.track && (
            <Tooltip title={item.track.trackName}>
              <Tag color="geekblue" style={WRAPPING_TAG_STYLE}>
                {item.track.trackCode}
              </Tag>
            </Tooltip>
          )}
        </Flex>
      ),
    },
    {
      title: 'Điều kiện ĐA',
      key: 'da-conditions',
      children: [
        {
          title: (
            <Tooltip title="Học trước Đồ án tốt nghiệp">
              <span>{HT_DA_LABEL}</span>
            </Tooltip>
          ),
          key: 'htDa',
          width: 54,
          align: 'center',
          render: (_value, item) => flag(item.htDa),
        },
        {
          title: (
            <Tooltip title="Tiên quyết Đồ án tốt nghiệp">
              <span>{TQ_DA_LABEL}</span>
            </Tooltip>
          ),
          key: 'tqDa',
          width: 54,
          align: 'center',
          render: (_value, item) => flag(item.tqDa),
        },
      ],
    },
    {
      title: 'Điểm tối thiểu',
      key: 'min-scores',
      children: [
        {
          title: (
            <Tooltip title="Điểm tối thiểu để đạt điều kiện học phần">
              <span>Học</span>
            </Tooltip>
          ),
          key: 'minStudiedScore',
          width: 54,
          align: 'right',
          render: (_value, item) => item.minStudiedScore,
        },
        {
          title: (
            <Tooltip title="Điểm tối thiểu để xét chuyển đổi / tương đương">
              <span>Chuyển</span>
            </Tooltip>
          ),
          key: 'minTransferScore',
          width: 76,
          align: 'right',
          render: (_value, item) => item.minTransferScore,
        },
      ],
    },
    {
      title: 'Điều kiện',
      width: 196,
      render: (_value, item) => <RequisiteTags item={item} />,
    },
    { title: 'Ghi chú', dataIndex: 'note', width: 135, ellipsis: true },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 66,
      align: 'center',
      render: (_value, item) => (
        <CurriculumItemActions
          versionId={curriculum.version.id}
          item={item}
          syllabusTo={curriculumSyllabusTo(item.course.id, curriculum.version)}
          onEdit={onEdit}
          onRequisites={onRequisites}
        />
      ),
    },
  ];
  const table = (
    <Table<CurriculumItem>
      size="small"
      tableLayout="fixed"
      rowKey="id"
      pagination={false}
      loading={isSaving}
      columns={columns}
      rowSelection={
        onSelectItems
          ? {
              selectedRowKeys: selectedItemIds ?? [],
              onChange: (keys) => onSelectItems(keys.map(String)),
            }
          : undefined
      }
      dataSource={items}
      scroll={{ x: 1380 }}
      components={sortable ? { body: { row: SortableRow } } : undefined}
      rowClassName={(item) =>
        item.id === focusId ? 'ant-table-row-selected' : ''
      }
      onRow={(item) => ({ id: itemElementId(item.id) })}
    />
  );
  if (!sortable) return table;
  // One context for the whole table: a drop onto a row of another semester is ignored by the reorder hook.
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
    >
      <SortableContext
        items={items.map((item) => item.id)}
        strategy={verticalListSortingStrategy}
      >
        {table}
      </SortableContext>
    </DndContext>
  );
}

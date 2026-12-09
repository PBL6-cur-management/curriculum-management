import { CheckOutlined } from '@ant-design/icons';
import { closestCenter, DndContext } from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { Space, Table, Tag, Tooltip } from 'antd';
import type { TableColumnsType } from 'antd';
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
import { CurriculumItemActions } from './CurriculumItemActions';
import { itemElementId } from './CurriculumWarningsPanel';
import { RequisiteTags } from './RequisiteTags';
import { EligibilityStatus } from '../../../shared/registration-eligibility/EligibilityStatus';
import type { EligibilityByItemId } from '../../../shared/registration-eligibility/eligibilityLabels';
import { VERSION_ID_PARAM } from '../../../shared/releases/versionParams';
import { ELIGIBILITY_COLUMN_TITLE } from '../constants/curriculumLabels';

interface CurriculumTableProps {
  studentMode?: boolean;
  eligibilityByItemId?: EligibilityByItemId;
  onShowEligibility?: (itemId: string) => void;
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

export function CurriculumTable({
  curriculum,
  items,
  sortable,
  onEdit,
  onRequisites,
  focusId,
  studentMode = false,
  eligibilityByItemId,
  onShowEligibility,
  selectedItemIds,
  onSelectItems,
}: CurriculumTableProps) {
  const { sensors, onDragEnd, isSaving } = useSemesterReorder(curriculum);
  const columns: TableColumnsType<CurriculumItem> = [
    ...(studentMode
      ? [
          {
            title: ELIGIBILITY_COLUMN_TITLE,
            key: 'eligibility',
            width: 124,
            render: (_value: unknown, item: CurriculumItem) => {
              const answer = eligibilityByItemId?.get(item.id);
              return answer ? (
                <EligibilityStatus
                  item={answer}
                  onShowReasons={() => onShowEligibility?.(item.id)}
                />
              ) : (
                <span>Chưa có kết quả; hãy tính lại.</span>
              );
            },
          },
        ]
      : []),
    ...(sortable
      ? [{ key: 'drag', width: 40, render: () => <DragHandle /> }]
      : []),
    { title: 'TT', dataIndex: 'displayOrder', width: 42 },
    {
      title: 'Mã HP',
      width: 78,
      render: (_value, item) => (
        <Link
          to={generatePath(ROUTES.courseDetail, { courseId: item.course.id })}
        >
          {item.course.courseCode}
        </Link>
      ),
    },
    {
      title: 'Tên học phần',
      width: 190,
      render: (_value, item) => (
        <Space size={4} wrap>
          {item.course.courseName}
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
        <Space size={4} wrap>
          <span>
            {item.isElective
              ? ELECTIVE_KIND_LABELS.elective
              : ELECTIVE_KIND_LABELS.compulsory}
          </span>
          {item.electiveGroup && <Tag>{item.electiveGroup.groupCode}</Tag>}
          {item.track && (
            <Tooltip title={item.track.trackName}>
              <Tag color="geekblue">{item.track.trackCode}</Tag>
            </Tooltip>
          )}
        </Space>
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
          title: 'Học',
          key: 'minStudiedScore',
          width: 54,
          align: 'right',
          render: (_value, item) => item.minStudiedScore,
        },
        {
          title: 'Chuyển',
          key: 'minTransferScore',
          width: 76,
          align: 'right',
          render: (_value, item) => item.minTransferScore,
        },
      ],
    },
    {
      title: 'Điều kiện',
      width: 112,
      render: (_value, item) => <RequisiteTags item={item} />,
    },
    { title: 'Ghi chú', dataIndex: 'note', width: 92, ellipsis: true },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 66,
      align: 'center',
      render: (_value, item) => (
        <CurriculumItemActions
          versionId={curriculum.version.id}
          item={item}
          syllabusTo={`${generatePath(ROUTES.syllabus, { courseId: item.course.id })}${studentMode ? `?${new URLSearchParams({ [VERSION_ID_PARAM]: curriculum.version.id })}` : ''}`}
          studentMode={studentMode}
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
      scroll={{ x: studentMode ? 1140 : 1020 }}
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

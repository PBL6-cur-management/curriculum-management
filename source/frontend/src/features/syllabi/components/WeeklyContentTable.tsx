import { PlusOutlined } from '@ant-design/icons';
import { closestCenter, DndContext } from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { App, Button, Flex, Popconfirm, Table } from 'antd';
import type { TableColumnsType } from 'antd';
import { useState } from 'react';
import {
  DragHandle,
  SortableRow,
} from '../../../shared/components/SortableRow';
import { RichTextView } from '../../../shared/components/rich-text/RichTextView';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import type { WeeklyContent } from '../api/syllabi';
import {
  ADD_WEEK,
  EMPTY_SECTION,
  WEEKLY_CLO_COLUMN,
} from '../constants/syllabusLabels';
import { useDeleteWeek } from '../hooks/useSyllabus';
import { useWeeklyReorder } from '../hooks/useWeeklyReorder';
import type { EditorTabProps } from '../types';
import { CloCodes } from './CloCodes';
import { WeeklyContentModal } from './WeeklyContentModal';

export function WeeklyContentTable({ courseId, syllabus }: EditorTabProps) {
  const { message } = App.useApp();
  const [editing, setEditing] = useState<WeeklyContent | 'new' | null>(null);
  const remove = useDeleteWeek(courseId);
  const { sensors, onDragEnd, shown, isSaving } = useWeeklyReorder(
    courseId,
    syllabus.id,
    syllabus.weeklyContents,
  );
  const formatWeekLabel = (week: WeeklyContent, index: number) => {
    const label = week.weekLabel?.trim();
    if (label) return label;
    const weekNumber =
      (week as WeeklyContent & { weekNumber?: number | null }).weekNumber ??
      week.sortOrder ??
      index + 1;
    return `Tuần ${weekNumber}`;
  };
  const wrappedCell = {
    style: { whiteSpace: 'normal' as const, overflowWrap: 'anywhere' as const },
  };
  const columns: TableColumnsType<WeeklyContent> = [
    { key: 'drag', width: 40, render: () => <DragHandle /> },
    {
      title: 'Tuần/ Buổi (... tiết)',
      dataIndex: 'weekLabel',
      width: 120,
      onCell: () => wrappedCell,
      render: (_value, week, index) => formatWeekLabel(week, index),
    },
    {
      title: 'Nội dung chi tiết',
      width: 340,
      onCell: () => wrappedCell,
      render: (_value, week) => (
        <RichTextView html={week.content} emptyText={EMPTY_SECTION} />
      ),
    },
    {
      title: 'Hoạt động dạy và học',
      width: 240,
      onCell: () => wrappedCell,
      render: (_value, week) => (
        <RichTextView html={week.teachingActivities} emptyText="—" />
      ),
    },
    {
      title: 'Bài đánh giá',
      dataIndex: 'assessmentRefs',
      width: 180,
      onCell: () => wrappedCell,
      render: (value: string | null) => value ?? '—',
    },
    {
      title: WEEKLY_CLO_COLUMN,
      width: 130,
      onCell: () => wrappedCell,
      render: (_value, week) => (
        <CloCodes cloIds={week.cloIds} clos={syllabus.clos} />
      ),
    },
    {
      title: 'Thao tác',
      width: 130,
      fixed: 'right',
      render: (_value, week, index) => (
        <Flex gap={4}>
          <Button type="link" size="small" onClick={() => setEditing(week)}>
            Sửa
          </Button>
          <Popconfirm
            title={`Xóa ${formatWeekLabel(week, index)}?`}
            okText="Xóa"
            cancelText="Hủy"
            okButtonProps={{ danger: true }}
            onConfirm={() =>
              remove.mutateAsync(week.id).catch((reason: unknown) => {
                void message.error(
                  errorMessage(reason, 'Không xóa được dòng.'),
                );
              })
            }
          >
            <Button type="link" size="small" danger>
              Xóa
            </Button>
          </Popconfirm>
        </Flex>
      ),
    },
  ];
  return (
    <Flex vertical gap="small">
      <Flex justify="end">
        <Button icon={<PlusOutlined />} onClick={() => setEditing('new')}>
          {ADD_WEEK}
        </Button>
      </Flex>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={onDragEnd}
      >
        <SortableContext
          items={shown.map((week) => week.id)}
          strategy={verticalListSortingStrategy}
        >
          <Table<WeeklyContent>
            size="small"
            tableLayout="fixed"
            rowKey="id"
            pagination={false}
            scroll={{ x: 1080 }}
            loading={isSaving}
            columns={columns}
            dataSource={shown}
            components={{ body: { row: SortableRow } }}
          />
        </SortableContext>
      </DndContext>
      {editing !== null && (
        <WeeklyContentModal
          courseId={courseId}
          syllabusId={syllabus.id}
          clos={syllabus.clos}
          week={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </Flex>
  );
}

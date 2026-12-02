import {
  BranchesOutlined,
  DeleteOutlined,
  EditOutlined,
  FileTextOutlined,
} from '@ant-design/icons';
import { App } from 'antd';
import type { MenuProps } from 'antd';
import { Link } from 'react-router';
import { RowActionMenu } from '../../../shared/design-system';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import type { CurriculumItem } from '../api/curriculum';
import {
  ITEM_DELETE_CONFIRM,
  SYLLABUS_LINK,
} from '../constants/curriculumLabels';
import { useDeleteItem } from '../hooks/useCurriculum';

interface CurriculumItemActionsProps {
  versionId: string;
  item: CurriculumItem;
  syllabusTo?: string;
  studentMode?: boolean;
  onEdit: (item: CurriculumItem) => void;
  onRequisites: (item: CurriculumItem) => void;
}

// Edit/requisite/delete actions appear only when not in studentMode and the server sets item.canEdit.
export function CurriculumItemActions({
  versionId,
  item,
  syllabusTo,
  studentMode = false,
  onEdit,
  onRequisites,
}: CurriculumItemActionsProps) {
  const { message, modal } = App.useApp();
  const remove = useDeleteItem(versionId);

  const items: MenuProps['items'] = [
    ...(syllabusTo
      ? [
          {
            key: 'syllabus',
            icon: <FileTextOutlined />,
            label: <Link to={syllabusTo}>{SYLLABUS_LINK}</Link>,
          },
        ]
      : []),
    ...(!studentMode && item.canEdit
      ? [
          {
            key: 'edit',
            icon: <EditOutlined />,
            label: 'Sửa',
            onClick: () => onEdit(item),
          },
          {
            key: 'requisites',
            icon: <BranchesOutlined />,
            label: 'Điều kiện',
            onClick: () => onRequisites(item),
          },
          { type: 'divider' as const },
          {
            key: 'delete',
            icon: <DeleteOutlined />,
            label: 'Xóa',
            danger: true,
            onClick: () => {
              modal.confirm({
                title: `Xóa ${item.course.courseCode} khỏi khung?`,
                content: ITEM_DELETE_CONFIRM,
                okText: 'Xóa',
                cancelText: 'Hủy',
                okButtonProps: { danger: true },
                onOk: () =>
                  remove.mutateAsync(item.id).catch((reason: unknown) => {
                    void message.error(
                      errorMessage(reason, 'Không xóa được dòng.'),
                    );
                  }),
              });
            },
          },
        ]
      : []),
  ];

  if (items.length === 0) return null;

  return (
    <RowActionMenu
      items={items}
      ariaLabel={`Thao tác học phần ${item.course.courseCode}`}
    />
  );
}

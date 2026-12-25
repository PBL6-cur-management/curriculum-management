import { Alert, App, Button, Flex, Modal, Skeleton, Typography } from 'antd';
import { useState } from 'react';
import { CourseSelect } from '../../../shared/courses/CourseSelect';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import type { CourseDetail } from '../api/courses';
import { useChangeCourseStatus } from '../hooks/useCourses';
import { useCourseRelations } from '../hooks/useCourseRelations';

interface DiscontinueCourseModalProps {
  course: CourseDetail;
  onClose: () => void;
}

// "Ngừng mở lớp" needs an active replacement (HP-02): the dialog shows the one already declared,
// or lets the user pick one, which the server relates in the same step (D11).
export function DiscontinueCourseModal({
  course,
  onClose,
}: DiscontinueCourseModalProps) {
  const {
    data: relations = [],
    isPending,
    isError,
    error,
    refetch,
  } = useCourseRelations(course.id);
  const replacements = relations.filter(
    (relation) =>
      relation.relationType === 'REPLACEMENT' &&
      relation.sourceCourse.id === course.id &&
      relation.targetCourse.status === 'ACTIVE',
  );
  const [replacementCourseId, setReplacementCourseId] = useState<string>();
  const mutation = useChangeCourseStatus();
  const { message } = App.useApp();
  const canSubmit =
    !isPending &&
    !isError &&
    (replacements.length > 0 || replacementCourseId !== undefined);
  return (
    <Modal
      open
      centered
      title={`Ngừng mở lớp ${course.courseCode}`}
      closable={!mutation.isPending}
      mask={{ closable: !mutation.isPending }}
      keyboard={!mutation.isPending}
      cancelButtonProps={{ disabled: mutation.isPending }}
      onCancel={() => {
        if (!mutation.isPending) onClose();
      }}
      okText="Ngừng mở lớp"
      cancelText="Hủy"
      okButtonProps={{ disabled: !canSubmit }}
      confirmLoading={mutation.isPending}
      onOk={() =>
        mutation.mutate(
          {
            courseId: course.id,
            action: 'discontinue',
            body: { replacementCourseId },
          },
          {
            onSuccess: () => {
              void message.success('Đã chuyển sang Ngừng mở lớp.');
              onClose();
            },
            onError: (err) =>
              void message.error(
                errorMessage(err, 'Không đổi được trạng thái học phần.'),
              ),
          },
        )
      }
    >
      {isPending ? (
        <Skeleton active />
      ) : isError ? (
        <Flex vertical gap="middle">
          <Alert
            type="error"
            showIcon
            title="Không tải được danh sách quan hệ học phần"
            description={errorMessage(
              error,
              'Vui lòng thử tải lại trước khi ngừng mở lớp.',
            )}
          />
          <Flex>
            <Button onClick={() => void refetch()}>Thử lại</Button>
          </Flex>
        </Flex>
      ) : (
        <>
          {replacements.length > 0 ? (
            <Typography.Paragraph>
              Học phần thay thế:{' '}
              {replacements
                .map((relation) => relation.targetCourse.courseCode)
                .join(', ')}
              . Có thể thêm học phần thay thế khác bên dưới.
            </Typography.Paragraph>
          ) : (
            <Typography.Paragraph>
              Chọn học phần thay thế (bắt buộc):
            </Typography.Paragraph>
          )}
          <CourseSelect
            value={replacementCourseId}
            onChange={setReplacementCourseId}
            excludeIds={[course.id]}
            placeholder="Thêm học phần thay thế"
          />
        </>
      )}
    </Modal>
  );
}

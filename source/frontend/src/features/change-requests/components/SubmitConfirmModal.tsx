import { Alert, App, Button, Flex, Modal, Skeleton } from 'antd';
import { generatePath, useNavigate } from 'react-router';
import { ROUTES } from '../../../routes';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import {
  useSubmitChangeRequest,
  useSubmitPreview,
} from '../hooks/useChangeRequests';
import { SubmitPreviewBody } from './SubmitPreviewBody';

interface SubmitConfirmModalProps {
  requestId: string;
  onClose: () => void;
}

export function SubmitConfirmModal({
  requestId,
  onClose,
}: SubmitConfirmModalProps) {
  const { message } = App.useApp();
  const preview = useSubmitPreview(requestId);
  const submit = useSubmitChangeRequest(requestId);
  const navigate = useNavigate();
  const blocked = (preview.data?.blockingIssues.length ?? 0) > 0;
  const okDisabled =
    preview.isPending ||
    preview.isFetching ||
    preview.isError ||
    !preview.data ||
    blocked;

  const onOk = () =>
    submit.mutate(undefined, {
      onSuccess: () => {
        onClose();
        void navigate(generatePath(ROUTES.changeRequestDetail, { requestId }));
      },
      // Something changed after the preview (a release, a new error): show it and re-read the preview.
      onError: (error) => {
        void message.error(errorMessage(error, 'Không gửi được đề xuất.'));
        void preview.refetch();
      },
    });

  return (
    <Modal
      open
      centered
      title="Gửi đề xuất đi duyệt"
      okText="Gửi"
      cancelText="Đóng"
      onOk={onOk}
      closable={!submit.isPending}
      mask={{ closable: !submit.isPending }}
      keyboard={!submit.isPending}
      cancelButtonProps={{ disabled: submit.isPending }}
      onCancel={() => {
        if (!submit.isPending) onClose();
      }}
      okButtonProps={{ disabled: okDisabled }}
      confirmLoading={submit.isPending}
      styles={{ body: { maxHeight: '65vh', overflowY: 'auto', paddingRight: 4 } }}
    >
      {preview.isError ? (
        <Flex vertical gap="middle">
          <Alert
            type="error"
            showIcon
            title="Không tải được thông tin xem trước"
            description={errorMessage(
              preview.error,
              'Vui lòng thử tải lại trước khi gửi đề xuất.',
            )}
          />
          <Flex>
            <Button onClick={() => void preview.refetch()}>Thử lại</Button>
          </Flex>
        </Flex>
      ) : preview.data ? (
        <SubmitPreviewBody preview={preview.data} />
      ) : (
        <Skeleton active />
      )}
    </Modal>
  );
}

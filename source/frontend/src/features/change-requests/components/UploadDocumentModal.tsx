import { InboxOutlined } from '@ant-design/icons';
import { Alert, Form, Modal, Select, Typography, Upload } from 'antd';
import type { UploadFile } from 'antd';
import { useState } from 'react';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import type { ChangeDocumentType } from '../api/changeRequests';
import { DOCUMENT_TYPE_LABELS } from '../constants/changeRequestLabels';
import {
  DOCUMENT_ACCEPT,
  DOCUMENT_ALLOWED_EXTENSIONS,
  DOCUMENT_MAX_SIZE_BYTES,
  DOCUMENT_MAX_SIZE_MB,
} from '../constants/changeRequestLimits';
import { useUploadDocument } from '../hooks/useChangeRequests';

interface UploadDocumentModalProps {
  requestId: string;
  onClose: () => void;
}

const TYPE_OPTIONS = (Object.keys(DOCUMENT_TYPE_LABELS) as ChangeDocumentType[])
  .filter((value) => value !== 'APPROVAL_DECISION')
  .map((value) => ({ value, label: DOCUMENT_TYPE_LABELS[value] }));

function validateDocumentFile(file: File): string | null {
  const lower = file.name.toLowerCase();
  const hasAllowedExtension = DOCUMENT_ALLOWED_EXTENSIONS.some((ext) =>
    lower.endsWith(ext),
  );
  if (!hasAllowedExtension) {
    return 'Định dạng tệp không được hỗ trợ. Chỉ chấp nhận PDF, Word (.docx), Excel (.xlsx) hoặc ảnh (.png, .jpg, .jpeg).';
  }
  if (file.size > DOCUMENT_MAX_SIZE_BYTES) {
    return `Tệp vượt quá dung lượng tối đa ${DOCUMENT_MAX_SIZE_MB} MB.`;
  }
  return null;
}

// The file is held back (beforeUpload returns false) and posted on OK, so the document type travels with it.
export function UploadDocumentModal({
  requestId,
  onClose,
}: UploadDocumentModalProps) {
  const upload = useUploadDocument(requestId);
  const [documentType, setDocumentType] = useState<ChangeDocumentType>();
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const file = files[0]?.originFileObj;
  const onOk = () => {
    if (!documentType || !file) {
      setError('Chọn loại hồ sơ và tệp cần tải lên.');
      return;
    }
    const validationError = validateDocumentFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    upload.mutate(
      { documentType, file },
      {
        onSuccess: onClose,
        onError: (reason) =>
          setError(errorMessage(reason, 'Không tải được hồ sơ.')),
      },
    );
  };
  return (
    <Modal
      open
      centered
      title="Tải hồ sơ lên"
      okText="Tải lên"
      cancelText="Hủy"
      onOk={onOk}
      closable={!upload.isPending}
      mask={{ closable: !upload.isPending }}
      keyboard={!upload.isPending}
      cancelButtonProps={{ disabled: upload.isPending }}
      onCancel={() => {
        if (!upload.isPending) onClose();
      }}
      confirmLoading={upload.isPending}
    >
      <Form layout="vertical">
        <Form.Item label="Loại hồ sơ" required>
          <Select
            aria-label="Loại hồ sơ"
            options={TYPE_OPTIONS}
            value={documentType}
            disabled={upload.isPending}
            onChange={(next) => {
              setDocumentType(next);
              setError(null);
            }}
            placeholder="Chọn loại hồ sơ"
          />
        </Form.Item>
        <Form.Item label="Tệp bản quét" required>
          <Upload.Dragger
            accept={DOCUMENT_ACCEPT}
            maxCount={1}
            disabled={upload.isPending}
            fileList={files}
            beforeUpload={(picked) => {
              const validationError = validateDocumentFile(picked);
              if (validationError) {
                setError(validationError);
                return Upload.LIST_IGNORE;
              }
              setError(null);
              return false;
            }}
            onChange={({ fileList }) => {
              setFiles(fileList.slice(-1));
              setError(null);
            }}
          >
            <p className="ant-upload-drag-icon">
              <InboxOutlined />
            </p>
            <p>Kéo tệp vào đây hoặc bấm để chọn tệp (PDF, Word, Excel, ảnh)</p>
            <Typography.Text type="secondary">
              Dung lượng tối đa {DOCUMENT_MAX_SIZE_MB} MB
            </Typography.Text>
          </Upload.Dragger>
        </Form.Item>
        {error && <Alert type="error" showIcon title={error} />}
      </Form>
    </Modal>
  );
}

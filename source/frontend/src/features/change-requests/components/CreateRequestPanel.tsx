import { Alert, App, Button, Col, Flex, Form, Row } from 'antd';
import { generatePath, useNavigate } from 'react-router';
import { ROUTES } from '../../../routes';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import type { ChangeRequestType } from '../api/changeRequests';
import {
  useConflicts,
  useCreateChangeRequest,
} from '../hooks/useChangeRequests';
import type { RequestHeaderValues } from '../schema/requestRules';
import { applyRequestError } from '../utils/requestErrors';
import { ConflictAlert } from './ConflictAlert';
import { RequestHeaderForm } from './RequestHeaderForm';
import { RequestTypeScopeGuide } from './RequestTypeScopeGuide';

interface CreateRequestPanelProps {
  types: readonly ChangeRequestType[];
  defaults: Partial<RequestHeaderValues>;
}

// The create form of MH-39 / MH-40: header fields, the conflict warning (BR-30) and the move to the workbench.
export function CreateRequestPanel({
  types,
  defaults,
}: CreateRequestPanelProps) {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const [form] = Form.useForm<RequestHeaderValues>();
  const create = useCreateChangeRequest();
  const requestType = Form.useWatch('requestType', form) ?? defaults.requestType;
  const targetType = Form.useWatch('targetType', form) ?? defaults.targetType;
  const targetId = Form.useWatch('targetId', form);
  const conflicts = useConflicts(targetType, targetId || undefined);
  const onFinish = (values: RequestHeaderValues) => {
    const isOrg = values.requestType === 'ORGANIZATION';
    create.mutate(
      {
        requestType: values.requestType,
        targetType: values.targetType,
        targetId: values.targetId,
        title: values.title,
        reason: values.reason,
        origin: values.origin,
        basisDocumentNumber: values.basisDocumentNumber?.trim() || null,
        effectiveSemesterId: isOrg ? null : (values.effectiveSemesterId ?? null),
        cohortIds:
          isOrg || values.requestType === 'COURSE_RELATION'
            ? []
            : (values.cohortIds ?? []),
      },
      {
        onSuccess: (detail) =>
          void navigate(
            generatePath(ROUTES.changeRequestEdit, { requestId: detail.id }),
            { replace: true },
          ),
        onError: (error) => {
          if (!applyRequestError(form, error))
            void message.error(errorMessage(error, 'Không tạo được đề xuất.'));
        },
      },
    );
  };
  return (
    <Flex vertical gap="middle">
      {conflicts.isError ? (
        <Alert
          type="warning"
          showIcon
          title="Không kiểm tra được đề xuất đang xử lý cùng đối tượng"
          description={errorMessage(
            conflicts.error,
            'Không thể kiểm tra xung đột đề xuất (BR-30). Hãy thử kiểm tra lại trước khi tạo đề xuất.',
          )}
          action={
            <Button
              size="small"
              loading={conflicts.isFetching}
              onClick={() => void conflicts.refetch()}
            >
              Thử kiểm tra lại
            </Button>
          }
        />
      ) : (
        <ConflictAlert conflicts={conflicts.data ?? []} />
      )}
      <Row gutter={[24, 16]} align="top">
        <Col xs={24} lg={14}>
          <RequestHeaderForm
            form={form}
            mode="create"
            types={types}
            initialValues={defaults}
            onFinish={onFinish}
            submitting={create.isPending}
          />
        </Col>
        <Col xs={24} lg={10}>
          <div style={{ position: 'sticky', top: 16 }}>
            <RequestTypeScopeGuide
              requestType={requestType}
              targetType={targetType}
            />
          </div>
        </Col>
      </Row>
    </Flex>
  );
}

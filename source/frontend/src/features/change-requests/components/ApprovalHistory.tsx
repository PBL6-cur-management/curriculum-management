import { HistoryOutlined } from '@ant-design/icons';
import {
  Button,
  Flex,
  Modal,
  Result,
  Skeleton,
  Tag,
  Timeline,
  Typography,
} from 'antd';
import { useState } from 'react';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import { DEAD_STEP_LABEL, STEP_COLORS } from '../constants/approvalLabels';
import { useApprovalHistory } from '../hooks/useApprovals';
import { formatDateTime } from '../utils/format';
import { mergeSameApprover } from '../utils/groupByLevel';
import { StepLine } from './StepProgress';

interface ApprovalHistoryProps {
  requestId: string;
  submissionRound: number;
}

// US-069: every round of the request, newest first. Loaded only when opened: the current round is already on the page.
export function ApprovalHistory({
  requestId,
  submissionRound,
}: ApprovalHistoryProps) {
  const [open, setOpen] = useState(false);
  const { data, isLoading, error } = useApprovalHistory(requestId, open);
  if (submissionRound === 0) return null;
  return (
    <>
      <Button
        icon={<HistoryOutlined aria-hidden="true" />}
        onClick={() => setOpen(true)}
      >
        Lịch sử phê duyệt
      </Button>
      <Modal
        open={open}
        centered
        title="Lịch sử phê duyệt"
        width={680}
        footer={null}
        onCancel={() => setOpen(false)}
        destroyOnHidden
        styles={{ body: { maxHeight: '65vh', overflowY: 'auto', paddingRight: 4 } }}
      >
        {error ? (
          <Result
            status="error"
            title={errorMessage(error, 'Không tải được lịch sử.')}
            subTitle="Vui lòng thử lại sau hoặc tải lại trang."
          />
        ) : isLoading || !data ? (
          <Skeleton active />
        ) : (
          <Timeline
            style={{ marginTop: 12 }}
            items={data.rounds.flatMap((round) => [
              {
                color: 'gray',
                content: (
                  <Typography.Text strong>
                    Lần gửi {round.submissionRound} —{' '}
                    {formatDateTime(round.submittedAt)}
                  </Typography.Text>
                ),
              },
              ...mergeSameApprover(round.steps).map(({ step, scopes }) => ({
                color: STEP_COLORS[step.action],
                content: (
                  <Flex gap="small" align="start" wrap>
                    <StepLine step={step} scopes={scopes} />
                    {round.submissionRound < submissionRound &&
                      step.action === 'PENDING' && (
                        <Tag>{DEAD_STEP_LABEL}</Tag>
                      )}
                  </Flex>
                ),
              })),
            ])}
          />
        )}
      </Modal>
    </>
  );
}

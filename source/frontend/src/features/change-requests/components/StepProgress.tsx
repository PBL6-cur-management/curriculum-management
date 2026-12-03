import { Button, Card, Col, Flex, Row, Tag, Tooltip, Typography } from 'antd';
import { useId, useState } from 'react';
import { groupByLevel, mergeSameApprover } from '../utils/groupByLevel';
import type { LevelGroup } from '../utils/groupByLevel';
import { ScopeCodes } from './ScopeCodes';
import type { ApprovalStep } from '../api/changeRequests';
import { STEP_COLORS, STEP_KIND_LABELS } from '../constants/approvalLabels';
import {
  ACADEMIC_OFFICE_LABEL,
  ACTION_LABELS,
  APPROVAL_LEVEL_LABELS,
  FACULTY_LEADERSHIP_LABEL,
} from '../constants/changeRequestLabels';
import { formatDateTime } from '../utils/format';

interface StepProgressProps {
  steps: readonly ApprovalStep[];
}

interface StepLineProps {
  step: ApprovalStep;
  // Codes of every programme or group this decision stands for; defaults to the row's own.
  scopes?: readonly string[];
}

const NO_APPROVER_LABEL = 'Không có người duyệt';
const VISIBLE_APPROVERS = 3;
// One approver line; shared by the current round here and every round of the history.
export function StepLine({ step, scopes }: StepLineProps) {
  const who =
    step.approver?.fullName ??
    (step.approvalLevel === 4
      ? ACADEMIC_OFFICE_LABEL
      : step.approvalLevel === 3
        ? (step.forFaculty?.unitName ?? FACULTY_LEADERSHIP_LABEL)
        : NO_APPROVER_LABEL);
  const own =
    step.forSubjectGroup?.groupCode ??
    step.forProgram?.programCode ??
    step.forFaculty?.unitCode ??
    null;
  const noun = step.forSubjectGroup
    ? 'nhóm'
    : step.forFaculty
      ? 'khoa'
      : 'CTĐT';
  return (
    <Flex vertical gap={2}>
      <Flex gap="small" align="center" wrap>
        <Typography.Text delete={step.isSkipped}>{who}</Typography.Text>
        <ScopeCodes
          codes={scopes ?? (own ? [own] : [])}
          noun={noun}
          parenthesised
        />
        {step.isSkipped ? (
          <Tooltip title={step.skipReason}>
            <Tag>{STEP_KIND_LABELS.SKIPPED}</Tag>
          </Tooltip>
        ) : (
          <Tag color={STEP_COLORS[step.action]}>
            {ACTION_LABELS[step.action]}
          </Tag>
        )}
        {(step.kind === 'OVERRIDE' || step.kind === 'DELEGATED') && (
          <Tag color="purple">{STEP_KIND_LABELS[step.kind]}</Tag>
        )}
        {!step.isSkipped && step.recordedAt && (
          <Typography.Text type="secondary">
            {formatDateTime(step.recordedAt)}
          </Typography.Text>
        )}
      </Flex>
      {step.kind === 'OVERRIDE' && step.performedBy && (
        <Typography.Text type="secondary">
          Người duyệt: {who} · Thực hiện: {step.performedBy.fullName}
        </Typography.Text>
      )}
      {step.kind === 'DELEGATED' && step.performedBy && (
        <Typography.Text type="secondary">
          {step.performedBy.fullName} duyệt thay {who} (ủy quyền)
        </Typography.Text>
      )}
      {step.isSkipped && step.skipReason && (
        <Typography.Text type="secondary">{step.skipReason}</Typography.Text>
      )}
      {step.remark && <Typography.Text>{step.remark}</Typography.Text>}
    </Flex>
  );
}

// One column per level and one line per approver, so two coordinators show two lines (EC-22) while one director
// standing for six programmes shows one line naming the six.
export function StepProgress({ steps }: StepProgressProps) {
  const groups = groupByLevel(steps);
  const mdSpan = groups.length <= 2 ? 12 : groups.length === 3 ? 8 : 6;
  return (
    <Row gutter={[16, 16]} align="stretch">
      {groups.map((group) => (
        <Col
          key={group.approvalLevel}
          xs={24}
          md={mdSpan}
          style={{ display: 'flex' }}
        >
          <ApprovalLevelCard {...group} />
        </Col>
      ))}
    </Row>
  );
}

function ApprovalLevelCard({ approvalLevel, levelName, rows }: LevelGroup) {
  const [expanded, setExpanded] = useState(false);
  const moreId = useId();
  const entries = mergeSameApprover(rows);
  const more = entries.slice(VISIBLE_APPROVERS);

  return (
    <Card
      size="small"
      style={{ width: '100%', height: '100%' }}
      title={`Cấp ${approvalLevel} — ${levelName || APPROVAL_LEVEL_LABELS[approvalLevel as 1 | 2 | 3 | 4]}`}
    >
      <Flex vertical gap="small">
        {entries.slice(0, VISIBLE_APPROVERS).map(({ step, scopes }) => (
          <StepLine key={step.id} step={step} scopes={scopes} />
        ))}
        {more.length > 0 && (
          <>
            <div id={moreId} hidden={!expanded}>
              {expanded && (
                <Flex vertical gap="small">
                  {more.map(({ step, scopes }) => (
                    <StepLine key={step.id} step={step} scopes={scopes} />
                  ))}
                </Flex>
              )}
            </div>
            <Button
              type="link"
              size="small"
              style={{ alignSelf: 'flex-start', paddingInline: 0 }}
              aria-controls={moreId}
              aria-expanded={expanded}
              onClick={() => setExpanded((current) => !current)}
            >
              {expanded ? 'Thu gọn' : `Xem thêm (+${more.length})`}
            </Button>
          </>
        )}
      </Flex>
    </Card>
  );
}

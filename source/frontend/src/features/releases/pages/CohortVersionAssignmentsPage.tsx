import { Alert, Button, Skeleton, Typography } from 'antd';
import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { DetailPageLayout } from '../../../shared/design-system/DetailPageLayout';
import { PageHeader } from '../../../shared/design-system/PageHeader';
import type { CohortVersionAssignment } from '../api/releases';
import { AppliedCohortVersionPanel } from '../components/AppliedCohortVersionPanel';
import { CohortAssignmentProgramPicker } from '../components/CohortAssignmentProgramPicker';
import { CohortVersionAssignmentForm } from '../components/CohortVersionAssignmentForm';
import { CohortVersionAssignmentsTable } from '../components/CohortVersionAssignmentsTable';
import { CohortVersionStatusModal } from '../components/CohortVersionStatusModal';
import { ReleaseQueryError } from '../components/VersionComparisonSections';
import {
  ASSIGNMENT_NOTE,
  STUDENT_ASSIGNMENT_NOTE,
} from '../constants/releaseLabels';
import { useCohortVersions, useVersionHistory } from '../hooks/useReleases';

type AssignmentDialog =
  | { type: 'form'; assignmentId?: string }
  | { type: 'status'; row: CohortVersionAssignment; revision: string };

function ProgramCohortAssignments({ programId }: { programId: string }) {
  const schedule = useCohortVersions(programId);
  const history = useVersionHistory(programId);
  const [search] = useSearchParams();
  const initialCohortId = search.get('cohortId') ?? undefined;
  const [dialog, setDialog] = useState<AssignmentDialog | null>(null);
  return (
    <DetailPageLayout>
      <PageHeader
        compact
        title="Lịch sử gán phiên bản chương trình"
        actions={
          <Button
            type="primary"
            disabled={
              Boolean(dialog) ||
              !schedule.data ||
              !history.data ||
              Boolean(schedule.error || history.error)
            }
            onClick={() => setDialog({ type: 'form' })}
          >
            Gán phiên bản
          </Button>
        }
      />
      <AppliedCohortVersionPanel
        programId={programId}
        initialCohortId={initialCohortId}
      />
      <Alert type="info" showIcon title={ASSIGNMENT_NOTE} />
      <Typography.Text type="secondary">
        {STUDENT_ASSIGNMENT_NOTE}
      </Typography.Text>
      {schedule.error ? (
        <ReleaseQueryError
          error={schedule.error}
          retry={() => void schedule.refetch()}
        />
      ) : schedule.isPending ? (
        <Skeleton active />
      ) : (
        schedule.data && (
          <CohortVersionAssignmentsTable
            programId={programId}
            assignments={schedule.data.assignments}
            busy={Boolean(dialog)}
            canEdit={Boolean(history.data && !history.error)}
            onEdit={(assignmentId) => setDialog({ type: 'form', assignmentId })}
            onChangeStatus={(row) =>
              setDialog({
                type: 'status',
                row,
                revision: schedule.data.revision,
              })
            }
          />
        )
      )}
      {history.error && (
        <ReleaseQueryError
          error={history.error}
          retry={() => void history.refetch()}
        />
      )}
      {dialog?.type === 'status' && (
        <CohortVersionStatusModal
          programId={programId}
          assignment={dialog.row}
          schedule={schedule.data?.assignments ?? []}
          expectedRevision={dialog.revision}
          stale={
            Boolean(schedule.error) ||
            schedule.data?.revision !== dialog.revision
          }
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'form' && schedule.data && history.data && (
        <CohortVersionAssignmentForm
          key={dialog.assignmentId ?? 'create'}
          assignments={schedule.data}
          versions={history.data.versions}
          assignmentId={dialog.assignmentId}
          initialCohortId={initialCohortId}
          onCancel={() => setDialog(null)}
          onSaved={() => setDialog(null)}
        />
      )}
    </DetailPageLayout>
  );
}
export function CohortVersionAssignmentsPage() {
  const { programId } = useParams();
  return programId ? (
    <ProgramCohortAssignments key={programId} programId={programId} />
  ) : (
    <CohortAssignmentProgramPicker />
  );
}

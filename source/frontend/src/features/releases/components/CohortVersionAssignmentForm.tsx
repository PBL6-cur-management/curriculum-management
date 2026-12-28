import { useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Checkbox,
  Flex,
  Form,
  Modal,
  Select,
  Tooltip,
  Typography,
} from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ApiError } from '../../../shared/api/client';
import {
  applyFieldErrors,
  errorMessage,
} from '../../../shared/forms/applyFieldErrors';
import { SemesterSelect } from '../../../shared/releases/SemesterSelect';
import { RELEASE_OPTIONS_QUERY_ROOT } from '../../../shared/releases/semesters';
import {
  useCohorts,
  useSemesters,
} from '../../../shared/releases/useReleaseOptions';
import type {
  AssignCohortVersionsInput,
  CohortVersionAssignment,
  CohortVersionList,
  VersionRef,
} from '../api/releases';
import { ASSIGNMENT_REVISION_CHANGED } from '../constants/releaseLabels';
import {
  RELEASE_QUERY_ROOT,
  useAssignCohortVersions,
  useUpdateCohortVersion,
} from '../hooks/useReleases';
import { VERSION_STATUS_LABELS } from '../../../shared/constants/versionLabels';
import {
  CohortAssignmentChoices,
  CohortAssignmentConfirmation,
} from './CohortAssignmentImpact';
import { analyzeCohortAssignment } from '../utils/cohortAssignmentIssue';
import { isIssuedVersion } from '../utils/versionComparison';
import { formatDecisionNumber } from '../../../shared/releases/decisionNumber';

interface CohortVersionAssignmentFormProps {
  assignments: CohortVersionList;
  versions: VersionRef[];
  assignmentId?: string;
  initialCohortId?: string;
  onCancel: () => void;
  onSaved: () => void;
}
type Values = Omit<AssignCohortVersionsInput, 'expectedRevision'>;
export function CohortVersionAssignmentForm({
  assignments,
  versions,
  assignmentId,
  initialCohortId,
  onCancel,
  onSaved,
}: CohortVersionAssignmentFormProps) {
  const [form] = Form.useForm<Values>();
  const cohorts = useCohorts();
  const semesters = useSemesters();
  const create = useAssignCohortVersions(assignments.programId);
  const update = useUpdateCohortVersion(
    assignments.programId,
    assignmentId ?? '',
  );
  const current = assignments.assignments.find(
    (row) => row.id === assignmentId,
  );
  const selectedVersionId = Form.useWatch('programVersionId', form);
  const selectedCohortIds = Form.useWatch('cohortIds', form);
  const selectedSemesterId = Form.useWatch('fromSemesterId', form);
  const unavailable = Boolean(assignmentId && (!current || current.disabledAt));
  const [editedSemesterId, setEditedSemesterId] = useState<string | undefined>(
    current?.fromSemester.id,
  );
  const effectiveSemesterId = current ? editedSemesterId : selectedSemesterId;
  const unchangedSemester = Boolean(
    current && effectiveSemesterId === current.fromSemester.id,
  );
  const [replace, setReplace] = useState(false);
  const [restore, setRestore] = useState(false);
  const selectedVersion =
    current?.version ?? versions.find((row) => row.id === selectedVersionId);
  const selectedSemester = semesters.data?.find(
    (row) => row.id === effectiveSemesterId,
  );
  const alreadyAssignedByCohortId = useMemo(() => {
    const map = new Map<string, CohortVersionAssignment>();
    if (assignmentId || !selectedVersionId) return map;
    for (const row of assignments.assignments) {
      if (!row.disabledAt && row.version.id === selectedVersionId) {
        map.set(row.cohort.id, row);
      }
    }
    return map;
  }, [assignmentId, assignments.assignments, selectedVersionId]);
  const newSelectedCohortIds = useMemo(
    () =>
      (selectedCohortIds ?? []).filter(
        (id) => !alreadyAssignedByCohortId.has(id),
      ),
    [selectedCohortIds, alreadyAssignedByCohortId],
  );
  const analysis = analyzeCohortAssignment({
    rows: assignments.assignments,
    assignmentId,
    cohorts: current ? [current.cohort] : cohorts.data,
    cohortIds: current ? [current.cohort.id] : newSelectedCohortIds,
    version: selectedVersion,
    semester: selectedSemester,
  });
  const issue = analysis.blocker;
  const needsConsent =
    (analysis.sameSemesterConflicts.length > 0 && !replace) ||
    (analysis.disabledDuplicates.length > 0 && !restore);
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string>();
  const [reloadRequired, setReloadRequired] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [confirmStep, setConfirmStep] = useState<{
    analysis: ReturnType<typeof analyzeCohortAssignment>;
    version: VersionRef | NonNullable<typeof current>['version'];
    semester: NonNullable<typeof selectedSemester>;
    cohorts: NonNullable<typeof cohorts.data>;
    body: AssignCohortVersionsInput;
    replacement: { replaceSameSemester?: boolean };
    capturedRevision: string;
  } | null>(null);
  // Latest revision seen from background refetches.
  const revision = useRef(assignments.revision);
  // Revision at the moment the edit form opened; the optimistic lock compares against this one.
  const openedRevision = useRef(assignments.revision);
  const saving = useRef(false);
  const prefilled = useRef(false);
  const lockedCohortIds = useRef<Set<string>>(new Set());
  const pending = create.isPending || update.isPending;
  const confirming = confirmStep !== null;
  const [seenRevision, setSeenRevision] = useState(assignments.revision);
  if (seenRevision !== assignments.revision) {
    setSeenRevision(assignments.revision);
    setReplace(false);
    setRestore(false);
    if (confirmStep && !pending) {
      setConfirmStep(null);
      setError(ASSIGNMENT_REVISION_CHANGED);
      if (assignmentId) setReloadRequired(true);
    } else if (assignmentId && !pending) {
      setError(ASSIGNMENT_REVISION_CHANGED);
      setReloadRequired(true);
    }
  }
  useEffect(() => {
    revision.current = assignments.revision;
  }, [assignments.revision]);
  useEffect(() => {
    if (!prefilled.current && cohorts.data) {
      prefilled.current = true;
      if (
        !assignmentId &&
        cohorts.data.some((cohort) => cohort.id === initialCohortId)
      )
        form.setFieldValue('cohortIds', [initialCohortId]);
    }
  }, [cohorts.data, initialCohortId, assignmentId, form]);
  useEffect(() => {
    if (assignmentId) return;
    const nextLocked = new Set<string>(alreadyAssignedByCohortId.keys());
    const currentIds =
      (form.getFieldValue('cohortIds') as string[] | undefined) ?? [];
    const manualIds = currentIds.filter(
      (id) => !lockedCohortIds.current.has(id),
    );
    const nextIds = [...new Set([...nextLocked, ...manualIds])];
    lockedCohortIds.current = nextLocked;
    const unchanged =
      nextIds.length === currentIds.length &&
      nextIds.every((id, index) => id === currentIds[index]);
    if (!unchanged) {
      form.setFieldValue('cohortIds', nextIds);
    }
  }, [assignmentId, alreadyAssignedByCohortId, form]);
  const reload = async () => {
    setReloading(true);
    try {
      await Promise.all([
        queryClient.refetchQueries(
          { queryKey: RELEASE_QUERY_ROOT, type: 'active' },
          { throwOnError: true },
        ),
        queryClient.refetchQueries(
          { queryKey: RELEASE_OPTIONS_QUERY_ROOT, type: 'active' },
          { throwOnError: true },
        ),
      ]);
      openedRevision.current = revision.current;
      setReloadRequired(false);
      setError('Dữ liệu đã nạp lại. Kiểm tra lựa chọn và xác nhận lại.');
    } catch {
      setError('Không nạp lại được dữ liệu. Vui lòng thử lại.');
    } finally {
      setReloading(false);
    }
  };
  const submit = (values: Values) => {
    if (
      unavailable ||
      (current && values.fromSemesterId === current.fromSemester.id) ||
      issue ||
      needsConsent ||
      pending ||
      saving.current
    )
      return;
    const semester = semesters.data?.find(
      (row) => row.id === values.fromSemesterId,
    );
    const version =
      current?.version ??
      versions.find((row) => row.id === values.programVersionId);
    const cohortIds = current
      ? [current.cohort.id]
      : (values.cohortIds ?? []).filter(
          (id) => !alreadyAssignedByCohortId.has(id),
        );
    if (!cohortIds.length) return;
    const selectedCohorts = (cohorts.data ?? []).filter((row) =>
      cohortIds.includes(row.id),
    );
    if (
      !semester?.startDate ||
      !version ||
      selectedCohorts.length !== cohortIds.length ||
      reloadRequired ||
      confirming
    )
      return;
    // A form watch may still reflect the previous selection on a quick submit.
    const submitted = analyzeCohortAssignment({
      rows: assignments.assignments,
      assignmentId,
      cohorts: selectedCohorts,
      cohortIds,
      version,
      semester,
    });
    if (
      submitted.blocker ||
      (submitted.sameSemesterConflicts.length && !replace) ||
      (submitted.disabledDuplicates.length && !restore)
    )
      return;
    const replacement =
      submitted.sameSemesterConflicts.length && replace
        ? { replaceSameSemester: true }
        : {};
    // Editing keeps the revision from when the form opened, so a silent refetch cannot hide a concurrent change.
    const capturedRevision = assignmentId
      ? openedRevision.current
      : assignments.revision;
    const body: AssignCohortVersionsInput = {
      programVersionId: version.id,
      fromSemesterId: values.fromSemesterId,
      cohortIds,
      expectedRevision: capturedRevision,
      ...replacement,
      ...(submitted.disabledDuplicates.length && restore
        ? { reactivateDisabled: true }
        : {}),
    };
    setConfirmStep({
      analysis: submitted,
      version,
      semester,
      cohorts: selectedCohorts,
      body,
      replacement,
      capturedRevision,
    });
  };

  const executeSave = async () => {
    if (!confirmStep || saving.current || pending) return;
    if (revision.current !== confirmStep.capturedRevision) {
      setError(ASSIGNMENT_REVISION_CHANGED);
      if (assignmentId) setReloadRequired(true);
      setConfirmStep(null);
      return;
    }
    saving.current = true;
    try {
      if (assignmentId)
        await update.mutateAsync({
          fromSemesterId: confirmStep.body.fromSemesterId,
          expectedRevision: confirmStep.body.expectedRevision,
          ...confirmStep.replacement,
        });
      else await create.mutateAsync(confirmStep.body);
      void message.success(
        assignmentId
          ? 'Đã sửa học kỳ áp dụng.'
          : 'Đã gán phiên bản cho các khóa đã chọn.',
      );
      onSaved();
    } catch (reason) {
      applyFieldErrors(form, reason);
      setConfirmStep(null);
      if (
        reason instanceof ApiError &&
        reason.code === 'ASSIGNMENT_STATE_CHANGED'
      ) {
        setError(ASSIGNMENT_REVISION_CHANGED);
        setReloadRequired(true);
        void queryClient.invalidateQueries({
          queryKey: RELEASE_QUERY_ROOT,
        });
        void queryClient.invalidateQueries({
          queryKey: RELEASE_OPTIONS_QUERY_ROOT,
        });
      } else {
        setError(errorMessage(reason, 'Không lưu được lịch gán phiên bản.'));
        void message.error(
          errorMessage(reason, 'Không lưu được lịch gán phiên bản.'),
        );
      }
    } finally {
      saving.current = false;
    }
  };

  return (
    <Modal
      open
      centered
      width={680}
      title={
        confirmStep
          ? assignmentId
            ? 'Xác nhận sửa học kỳ áp dụng'
            : 'Xác nhận gán phiên bản'
          : assignmentId
            ? 'Sửa học kỳ áp dụng'
            : 'Gán phiên bản'
      }
      styles={{
        body: {
          maxHeight: 'calc(100vh - 210px)',
          overflowY: 'auto',
          paddingInlineEnd: 4,
        },
      }}
      onCancel={() => !pending && onCancel()}
      closable={!pending}
      keyboard={!pending}
      mask={{ closable: !pending }}
      footer={
        confirmStep ? (
          <Flex justify="end" gap="small">
            <Button disabled={pending} onClick={() => setConfirmStep(null)}>
              Quay lại
            </Button>
            <Button
              type="primary"
              loading={pending}
              onClick={() => void executeSave()}
            >
              {assignmentId
                ? 'Xác nhận sửa học kỳ áp dụng'
                : 'Xác nhận gán phiên bản'}
            </Button>
          </Flex>
        ) : (
          <Flex justify="end" gap="small">
            <Button disabled={pending} onClick={() => !pending && onCancel()}>
              Hủy
            </Button>
            <Button
              type="primary"
              loading={pending}
              disabled={
                unavailable ||
                unchangedSemester ||
                Boolean(issue) ||
                needsConsent ||
                reloadRequired ||
                reloading ||
                Boolean(cohorts.error || semesters.error)
              }
              onClick={() => form.submit()}
            >
              Tiếp tục xác nhận
            </Button>
          </Flex>
        )
      }
    >
      {confirmStep && (
        <CohortAssignmentConfirmation
          analysis={confirmStep.analysis}
          version={confirmStep.version}
          semester={confirmStep.semester}
          cohorts={confirmStep.cohorts}
          rows={assignments.assignments}
          current={current}
        />
      )}
      <div style={{ display: confirmStep ? 'none' : undefined }}>
        {unavailable ? (
          <Alert
            type="warning"
            showIcon
            title={
              current?.disabledAt
                ? 'Dòng gán đã bị vô hiệu hóa. Hãy đóng cửa sổ và chọn “Khôi phục” trên dòng này trước khi sửa học kỳ.'
                : 'Không tìm thấy dòng gán. Hãy đóng cửa sổ và kiểm tra lại lịch gán.'
            }
          />
        ) : (
          assignmentId && (
            <Alert
              type="warning"
              title="Sửa học kỳ áp dụng có thể làm thay đổi kết quả tra cứu của các học kỳ trước. Để chuyển sang phiên bản khác từ học kỳ mới, hãy tạo dòng gán mới."
            />
          )
        )}
        {error && <Alert type="error" showIcon title={error} />}
        {(cohorts.error || semesters.error) && (
          <Alert
            type="error"
            title="Không tải được danh sách khóa hoặc học kỳ."
          />
        )}
        <Form
          form={form}
          layout="vertical"
          initialValues={{ fromSemesterId: current?.fromSemester.id }}
          onValuesChange={(changed: Partial<Values>) => {
            setReplace(false);
            setRestore(false);
            if ('fromSemesterId' in changed) {
              setEditedSemesterId(changed.fromSemesterId);
            }
          }}
          onFinish={submit}
          disabled={pending || confirming || unavailable}
        >
          {current ? (
            <Typography.Paragraph>
              Khóa {current.cohort.cohortCode} · Phiên bản{' '}
              {current.version.versionNumber} ·{' '}
              {formatDecisionNumber(current.version.decisionNumber)}
            </Typography.Paragraph>
          ) : (
            !assignmentId && (
              <>
                <Form.Item
                  name="programVersionId"
                  label="Phiên bản ban hành"
                  rules={[
                    { required: true, message: 'Chọn phiên bản đã ban hành.' },
                  ]}
                >
                  <Select
                    showSearch={{ optionFilterProp: 'label' }}
                    options={versions.filter(isIssuedVersion).map((row) => ({
                      value: row.id,
                      label: `${row.versionNumber} [${VERSION_STATUS_LABELS[row.status]}] · ${formatDecisionNumber(row.decisionNumber)} · ${row.effectiveSemester ? `Hiệu lực từ HK ${row.effectiveSemester.semesterCode}` : 'Chưa có kỳ hiệu lực'}`,
                    }))}
                  />
                </Form.Item>
                <Form.Item
                  name="cohortIds"
                  label="Các khóa tuyển sinh áp dụng (có thể chọn nhiều khóa)"
                  extra={
                    alreadyAssignedByCohortId.size > 0
                      ? `Đã đánh dấu sẵn ${alreadyAssignedByCohortId.size} khóa đang áp dụng phiên bản này. Chọn thêm khóa mới cần gán.`
                      : undefined
                  }
                  rules={[
                    {
                      validator: async (_rule, value: string[] | undefined) => {
                        const newlySelected = (value ?? []).filter(
                          (id) => !alreadyAssignedByCohortId.has(id),
                        );
                        if (newlySelected.length > 0) return;
                        throw new Error(
                          alreadyAssignedByCohortId.size > 0
                            ? 'Chọn thêm ít nhất một khóa chưa được gán phiên bản này.'
                            : 'Chọn ít nhất một khóa.',
                        );
                      },
                    },
                  ]}
                >
                  <Checkbox.Group style={{ width: '100%' }}>
                    <Flex
                      wrap
                      gap="small"
                      style={{
                        maxHeight: 180,
                        overflowY: 'auto',
                        padding: '4px 0',
                      }}
                    >
                      {(cohorts.data ?? []).map((cohort) => {
                        const assigned = alreadyAssignedByCohortId.get(
                          cohort.id,
                        );
                        return (
                          <Tooltip
                            key={cohort.id}
                            title={
                              assigned
                                ? `Đã gán phiên bản ${assigned.version.versionNumber} từ HK ${assigned.fromSemester.semesterCode}. Để sửa kỳ hoặc vô hiệu hóa, thao tác trên bảng.`
                                : undefined
                            }
                          >
                            <Checkbox
                              value={cohort.id}
                              disabled={Boolean(assigned)}
                            >
                              {cohort.cohortCode} ({cohort.intakeYear})
                              {assigned ? ' · Đã gán' : ''}
                            </Checkbox>
                          </Tooltip>
                        );
                      })}
                    </Flex>
                  </Checkbox.Group>
                </Form.Item>
              </>
            )
          )}
          <Form.Item
            name="fromSemesterId"
            label="Từ học kỳ"
            extra={
              unchangedSemester && current
                ? `Đang giữ nguyên học kỳ hiện tại (${current.fromSemester.semesterCode}). Hãy chọn một học kỳ khác để thay đổi.`
                : undefined
            }
            rules={[
              { required: true, message: 'Chọn học kỳ có ngày bắt đầu.' },
            ]}
          >
            <SemesterSelect />
          </Form.Item>
          {!unavailable && !issue && selectedVersion && (
            <CohortAssignmentChoices
              analysis={analysis}
              version={selectedVersion}
              semester={selectedSemester}
              replace={replace}
              restore={restore}
              onReplace={setReplace}
              onRestore={setRestore}
            />
          )}
          {!unavailable && issue && (
            <Alert
              type="warning"
              showIcon
              title={issue}
              style={{ marginBottom: 16 }}
            />
          )}
        </Form>
        {reloadRequired && (
          <Button
            style={{ marginTop: 12 }}
            loading={reloading}
            onClick={() => void reload()}
          >
            Nạp lại dữ liệu
          </Button>
        )}
      </div>
    </Modal>
  );
}

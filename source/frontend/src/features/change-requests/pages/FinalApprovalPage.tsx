import { UploadOutlined } from '@ant-design/icons';
import {
  Alert,
  App,
  Button,
  Checkbox,
  DatePicker,
  Flex,
  Form,
  Input,
  Modal,
  Result,
  Typography,
  Upload,
} from 'antd';
import type { UploadFile } from 'antd';
import type { Dayjs } from 'dayjs';
import { useEffect, useMemo, useRef, useState } from 'react';
import { generatePath, Link, useNavigate, useParams } from 'react-router';
import { ROUTES } from '../../../routes';
import { ApiError } from '../../../shared/api/client';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import { CohortSelect } from '../../../shared/releases/CohortSelect';
import { SemesterSelect } from '../../../shared/releases/SemesterSelect';
import {
  useCohorts,
  useSemesters,
} from '../../../shared/releases/useReleaseOptions';
import {
  isBeforeCohortIntake,
  todayInVietnam,
} from '../../../shared/releases/semesters';
import {
  AssignmentSummary,
  FinalApprovalPreview,
  RESTORE_INSTRUCTIONS,
} from '../components/FinalApprovalPreview';
import {
  FINAL_APPROVAL_BUTTON,
  FINAL_APPROVAL_TITLE,
  FINAL_APPROVE_CONFIRM_BODY,
  FINAL_APPROVE_CONFIRM_TITLE,
} from '../constants/approvalLabels';
import {
  useAttachApprovalDecision,
  useFinalApprovalPreview,
  useFinalApprove,
} from '../hooks/useApprovals';
import {
  BackLink,
  PageHeader,
  PageSkeleton,
} from '../../../shared/design-system';

interface Values {
  decisionNumber?: string;
  signedDate: Dayjs;
  effectiveSemesterId: string;
  cohortIds?: string[];
  remark?: string;
  allowPastSemester?: boolean;
}

interface ConfirmSnapshot {
  decisionNumber?: string;
  signedDate: Dayjs;
  effectiveSemesterId: string;
  cohortIds: string[];
  remark?: string;
  allowPastSemester?: boolean;
  expectedImpactRevision?: string;
  expectedReplacedAssignmentIds?: string[];
  assignmentSignature: string;
}

interface AcceptedConflictScope {
  impactRevision: string | undefined;
  conflictSignature: string;
}

const API_DATE_FORMAT = 'YYYY-MM-DD';
const DECISION_NUMBER_MAX = 100;
const REMARK_MAX = 2000;

// MH-43 (US-072): the academic office's decision. The preview is not an authorisation; a 409 (someone else decided, the
// base moved, a check failed) refreshes it and nothing is shown as approved until the server says so.
export function FinalApprovalPage() {
  const { requestId = '' } = useParams();
  // React Router reuses this page across IDs. Keep the form, signed file and
  // confirmation bound to a single request.
  return <FinalApprovalForm key={requestId} requestId={requestId} />;
}

interface FinalApprovalFormProps {
  requestId: string;
}

function FinalApprovalForm({ requestId }: FinalApprovalFormProps) {
  const navigate = useNavigate();
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  // Form.useWatch batches updates into the next task. Capture the scope synchronously
  // so even an immediate submit confirms the same pairs the form will send.
  const [effectiveSemesterId, setSemesterId] = useState<string>();
  const [cohortIds, setCohortIds] = useState<string[]>();
  const { data: cohorts = [] } = useCohorts();
  const allowPastSemester = Form.useWatch('allowPastSemester', form);
  const [acceptedConflicts, setAcceptedConflicts] =
    useState<AcceptedConflictScope | null>(null);
  const [todayVN, setTodayVN] = useState(() => todayInVietnam());
  const [confirming, setConfirming] = useState<ConfirmSnapshot | null>(null);
  const [approvalFile, setApprovalFile] = useState<UploadFile | null>(null);
  const submitting = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const preview = useFinalApprovalPreview(requestId);
  const attachDecision = useAttachApprovalDecision(requestId);
  const { data: semesters = [] } = useSemesters();
  const approve = useFinalApprove(requestId);
  const back = generatePath(ROUTES.changeRequestDetail, { requestId });
  const previewData = preview.data;
  const defaultSemesterId = previewData?.effectiveSemester?.id;
  const defaultCohortIds = useMemo(
    () =>
      previewData?.canAssignCohorts
        ? previewData.targetCohorts.map((row) => row.id)
        : [],
    [previewData],
  );

  // Keep AntD Form inputs synchronized with refetched preview defaults when the user has not edited them.
  useEffect(() => {
    if (!previewData) return;
    if (effectiveSemesterId === undefined) {
      form.setFieldValue('effectiveSemesterId', defaultSemesterId ?? undefined);
    }
  }, [previewData, effectiveSemesterId, defaultSemesterId, form]);

  useEffect(() => {
    if (!previewData) return;
    if (cohortIds === undefined) {
      form.setFieldValue('cohortIds', defaultCohortIds);
    }
  }, [previewData, cohortIds, defaultCohortIds, form]);

  if (preview.isPending)
    return (
      <Flex vertical gap="middle">
        <BackLink to={back}>Về đề xuất</BackLink>
        <PageHeader title={FINAL_APPROVAL_TITLE} />
        <Typography.Text role="status">
          Đang kiểm tra các chương trình bị ảnh hưởng…
        </Typography.Text>
        <PageSkeleton />
      </Flex>
    );
  if (!preview.data) {
    const refused =
      preview.error instanceof ApiError && preview.error.status === 403;
    return (
      <Result
        status={refused ? '403' : 'warning'}
        title={
          refused
            ? 'Bạn không có phần duyệt cuối của đề xuất này.'
            : errorMessage(
                preview.error,
                'Đề xuất không còn chờ phê duyệt cuối.',
              )
        }
        extra={<Link to={back}>Về đề xuất</Link>}
      />
    );
  }
  const data = preview.data;
  const selectedSemesterId = effectiveSemesterId ?? data.effectiveSemester?.id;
  const selectedSemester =
    semesters.find((semester) => semester.id === selectedSemesterId) ??
    (data.effectiveSemester?.id === selectedSemesterId
      ? data.effectiveSemester
      : null);
  const semesterStarted =
    !!selectedSemester?.startDate && selectedSemester.startDate <= todayVN;
  const missingStartDate = selectedSemester?.startDate === null;
  const hasProgramWarnings = data.affectedPrograms.some(
    (program) =>
      program.consistencyIssues.some((issue) => issue.severity === 'ERROR') ||
      program.syllabusIssues.length > 0,
  );
  const unreviewed = data.unreviewedProgramCodes ?? [];
  const selectedIds = data.canAssignCohorts
    ? (cohortIds ?? defaultCohortIds)
    : [];
  const cohortById = new Map(
    [...data.targetCohorts, ...cohorts].map((row) => [row.id, row]),
  );
  const cohortNames = new Map(
    [...cohortById.entries()].map(([id, row]) => [id, row.cohortCode]),
  );
  const programCount = data.affectedPrograms.length;
  // assignmentStarts contains only enabled schedules, including future starts.
  const starts = data.assignmentStarts ?? [];
  const startDate = selectedSemester?.startDate;
  const activeByPair = new Map<string, (typeof starts)[number]>();
  for (const row of starts) {
    if (!startDate || row.startDate > startDate) continue;
    const key = `${row.programId}:${row.cohortId}`;
    const existing = activeByPair.get(key);
    if (!existing || row.startDate > existing.startDate)
      activeByPair.set(key, row);
  }
  const isFanOut =
    data.kind === 'SYLLABUS' ||
    (data.kind === 'AUTHORED' && data.affectedPrograms.length > 0);
  const plannedPairs = data.affectedPrograms.flatMap((program) =>
    selectedIds
      .filter(
        (id) => !isFanOut || activeByPair.has(`${program.programId}:${id}`),
      )
      .map((cohortId) => ({
        programId: program.programId,
        previousId: activeByPair.get(`${program.programId}:${cohortId}`)
          ?.assignmentId,
        cohortId,
        cohortCode: cohortNames.get(cohortId) ?? cohortId,
      })),
  );
  const pairKeys = new Set(
    plannedPairs.map((pair) => `${pair.programId}:${pair.cohortId}`),
  );
  const matchedIds = new Set(plannedPairs.map((pair) => pair.cohortId));
  const skipped = selectedIds
    .filter((id) => !matchedIds.has(id))
    .map((id) => cohortNames.get(id) ?? id);
  const startsBeforeBase = !!(
    data.earliestStartDate &&
    selectedSemester?.startDate &&
    selectedSemester.startDate < data.earliestStartDate
  );
  const beforeIntakeCohorts = [...cohortById.values()]
    .filter(
      (cohort) =>
        matchedIds.has(cohort.id) &&
        isBeforeCohortIntake(startDate, cohort.intakeYear),
    )
    .map((cohort) => cohort.cohortCode);
  const conflicts = starts.filter(
    (row) =>
      pairKeys.has(`${row.programId}:${row.cohortId}`) &&
      (row.startDate === startDate ||
        (!!row.fromSemesterId && row.fromSemesterId === selectedSemesterId)),
  );
  const conflictIds = conflicts
    .flatMap((row) => (row.assignmentId ? [row.assignmentId] : []))
    .sort();
  const hasAllIds = conflictIds.length === conflicts.length;
  const conflictSignature = JSON.stringify(conflictIds);
  if (
    acceptedConflicts !== null &&
    (acceptedConflicts.conflictSignature !== conflictSignature ||
      acceptedConflicts.impactRevision !== data.impactRevision)
  ) {
    setAcceptedConflicts(null);
  }
  const assignmentStartsSignature = starts
    .map((row) => [
      row.assignmentId ?? '',
      row.programId,
      row.cohortId,
      row.fromSemesterId,
      row.startDate,
      row.statusRevision ?? null,
    ])
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  const assignmentSignature = JSON.stringify([
    selectedSemesterId,
    startDate,
    [...selectedIds].sort(),
    data.affectedPrograms.map((p) => [
      p.programId,
      p.baseVersionNumber,
      p.nextVersionNumber,
      p.droppedCloLinks,
    ]),
    [...pairKeys].sort(),
    conflictIds,
    assignmentStartsSignature,
  ]);
  const replaceSameSemester =
    hasAllIds &&
    conflicts.length > 0 &&
    acceptedConflicts !== null &&
    acceptedConflicts.conflictSignature === conflictSignature &&
    acceptedConflicts.impactRevision === data.impactRevision;
  const canAllowPast = data.canAllowPastSemester && !data.hasGradingChanges;
  const renderSummary = (showRiskNote: boolean) =>
    selectedSemester?.startDate && (programCount || data.canAssignCohorts) ? (
      <AssignmentSummary
        requestId={requestId}
        pairs={plannedPairs}
        skipped={skipped}
        affectedPrograms={data.affectedPrograms}
        conflicts={conflicts}
        effectiveSemester={selectedSemester}
        semesters={semesters}
        semesterStarted={semesterStarted}
        canAllowPast={canAllowPast}
        replacing={replaceSameSemester}
        showRiskNote={showRiskNote}
      />
    ) : null;
  const summary = renderSummary(false);
  const modalSummary = renderSummary(true);
  const previewChanged =
    confirming !== null &&
    (confirming.expectedImpactRevision !== data.impactRevision ||
      confirming.assignmentSignature !== assignmentSignature);
  const previewBlocked = preview.isError || preview.isFetching;
  const approvalBlocked =
    previewBlocked ||
    previewChanged ||
    unreviewed.length > 0 ||
    startsBeforeBase ||
    beforeIntakeCohorts.length > 0 ||
    (conflicts.length > 0 && !replaceSameSemester) ||
    data.stale ||
    missingStartDate ||
    (semesterStarted && (!canAllowPast || !allowPastSemester));

  async function submit(snapshot: ConfirmSnapshot) {
    if (submitting.current || approvalBlocked) return;
    submitting.current = true;
    setIsSubmitting(true);
    try {
      if (approvalFile?.originFileObj && approvalFile.status !== 'done') {
        const uploaded = await attachDecision(approvalFile.originFileObj);
        setApprovalFile({ ...approvalFile, uid: uploaded.id, status: 'done' });
      }
      await approve.mutateAsync({
        decisionNumber: snapshot.decisionNumber?.trim() || null,
        signedDate: snapshot.signedDate.format(API_DATE_FORMAT),
        effectiveSemesterId: snapshot.effectiveSemesterId,
        remark: snapshot.remark,
        allowPastSemester: canAllowPast
          ? Boolean(snapshot.allowPastSemester)
          : undefined,
        expectedImpactRevision: snapshot.expectedImpactRevision,
        // Always send the exact cohort scope captured at confirmation time.
        cohortIds: snapshot.cohortIds,
        replaceSameSemesterAssignments: snapshot.expectedReplacedAssignmentIds
          ?.length
          ? true
          : undefined,
        expectedReplacedAssignmentIds: snapshot.expectedReplacedAssignmentIds,
      });
      void message.success('Đã phê duyệt cuối và ban hành.');
      void navigate(back);
    } catch (error) {
      const labels =
        error instanceof ApiError
          ? (error.details ?? []).map((detail) => detail.field).join('; ')
          : '';
      void message.error(
        [errorMessage(error, 'Không phê duyệt được.'), labels]
          .filter(Boolean)
          .join(' — '),
      );
      await preview.refetch();
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
      setConfirming(null);
    }
  }

  return (
    <Flex vertical gap="middle">
      <BackLink to={back}>Đề xuất {data.requestCode}</BackLink>
      <PageHeader title={FINAL_APPROVAL_TITLE} />
      {preview.isError && (
        <Alert
          type="error"
          showIcon
          title="Không thể tải lại bản xem trước phê duyệt cuối"
          description={errorMessage(
            preview.error,
            'Dữ liệu xem trước có thể đã cũ. Hãy tải lại trước khi phê duyệt.',
          )}
          action={
            <Button
              size="small"
              loading={preview.isFetching}
              onClick={() => void preview.refetch()}
            >
              Tải lại bản xem trước
            </Button>
          }
        />
      )}
      {unreviewed.length > 0 && (
        <Alert
          type="error"
          showIcon
          title={`Chưa thể ban hành · ${unreviewed.length} CTĐT thiếu bước duyệt`}
          description={`Có CTĐT chưa qua đủ bước duyệt của Giám đốc CTĐT/Khoa: ${unreviewed.join(', ')}. Hãy trả lại đề xuất để trình duyệt bổ sung.`}
        />
      )}
      {hasProgramWarnings && (
        <Alert
          type="warning"
          showIcon
          title="Lưu ý về khung và đề cương"
          description="Một số CTĐT còn thiếu mục trong khung hoặc đề cương (chỉ nhắc nhở, không chặn phê duyệt)."
        />
      )}
      <FinalApprovalPreview preview={data} />
      <Form<Values>
        form={form}
        layout="vertical"
        style={{ maxWidth: 880 }}
        initialValues={{
          effectiveSemesterId: defaultSemesterId ?? undefined,
          cohortIds: defaultCohortIds,
          allowPastSemester: false,
        }}
        onFinish={(values) => {
          if (approvalBlocked || submitting.current || !selectedSemesterId)
            return;
          setConfirming({
            decisionNumber: values.decisionNumber,
            signedDate: values.signedDate,
            effectiveSemesterId: selectedSemesterId,
            cohortIds: selectedIds.filter((id) => matchedIds.has(id)),
            remark: values.remark,
            allowPastSemester: values.allowPastSemester,
            expectedImpactRevision: data.impactRevision,
            assignmentSignature,
            expectedReplacedAssignmentIds: replaceSameSemester
              ? conflictIds
              : undefined,
          });
        }}
      >
        <Form.Item
          style={{ maxWidth: 520 }}
          name="decisionNumber"
          label="Văn bản phê duyệt"
          extra="Không bắt buộc (có thể để trống đối với điều chỉnh đề cương hoặc khung không ban hành quyết định riêng)."
          rules={[{ max: DECISION_NUMBER_MAX }]}
        >
          <Input placeholder="Ví dụ: 123/QĐ-ĐHBK hoặc để trống" />
        </Form.Item>
        <Form.Item
          style={{ maxWidth: 520 }}
          name="signedDate"
          label="Ngày phê duyệt"
          rules={[{ required: true, message: 'Chọn ngày phê duyệt.' }]}
        >
          <DatePicker format="DD/MM/YYYY" />
        </Form.Item>
        <Form.Item
          style={{ maxWidth: 520 }}
          label="Tệp văn bản đã được phê duyệt (PDF, DOCX, ảnh scan)"
          extra="Tải lên bản scan văn bản đã được ký duyệt để Khoa và các đơn vị tra cứu."
        >
          {approvalFile?.status === 'done' ? (
            <Alert
              type="info"
              showIcon
              title={`Đã đính kèm ${approvalFile.name}`}
              description="Tệp đã lưu trong hồ sơ đề xuất. Khi phê duyệt lại, hệ thống sẽ dùng tệp này."
            />
          ) : (
            <Upload
              disabled={isSubmitting}
              maxCount={1}
              accept=".pdf,.docx,.png,.jpg,.jpeg"
              fileList={approvalFile ? [approvalFile] : []}
              beforeUpload={(file) => {
                setApprovalFile({
                  uid: file.uid,
                  name: file.name,
                  originFileObj: file,
                });
                return false;
              }}
              onRemove={() => setApprovalFile(null)}
            >
              <Button icon={<UploadOutlined />}>
                Chọn tệp văn bản ký duyệt
              </Button>
            </Upload>
          )}
          {approvalFile && !approvalFile.status && !isSubmitting && (
            <Typography.Text type="secondary">
              Chờ tải lên khi xác nhận phê duyệt
            </Typography.Text>
          )}
        </Form.Item>
        <Form.Item
          style={{ maxWidth: 520 }}
          name="effectiveSemesterId"
          label="Học kỳ hiệu lực"
          validateStatus={missingStartDate ? 'error' : undefined}
          help={
            missingStartDate
              ? 'Học kỳ đề xuất chưa có ngày bắt đầu. Chọn học kỳ khác hoặc cập nhật ngày bắt đầu trước khi phê duyệt.'
              : undefined
          }
          rules={[{ required: true, message: 'Chọn học kỳ hiệu lực.' }]}
        >
          <SemesterSelect
            onChange={(id) => {
              setSemesterId(id);
              setTodayVN(todayInVietnam());
              form.setFieldValue('allowPastSemester', false);
              setAcceptedConflicts(null);
            }}
          />
        </Form.Item>
        {startsBeforeBase && (
          <Alert
            type="error"
            showIcon
            title="Học kỳ hiệu lực sớm hơn phiên bản đang chờ áp dụng"
            description={`Một số CTĐT đã có phiên bản hẹn áp dụng muộn hơn. Hãy chọn học kỳ bắt đầu từ ${data.earliestStartDate?.split('-').reverse().join('/')} trở đi.`}
            style={{ marginBottom: 16 }}
          />
        )}
        {data.canAssignCohorts && (
          <Form.Item
            style={{ maxWidth: 520 }}
            name="cohortIds"
            label="Khóa áp dụng"
            extra={
              isFanOut
                ? 'Hệ thống tự áp dụng cho các CTĐT mà khóa đã chọn đang theo học. Có thể bỏ trống nếu chỉ muốn ban hành phiên bản mới rồi gán khóa sau.'
                : 'Có thể bỏ trống nếu chỉ muốn ban hành phiên bản mới rồi gán khóa sau.'
            }
          >
            <CohortSelect
              onChange={(ids) => {
                setCohortIds(ids);
                setAcceptedConflicts(null);
              }}
            />
          </Form.Item>
        )}
        {summary}
        {data.canAssignCohorts && beforeIntakeCohorts.length > 0 && (
          <Alert
            type="error"
            showIcon
            title="Học kỳ hiệu lực sớm hơn năm tuyển sinh của khóa"
            description={`Khóa ${beforeIntakeCohorts.join(', ')} chưa nhập học ở học kỳ ${selectedSemester?.semesterCode ?? ''}. Hãy chọn học kỳ từ năm tuyển sinh của khóa trở đi hoặc bỏ chọn khóa này.`}
            style={{ marginBottom: 16 }}
          />
        )}
        {(data.kind === 'SYLLABUS' || data.kind === 'AUTHORED') &&
          !programCount &&
          data.targetCohorts.length > 0 && (
            <Alert
              type="info"
              showIcon
              title={
                data.kind === 'SYLLABUS'
                  ? 'Hiện không có CTĐT nào đang dùng học phần này. Hệ thống sẽ chỉ ban hành đề cương mới, không gán khóa.'
                  : 'Hiện không có CTĐT nào đang dùng học phần này. Hệ thống sẽ chỉ cập nhật danh mục học phần, không gán khóa.'
              }
              style={{ marginBottom: 16 }}
            />
          )}
        <Form.Item
          style={{ maxWidth: 520 }}
          name="remark"
          label="Ghi chú"
          rules={[{ max: REMARK_MAX }]}
        >
          <Input.TextArea rows={2} maxLength={REMARK_MAX} />
        </Form.Item>
        {((data.canAssignCohorts && conflicts.length > 0) || semesterStarted) && (
          <Alert
            type={semesterStarted && !canAllowPast ? 'error' : 'warning'}
            showIcon
            style={{ marginBottom: 16 }}
            title={
              data.canAssignCohorts && conflicts.length > 0 && semesterStarted
                ? 'Cần xác nhận trước khi phê duyệt cuối'
                : semesterStarted
                  ? 'Học kỳ đã chọn đã bắt đầu'
                  : `Khóa đã chọn đang học phiên bản cũ tại HK ${selectedSemester?.semesterCode ?? ''}`
            }
            description={
              <Flex vertical gap={8} style={{ marginTop: 4 }}>
                {data.canAssignCohorts && conflicts.length > 0 && (
                  <Flex vertical gap={4}>
                    <span>
                      <strong>
                        Có {conflicts.length} CTĐT đã gán phiên bản cũ cho khóa
                        tại HK {selectedSemester?.semesterCode ?? ''}.
                      </strong>{' '}
                      Mỗi khóa chỉ theo học 1 phiên bản trong cùng một học kỳ —
                      bạn có thể chọn học kỳ khác, bỏ bớt khóa, hoặc tích thay
                      thế sang bản mới (lịch cũ vẫn được lưu).
                    </span>
                    {!hasAllIds ? (
                      <Typography.Text type="danger">
                        Thiếu mã lịch cần thay thế. Hãy tải lại trang trước khi
                        xác nhận.
                      </Typography.Text>
                    ) : (
                      <>
                        <Checkbox
                          checked={replaceSameSemester}
                          onChange={(event) =>
                            setAcceptedConflicts(
                              event.target.checked
                                ? {
                                    impactRevision: data.impactRevision,
                                    conflictSignature,
                                  }
                                : null,
                            )
                          }
                        >
                          Thay thế phiên bản cũ của các khóa bị trùng trong học
                          kỳ này
                        </Checkbox>
                        {!replaceSameSemester && (
                          <Typography.Text
                            type="secondary"
                            style={{ fontSize: 12.5 }}
                          >
                            {RESTORE_INSTRUCTIONS}
                          </Typography.Text>
                        )}
                      </>
                    )}
                  </Flex>
                )}
                {semesterStarted && (
                  <Flex vertical gap={4}>
                    <span>
                      {canAllowPast ? (
                        <>
                          <strong>
                            Học kỳ {selectedSemester?.semesterCode ?? ''} đã bắt
                            đầu.
                          </strong>{' '}
                          Phiên bản mới sẽ có hiệu lực ngay lập tức khi phê
                          duyệt.
                        </>
                      ) : (
                        'Thay đổi công thức tính điểm không được áp dụng cho học kỳ đã bắt đầu. Hãy chọn một học kỳ sắp tới.'
                      )}
                    </span>
                    {canAllowPast && (
                      <Form.Item
                        name="allowPastSemester"
                        valuePropName="checked"
                        style={{ marginBottom: 0 }}
                      >
                        <Checkbox>
                          Cho phép ban hành vào học kỳ đã bắt đầu
                        </Checkbox>
                      </Form.Item>
                    )}
                  </Flex>
                )}
              </Flex>
            }
          />
        )}
        <Button
          type="primary"
          htmlType="submit"
          disabled={approvalBlocked}
          loading={isSubmitting}
        >
          {FINAL_APPROVAL_BUTTON}
        </Button>
      </Form>
      <Modal
        open={confirming !== null}
        centered
        width={780}
        destroyOnHidden
        title={FINAL_APPROVE_CONFIRM_TITLE}
        okText="Phê duyệt cuối"
        cancelText="Hủy"
        confirmLoading={isSubmitting}
        closable={!isSubmitting}
        mask={{ closable: !isSubmitting }}
        keyboard={!isSubmitting}
        cancelButtonProps={{ disabled: isSubmitting }}
        okButtonProps={{ disabled: isSubmitting || approvalBlocked }}
        styles={{ body: { maxHeight: '65vh', overflowY: 'auto', paddingRight: 4 } }}
        onOk={() => confirming && void submit(confirming)}
        onCancel={() => {
          if (!submitting.current) setConfirming(null);
        }}
      >
        <Typography.Paragraph>
          {FINAL_APPROVE_CONFIRM_BODY}
        </Typography.Paragraph>
        {preview.isError && (
          <Alert
            type="error"
            showIcon
            title="Không thể tải lại bản xem trước phê duyệt cuối. Hãy đóng hộp thoại và tải lại trước khi duyệt."
          />
        )}
        {previewChanged && (
          <Alert
            type="error"
            showIcon
            title="Danh sách CTĐT bị ảnh hưởng vừa thay đổi. Hãy đóng hộp thoại và kiểm tra lại trước khi duyệt."
          />
        )}
        {confirming && (
          <Typography.Paragraph>
            <strong>
              {confirming.decisionNumber?.trim() || 'Không có văn bản riêng'}
            </strong>{' '}
            · Ngày phê duyệt {confirming.signedDate.format('DD/MM/YYYY')} · HK{' '}
            {selectedSemester?.semesterCode}
          </Typography.Paragraph>
        )}
        {modalSummary}
        {approvalFile && (
          <Typography.Paragraph>
            {approvalFile.status === 'done'
              ? `Dùng tệp đã đính kèm ${approvalFile.name}.`
              : `Tệp ${approvalFile.name} sẽ được lưu vào hồ sơ trước khi phê duyệt và không thể gỡ sau khi tải lên.`}
          </Typography.Paragraph>
        )}
      </Modal>
    </Flex>
  );
}

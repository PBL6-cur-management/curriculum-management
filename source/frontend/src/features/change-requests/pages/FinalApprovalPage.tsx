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
import { useRef, useState } from 'react';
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
import { FinalApprovalPreview } from '../components/FinalApprovalPreview';
import {
  COURSE_CHANGE_NOTICE,
  COURSE_CHANGE_TYPES,
} from '../constants/courseChangeNotice';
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
  expectedImpactRevision?: string;
  decisionNumber?: string;
  signedDate: Dayjs;
  effectiveSemesterId: string;
  cohortIds?: string[];
  remark?: string;
  allowPastSemester?: boolean;
  replaceSameSemesterAssignments?: boolean;
}

const API_DATE_FORMAT = 'YYYY-MM-DD';
const VIETNAM_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
});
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
  const effectiveSemesterId = Form.useWatch('effectiveSemesterId', form);
  const cohortIds = Form.useWatch('cohortIds', form);
  const { data: cohorts = [] } = useCohorts();
  const allowPastSemester = Form.useWatch('allowPastSemester', form);
  const replaceSameSemester = Form.useWatch(
    'replaceSameSemesterAssignments',
    form,
  );
  const [todayVN, setTodayVN] = useState(() =>
    VIETNAM_DATE_FORMATTER.format(new Date()),
  );
  const [confirming, setConfirming] = useState<Values | null>(null);
  const [approvalFile, setApprovalFile] = useState<UploadFile | null>(null);
  const submitting = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const preview = useFinalApprovalPreview(requestId);
  const attachDecision = useAttachApprovalDecision(requestId);
  const { data: semesters = [] } = useSemesters();
  const approve = useFinalApprove(requestId);
  const back = generatePath(ROUTES.changeRequestDetail, { requestId });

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
    ? (cohortIds ?? data.targetCohorts.map((row) => row.id))
    : [];
  const cohortById = new Map(
    [...data.targetCohorts, ...cohorts].map((row) => [row.id, row]),
  );
  const cohortNames = new Map(
    [...cohortById.entries()].map(([id, row]) => [id, row.cohortCode]),
  );
  const programIdByCode = new Map(
    data.affectedPrograms.map((row) => [row.programCode, row.programId]),
  );
  const assignedCohortSet = new Set(data.assignedCohortIds ?? []);
  const enrolledKeys = new Set(
    (data.enrolledProgramCohorts ?? []).map(
      (row) => `${row.programId}:${row.cohortId}`,
    ),
  );
  const willAssignPair = (programId: string, cohortId: string) => {
    if (data.kind !== 'SYLLABUS') return true;
    if (!assignedCohortSet.has(cohortId)) return true;
    return enrolledKeys.has(`${programId}:${cohortId}`);
  };
  const plannedPairs = data.affectedPrograms.flatMap((program) =>
    selectedIds
      .filter((cohortId) => willAssignPair(program.programId, cohortId))
      .map((cohortId) => ({
        programId: program.programId,
        programCode: program.programCode,
        cohortId,
      })),
  );
  const matchedProgramCount = new Set(
    plannedPairs.map((pair) => pair.programId),
  ).size;
  const programCount = data.affectedPrograms.length;
  const skippedProgramCount = programCount - matchedProgramCount;
  const startsBeforeBase = !!(
    data.earliestStartDate &&
    selectedSemester?.startDate &&
    selectedSemester.startDate < data.earliestStartDate
  );
  const academicStartYear = selectedSemester
    ? Number(selectedSemester.academicYear.slice(0, 4))
    : Number.NaN;
  const beforeIntakeCohorts =
    selectedSemester?.startDate && plannedPairs.length > 0
      ? [
          ...new Set(
            plannedPairs
              .map((pair) => cohortById.get(pair.cohortId))
              .filter(
                (cohort): cohort is NonNullable<typeof cohort> =>
                  cohort !== undefined &&
                  ((Number.isFinite(academicStartYear) &&
                    academicStartYear < cohort.intakeYear) ||
                    selectedSemester.startDate! < `${cohort.intakeYear}-01-01`),
              )
              .map((cohort) => cohort.cohortCode),
          ),
        ]
      : [];
  const conflicts = new Set(
    (data.assignmentStarts ?? [])
      .filter((row) => {
        if (row.startDate !== selectedSemester?.startDate) return false;
        if (!selectedIds.includes(row.cohortId)) return false;
        const pid = row.programId || programIdByCode.get(row.programCode) || '';
        return pid ? willAssignPair(pid, row.cohortId) : true;
      })
      .map(
        (row) =>
          `${row.programCode} (${cohortNames.get(row.cohortId) ?? row.cohortId})`,
      ),
  );
  const assignmentSummary = !selectedIds.length
    ? 'Chỉ ban hành phiên bản mới, chưa gán khóa tuyển sinh (có thể gán sau ở trang Khóa tuyển sinh).'
    : plannedPairs.length === 0
      ? 'Các khóa đã chọn hiện không theo học CTĐT nào trong danh sách trên — chỉ ban hành phiên bản mới, không gán khóa.'
      : data.kind === 'SYLLABUS' && skippedProgramCount > 0
        ? `Áp dụng cho ${matchedProgramCount}/${programCount} CTĐT mà các khóa đã chọn đang theo học (${plannedPairs.length} mục; bỏ qua ${skippedProgramCount} CTĐT không thuộc khóa này).`
        : `Áp dụng cho ${matchedProgramCount} CTĐT × ${selectedIds.length} khóa (${plannedPairs.length} mục).`;
  const previewChanged =
    confirming !== null &&
    confirming.expectedImpactRevision !== data.impactRevision;
  const approvalBlocked =
    previewChanged ||
    unreviewed.length > 0 ||
    startsBeforeBase ||
    beforeIntakeCohorts.length > 0 ||
    (conflicts.size > 0 && !replaceSameSemester) ||
    data.stale ||
    missingStartDate ||
    (semesterStarted && (!data.canAllowPastSemester || !allowPastSemester));

  async function submit(values: Values) {
    if (submitting.current || approvalBlocked) return;
    submitting.current = true;
    setIsSubmitting(true);
    try {
      if (approvalFile?.originFileObj && approvalFile.status !== 'done') {
        const uploaded = await attachDecision(approvalFile.originFileObj);
        setApprovalFile({ ...approvalFile, uid: uploaded.id, status: 'done' });
      }
      await approve.mutateAsync({
        decisionNumber: values.decisionNumber?.trim() || null,
        signedDate: values.signedDate.format(API_DATE_FORMAT),
        effectiveSemesterId: values.effectiveSemesterId,
        remark: values.remark,
        allowPastSemester: data.canAllowPastSemester
          ? Boolean(values.allowPastSemester)
          : undefined,
        expectedImpactRevision: values.expectedImpactRevision,
        // Omitting the field would reuse proposed cohorts even if there is no target left.
        cohortIds: data.canAssignCohorts ? (values.cohortIds ?? []) : [],
        replaceSameSemesterAssignments:
          conflicts.size > 0
            ? Boolean(values.replaceSameSemesterAssignments)
            : undefined,
      });
      void message.success('Đã phê duyệt cuối và ban hành.');
      void navigate(back);
    } catch (error) {
      void preview.refetch();
      const labels =
        error instanceof ApiError
          ? (error.details ?? []).map((detail) => detail.field).join('; ')
          : '';
      void message.error(
        [errorMessage(error, 'Không phê duyệt được.'), labels]
          .filter(Boolean)
          .join(' — '),
      );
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
      {COURSE_CHANGE_TYPES.includes(data.requestType) && (
        <Alert type="warning" showIcon title={COURSE_CHANGE_NOTICE} />
      )}
      <Form<Values>
        form={form}
        layout="vertical"
        style={{ maxWidth: 560 }}
        initialValues={{
          effectiveSemesterId: data.effectiveSemester?.id ?? undefined,
          cohortIds: data.targetCohorts.map((cohort) => cohort.id),
          allowPastSemester: false,
          replaceSameSemesterAssignments: false,
        }}
        onFinish={(values) => {
          if (!approvalBlocked && !submitting.current)
            setConfirming({
              ...values,
              expectedImpactRevision: data.impactRevision,
            });
        }}
      >
        <Form.Item
          name="decisionNumber"
          label="Văn bản phê duyệt"
          extra="Không bắt buộc (có thể để trống đối với điều chỉnh đề cương hoặc khung không ban hành quyết định riêng)."
          rules={[{ max: DECISION_NUMBER_MAX }]}
        >
          <Input placeholder="Ví dụ: 123/QĐ-ĐHBK hoặc để trống" />
        </Form.Item>
        <Form.Item
          name="signedDate"
          label="Ngày phê duyệt"
          rules={[{ required: true, message: 'Chọn ngày phê duyệt.' }]}
        >
          <DatePicker format="DD/MM/YYYY" />
        </Form.Item>
        <Form.Item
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
            onChange={() => {
              setTodayVN(VIETNAM_DATE_FORMATTER.format(new Date()));
              form.setFieldValue('allowPastSemester', false);
              form.setFieldValue('replaceSameSemesterAssignments', false);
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
          <>
            <Form.Item
              name="cohortIds"
              label="Khóa áp dụng"
              extra={
                data.kind === 'SYLLABUS'
                  ? 'Hệ thống tự áp dụng cho các CTĐT mà khóa đã chọn đang theo học. Có thể bỏ trống nếu chỉ muốn ban hành phiên bản mới rồi gán khóa sau.'
                  : 'Có thể bỏ trống nếu chỉ muốn ban hành phiên bản mới rồi gán khóa sau.'
              }
            >
              <CohortSelect
                onChange={() => {
                  form.setFieldValue('replaceSameSemesterAssignments', false);
                }}
              />
            </Form.Item>
            <Typography.Paragraph strong aria-live="polite">
              {assignmentSummary}
            </Typography.Paragraph>
            {beforeIntakeCohorts.length > 0 && (
              <Alert
                type="error"
                showIcon
                title="Học kỳ hiệu lực sớm hơn năm tuyển sinh của khóa"
                description={`Khóa ${beforeIntakeCohorts.join(', ')} chưa nhập học ở học kỳ ${selectedSemester?.semesterCode ?? ''}. Hãy chọn học kỳ từ năm tuyển sinh của khóa trở đi hoặc bỏ chọn khóa này.`}
                style={{ marginBottom: 16 }}
              />
            )}
            {conflicts.size > 0 && (
              <>
                <Alert
                  type="warning"
                  showIcon
                  title={`Có ${conflicts.size} lịch áp dụng bị trùng trong cùng học kỳ ${selectedSemester?.semesterCode ?? ''}`}
                  description={`Các CTĐT và khóa sau đã có phiên bản bắt đầu ngay từ học kỳ này: ${[...conflicts].sort().join(', ')}. Bạn nên chọn học kỳ sau, bỏ bớt khóa trùng, hoặc tích xác nhận thay thế bên dưới nếu cần áp dụng ngay trong kỳ này.`}
                  style={{ marginBottom: 12 }}
                />
                <Form.Item
                  name="replaceSameSemesterAssignments"
                  valuePropName="checked"
                >
                  <Checkbox>
                    Thay thế phiên bản cũ của các khóa bị trùng trong học kỳ này
                    (bản cũ sẽ tạm ẩn, vẫn khôi phục được)
                  </Checkbox>
                </Form.Item>
              </>
            )}
          </>
        )}
        {data.kind === 'SYLLABUS' &&
          !programCount &&
          data.targetCohorts.length > 0 && (
            <Alert
              type="info"
              showIcon
              title="Hiện không có CTĐT nào đang dùng học phần này. Hệ thống sẽ chỉ ban hành đề cương mới, không gán khóa."
              style={{ marginBottom: 16 }}
            />
          )}
        <Form.Item name="remark" label="Ghi chú" rules={[{ max: REMARK_MAX }]}>
          <Input.TextArea rows={2} maxLength={REMARK_MAX} />
        </Form.Item>
        {semesterStarted && (
          <Alert
            type="warning"
            showIcon
            title="Học kỳ đã chọn đã bắt đầu"
            description={
              data.canAllowPastSemester
                ? 'Nếu cần áp dụng khẩn cấp ngay trong học kỳ đang diễn ra, hãy tích ô xác nhận bên dưới.'
                : 'Thay đổi công thức tính điểm không được áp dụng cho học kỳ đã bắt đầu. Hãy chọn một học kỳ sắp tới.'
            }
            style={{ marginBottom: 16 }}
          />
        )}
        {data.canAllowPastSemester && (
          <Form.Item name="allowPastSemester" valuePropName="checked">
            <Checkbox>Cho phép ban hành vào học kỳ đã bắt đầu</Checkbox>
          </Form.Item>
        )}
        {semesterStarted && allowPastSemester && (
          <Alert
            type="warning"
            showIcon
            title="Xác nhận ban hành vào học kỳ đang diễn ra"
            description="Phiên bản mới sẽ có hiệu lực ngay trong học kỳ đã bắt đầu. Hãy đảm bảo việc cập nhật khẩn cấp này đã được đơn vị thống nhất."
            style={{ marginBottom: 16 }}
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
        title={FINAL_APPROVE_CONFIRM_TITLE}
        okText="Phê duyệt cuối"
        cancelText="Hủy"
        confirmLoading={isSubmitting}
        cancelButtonProps={{ disabled: isSubmitting }}
        okButtonProps={{ disabled: isSubmitting || approvalBlocked }}
        onOk={() => confirming && void submit(confirming)}
        onCancel={() => {
          if (!submitting.current) setConfirming(null);
        }}
      >
        <Typography.Paragraph>
          {FINAL_APPROVE_CONFIRM_BODY}
        </Typography.Paragraph>
        {previewChanged && (
          <Alert
            type="error"
            showIcon
            title="Danh sách CTĐT bị ảnh hưởng vừa thay đổi. Hãy đóng hộp thoại và kiểm tra lại trước khi duyệt."
          />
        )}
        {data.canAssignCohorts && (
          <Typography.Paragraph>
            <strong>{assignmentSummary}</strong>
            {plannedPairs.length > 0 && (
              <>
                {' '}
                · Học kỳ {selectedSemester?.semesterCode} ·{' '}
                {selectedIds.map((id) => cohortNames.get(id) ?? id).join(', ')}.
                {conflicts.size > 0 && replaceSameSemester
                  ? ' Các mốc gán cũ bị trùng trong cùng học kỳ sẽ được tạm ẩn (có thể khôi phục tại trang Khóa tuyển sinh).'
                  : ' Các khóa đã chọn sẽ chuyển sang phiên bản mới kể từ học kỳ hiệu lực này.'}
              </>
            )}
          </Typography.Paragraph>
        )}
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

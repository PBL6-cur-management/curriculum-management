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
  const cohortNames = new Map(
    [...data.targetCohorts, ...cohorts].map((row) => [row.id, row.cohortCode]),
  );
  const startsBeforeBase = !!(
    data.earliestStartDate &&
    selectedSemester?.startDate &&
    selectedSemester.startDate < data.earliestStartDate
  );
  const conflicts = new Set(
    (data.assignmentStarts ?? [])
      .filter(
        (row) =>
          row.startDate === selectedSemester?.startDate &&
          selectedIds.includes(row.cohortId),
      )
      .map(
        (row) =>
          `${row.programCode} (${cohortNames.get(row.cohortId) ?? row.cohortId})`,
      ),
  );
  const programCount = data.affectedPrograms.length;
  const assignmentSummary = selectedIds.length
    ? `${programCount} CTĐT × ${selectedIds.length} khóa = ${programCount * selectedIds.length} lượt gán`
    : 'Chỉ ban hành, không gán khóa.';
  const previewChanged =
    confirming !== null &&
    confirming.expectedImpactRevision !== data.impactRevision;
  const approvalBlocked =
    previewChanged ||
    unreviewed.length > 0 ||
    startsBeforeBase ||
    conflicts.size > 0 ||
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
      });
      void message.success('Đã phê duyệt cuối.');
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
          description={`Cần trình lại để duyệt đủ phạm vi trước khi ký. Các CTĐT cần kiểm tra gồm ${unreviewed.join(', ')}.`}
        />
      )}
      {hasProgramWarnings && (
        <Alert
          type="warning"
          showIcon
          title="Cảnh báo về khung và đề cương"
          description="Một số chương trình còn mục chưa hoàn chỉnh về khung hoặc đề cương. Các mục này chỉ mang tính cảnh báo. Phạm vi phê duyệt và lịch áp dụng được kiểm tra riêng."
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
          extra="Không bắt buộc (có thể để trống đối với điều chỉnh ĐCCT hoặc khung không ban hành quyết định riêng)."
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
          extra="Tải lên bản scan văn bản đã được Hiệu trưởng ký duyệt để Khoa và các bên tra cứu."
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
            }}
          />
        </Form.Item>
        {startsBeforeBase && (
          <Alert
            type="error"
            showIcon
            title="Học kỳ bắt đầu trước phiên bản nền"
            description={`Chọn kỳ có ngày bắt đầu từ ${data.earliestStartDate?.split('-').reverse().join('/')} trở đi.`}
          />
        )}
        {data.canAssignCohorts && (
          <>
            <Form.Item
              name="cohortIds"
              label="Khóa áp dụng"
              extra={
                selectedIds.length
                  ? 'Mỗi khóa được gán cho tất cả CTĐT ở trên. Bỏ chọn các khóa nếu chỉ muốn ban hành.'
                  : undefined
              }
            >
              <CohortSelect />
            </Form.Item>
            <Typography.Paragraph strong aria-live="polite">
              {assignmentSummary}
            </Typography.Paragraph>
            {conflicts.size > 0 && (
              <Alert
                type="error"
                showIcon
                title={`Trùng ngày bắt đầu của ${conflicts.size} lịch gán`}
                description={`Chọn kỳ khác hoặc bỏ khóa trùng để tiếp tục. Lịch đã có gồm ${[...conflicts].sort().join(', ')}.`}
              />
            )}
          </>
        )}
        {data.kind === 'SYLLABUS' &&
          !programCount &&
          data.targetCohorts.length > 0 && (
            <Alert
              type="info"
              showIcon
              title="Không còn CTĐT dùng học phần này trong phiên bản nền. Chỉ ban hành đề cương, không gán khóa."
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
                ? 'Nếu vẫn muốn ban hành vào học kỳ này, hãy đánh dấu ô xác nhận bên dưới.'
                : 'Chọn một học kỳ chưa bắt đầu để tiếp tục.'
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
            title="Cảnh báo ban hành lùi học kỳ"
            description="Phiên bản mới sẽ có hiệu lực ngược về học kỳ đã bắt đầu, có thể ảnh hưởng đến dữ liệu ghi danh, kế hoạch học tập và kết quả xét tốt nghiệp của sinh viên trong học kỳ này."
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
            title="Phạm vi hoặc phiên bản nền đã đổi. Hủy xác nhận và xem lại danh sách CTĐT."
          />
        )}
        {data.canAssignCohorts && (
          <Typography.Paragraph>
            <strong>{assignmentSummary}</strong>
            {selectedIds.length > 0 && (
              <>
                {' '}
                · Kỳ {selectedSemester?.semesterCode} ·{' '}
                {selectedIds.map((id) => cohortNames.get(id) ?? id).join(', ')}.
                Lịch gán có thể thay đổi phiên bản học của sinh viên khi đến kỳ
                hiệu lực.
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

import { isBeforeCohortIntake } from '../../../shared/releases/semesters';
import {
  Alert,
  App,
  Button,
  DatePicker,
  Flex,
  Form,
  Input,
  Modal,
  Result,
} from 'antd';
import { useProgram } from '../../programs/hooks/usePrograms';
import { useState } from 'react';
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
import { ReleaseImpact } from '../components/ReleaseImpact';
import { ReleaseCheckPanel } from '../components/ReleaseCheckPanel';
import {
  DECISION_NUMBER_MAX,
  RELEASE_CONFIRM_TITLE,
  VERSION_NUMBER_MESSAGE,
  VERSION_NUMBER_PATTERN,
} from '../constants/releaseLabels';
import { useReleaseCheck, useReleaseVersion } from '../hooks/useReleases';
import { API_DATE_FORMAT } from '../utils/format';
import type { Dayjs } from 'dayjs';
import {
  BackLink,
  PageHeader,
  PageSkeleton,
} from '../../../shared/design-system';

interface Values {
  versionNumber: string;
  decisionNumber: string;
  signedDate: Dayjs;
  effectiveSemesterId: string;
  cohortIds: string[];
}

const DEFAULT_VERSION_NUMBER = '1.0';

// MH-45 (US-071): the one plain Draft a program has never released becomes its first version. Irreversible, so the
// button asks again; the server repeats every check and a conflict refreshes the preflight.
export function InitialReleasePage() {
  const { programId = '', versionId = '' } = useParams();
  return (
    <InitialReleaseForm
      key={`${programId}:${versionId}`}
      programId={programId}
      versionId={versionId}
    />
  );
}

interface InitialReleaseFormProps {
  programId: string;
  versionId: string;
}

function InitialReleaseForm({ programId, versionId }: InitialReleaseFormProps) {
  const program = useProgram(programId);
  const navigate = useNavigate();
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const effectiveSemesterId = Form.useWatch('effectiveSemesterId', form);
  const cohortIds = Form.useWatch('cohortIds', form);
  const { data: semesters = [] } = useSemesters();
  const { data: cohorts = [] } = useCohorts();
  const [confirming, setConfirming] = useState<Values | null>(null);
  const check = useReleaseCheck(programId, versionId);
  const release = useReleaseVersion(programId, versionId);

  const selectedSemester = semesters.find(
    (s) => s.id === (confirming?.effectiveSemesterId ?? effectiveSemesterId),
  );
  const beforeIntakeCohorts = cohorts
    .filter(
      (cohort) =>
        (confirming?.cohortIds ?? cohortIds)?.includes(cohort.id) &&
        isBeforeCohortIntake(selectedSemester?.startDate, cohort.intakeYear),
    )
    .map((cohort) => cohort.cohortCode);

  if (check.isPending) return <PageSkeleton />;
  if (check.error && !check.data) {
    const refused =
      check.error instanceof ApiError && check.error.status === 403;
    return (
      <Result
        status={refused ? '403' : '404'}
        title={
          refused
            ? 'Chỉ Phòng Đào tạo và Bảo đảm chất lượng ban hành được phiên bản.'
            : 'Không có bản nháp để ban hành (chương trình đã có phiên bản ban hành, hoặc không tìm thấy).'
        }
        extra={
          <Link to={generatePath(ROUTES.programDetail, { programId })}>
            Về chương trình
          </Link>
        }
      />
    );
  }

  const blocked =
    !check.data?.canRelease ||
    check.isError ||
    check.isFetching ||
    beforeIntakeCohorts.length > 0;
  async function submit(values: Values) {
    if (blocked || release.isPending) return;
    try {
      const released = await release.mutateAsync({
        versionNumber: values.versionNumber,
        decisionNumber: values.decisionNumber,
        signedDate: values.signedDate.format(API_DATE_FORMAT),
        effectiveSemesterId: values.effectiveSemesterId,
        cohortIds: values.cohortIds ?? [],
      });
      void message.success('Đã ban hành phiên bản.');
      void navigate(
        generatePath(ROUTES.versionDetail, {
          programId,
          versionId: released.id,
        }),
      );
    } catch (error) {
      // Something moved since the preflight (a syllabus, a frame error, another release): show the fresh state.
      void check.refetch();
      void message.error(errorMessage(error, 'Không ban hành được.'));
    } finally {
      setConfirming(null);
    }
  }

  return (
    <Flex vertical gap="middle">
      <BackLink to={generatePath(ROUTES.programDetail, { programId })}>
        Chương trình
      </BackLink>
      <PageHeader title="Ban hành phiên bản đầu tiên" />
      <ReleaseCheckPanel
        check={check.data}
        loading={check.isPending}
        refreshing={check.isFetching}
        onRerun={() => void check.refetch()}
        programId={programId}
        versionId={versionId}
      />
      <Form<Values>
        form={form}
        layout="vertical"
        style={{ maxWidth: 560 }}
        initialValues={{
          versionNumber: DEFAULT_VERSION_NUMBER,
          cohortIds: [],
        }}
        onFinish={(values) => !blocked && setConfirming(values)}
      >
        <Form.Item
          name="versionNumber"
          label="Số phiên bản"
          rules={[
            { required: true, message: VERSION_NUMBER_MESSAGE },
            {
              pattern: VERSION_NUMBER_PATTERN,
              message: VERSION_NUMBER_MESSAGE,
            },
          ]}
        >
          <Input />
        </Form.Item>
        <Form.Item
          name="decisionNumber"
          label="Văn bản phê duyệt"
          rules={[
            {
              required: true,
              whitespace: true,
              message: 'Nhập văn bản phê duyệt.',
            },
            {
              max: DECISION_NUMBER_MAX,
              message: `Văn bản phê duyệt tối đa ${DECISION_NUMBER_MAX} ký tự.`,
            },
          ]}
        >
          <Input />
        </Form.Item>
        <Form.Item
          name="signedDate"
          label="Ngày phê duyệt"
          rules={[{ required: true, message: 'Chọn ngày phê duyệt.' }]}
        >
          <DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item
          name="effectiveSemesterId"
          label="Học kỳ hiệu lực"
          extra="Nếu học kỳ đã bắt đầu, phiên bản sẽ ở trạng thái Mới nhất ngay. Nếu học kỳ chưa bắt đầu, phiên bản sẽ ở trạng thái Chờ hiệu lực đến ngày bắt đầu."
          rules={[{ required: true, message: 'Chọn học kỳ hiệu lực.' }]}
        >
          <SemesterSelect />
        </Form.Item>
        <Form.Item name="cohortIds" label="Khóa áp dụng">
          <CohortSelect />
        </Form.Item>
        {beforeIntakeCohorts.length > 0 && (
          <Alert
            type="error"
            showIcon
            title="Học kỳ hiệu lực sớm hơn năm tuyển sinh của khóa"
            description={`Khóa ${beforeIntakeCohorts.join(', ')} chưa nhập học ở học kỳ ${selectedSemester?.semesterCode ?? ''}. Hãy chọn học kỳ từ năm tuyển sinh của khóa trở đi hoặc bỏ chọn khóa này.`}
            style={{ marginBottom: 16 }}
          />
        )}
        <Button
          type="primary"
          htmlType="submit"
          disabled={blocked}
          loading={release.isPending}
        >
          Ban hành
        </Button>
      </Form>
      <Modal
        open={confirming !== null}
        width={640}
        destroyOnHidden
        title={RELEASE_CONFIRM_TITLE}
        okText="Ban hành"
        cancelText="Hủy"
        okButtonProps={{ disabled: blocked }}
        confirmLoading={release.isPending}
        closable={!release.isPending}
        keyboard={!release.isPending}
        mask={{ closable: !release.isPending }}
        cancelButtonProps={{ disabled: release.isPending }}
        onOk={() => confirming && void submit(confirming)}
        onCancel={() => !release.isPending && setConfirming(null)}
      >
        {program.isError && (
          <Alert
            type="warning"
            showIcon
            title="Không tải được mã CTĐT. Hãy kiểm tra lại chương trình trước khi ban hành."
            action={
              <Button
                loading={program.isFetching}
                onClick={() => void program.refetch()}
              >
                Thử lại
              </Button>
            }
          />
        )}
        {confirming && (
          <ReleaseImpact
            programCode={program.data?.programCode}
            number={confirming.versionNumber}
            decision={confirming.decisionNumber}
            signedDate={confirming.signedDate.format('DD/MM/YYYY')}
            semester={selectedSemester}
            cohorts={cohorts.filter((row) =>
              confirming.cohortIds?.includes(row.id),
            )}
          />
        )}
      </Modal>
    </Flex>
  );
}

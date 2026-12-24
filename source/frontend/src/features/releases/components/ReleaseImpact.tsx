import { Alert, Descriptions, Flex, Tag, Typography } from 'antd';
import { formatDecisionNumber } from '../../../shared/releases/decisionNumber';
import { ImpactTable } from '../../../shared/releases/ImpactTable';
import {
  todayInVietnam,
  type Cohort,
  type Semester,
} from '../../../shared/releases/semesters';
import type { VersionRef } from '../api/releases';
import { VERSION_NUMBER_PATTERN } from '../constants/releaseLabels';

// Match the next available minor on the original branch. Imported frame codes
// (0 followed by seven digits) do not reserve a minor release number.
export function correctionNumber(base: string | null, history: VersionRef[]) {
  if (!base) return null;
  const [major, minor] = VERSION_NUMBER_PATTERN.test(base)
    ? base.split('.').map(Number)
    : [0, 0];
  let highest = minor;
  for (const { versionNumber } of history) {
    if (!versionNumber || !VERSION_NUMBER_PATTERN.test(versionNumber)) continue;
    const [heldMajor, heldMinor] = versionNumber.split('.').map(Number);
    if (major === heldMajor) highest = Math.max(highest, heldMinor);
  }
  return highest < 999 ? `${major}.${highest + 1}` : null;
}

interface ReleaseImpactProps {
  programCode?: string;
  number: string | null;
  decision?: string | null;
  signedDate?: string | null;
  semester?: Semester | null;
  cohorts?: Cohort[];
  correction?: {
    base: string | null;
    status?: VersionRef['status'];
    hasNewerActive?: boolean;
    move: boolean;
    reason: string;
    previousSemester?: Semester | null;
  };
}

export function ReleaseImpact({
  programCode,
  number,
  decision,
  signedDate,
  semester,
  cohorts,
  correction,
}: ReleaseImpactProps) {
  const pending = correction
    ? correction.status === 'PENDING'
    : semester?.startDate && semester.startDate > todayInVietnam();
  const historical =
    correction?.status === 'HISTORICAL' && correction.hasNewerActive;
  const unknown = correction
    ? !correction.status ||
      (correction.status === 'HISTORICAL' &&
        correction.hasNewerActive === undefined)
    : !semester?.startDate;
  const previous = correction?.previousSemester;
  const moving = !correction || correction.move;
  const next = number ? 'v' + number : 'Bản đính chính';
  return (
    <Flex vertical gap={12}>
      <Descriptions
        size="small"
        bordered
        column={1}
        items={[
          {
            key: 'program',
            label: 'CTĐT',
            children: <strong>{programCode ?? 'Chưa rõ mã CTĐT'}</strong>,
          },
          {
            key: 'version',
            label: correction ? 'Phiên bản mới dự kiến' : 'Phiên bản mới',
            children: (
              <>
                <Tag>{correction?.base ? 'v' + correction.base : 'Nháp'}</Tag> →{' '}
                <Tag color="blue">
                  <strong>{next}</strong>
                </Tag>
              </>
            ),
          },
          {
            key: 'decision',
            label: 'Văn bản QĐ',
            children: (
              <>
                {formatDecisionNumber(decision)}
                {signedDate && ` · Ký ngày ${signedDate}`}
              </>
            ),
          },
          {
            key: 'semester',
            label: 'Học kỳ hiệu lực',
            children: (
              <>
                {previous && semester && previous.id !== semester.id && (
                  <>{previous.semesterCode} → </>
                )}
                <strong>{semester?.semesterCode ?? 'Chưa rõ học kỳ'}</strong>
                {semester?.startDate && ` · ${semester.startDate}`}
                {semester?.startDateEstimated && ' (ước lượng)'}
              </>
            ),
          },
          {
            key: 'status',
            label: 'Trạng thái ngay sau khi lưu',
            children: unknown ? (
              'Chưa xác định'
            ) : (
              <Tag color={pending ? 'gold' : historical ? 'blue' : 'red'}>
                <strong>
                  {pending
                    ? 'Chờ hiệu lực'
                    : historical
                      ? 'Lịch sử'
                      : 'Đang hiệu lực ngay'}
                </strong>
              </Tag>
            ),
          },
          {
            key: 'cohorts',
            label: correction ? 'Chuyển lịch khóa' : 'Các khóa áp dụng',
            children: (
              <Flex vertical gap={4}>
                {correction && (
                  <strong>
                    {moving
                      ? 'Chuyển sang bản đính chính'
                      : 'Giữ nguyên lịch của bản cũ'}
                  </strong>
                )}
                {!cohorts ? (
                  'Chưa tải được danh sách khóa'
                ) : !cohorts.length ? (
                  'Chưa gán khóa'
                ) : cohorts.length > 5 ? (
                  `${cohorts.length} khóa`
                ) : (
                  <Flex wrap gap={4}>
                    {cohorts.map((row) => (
                      <Tag color={moving ? 'blue' : 'default'} key={row.id}>
                        {row.cohortCode}
                      </Tag>
                    ))}
                  </Flex>
                )}
              </Flex>
            ),
          },
          ...(correction
            ? [
                {
                  key: 'reason',
                  label: 'Lý do đính chính',
                  children: correction.reason,
                },
              ]
            : []),
        ]}
      />
      {cohorts && cohorts.length > 5 && (
        <ImpactTable
          label="Tìm khóa trong quyết định"
          rows={cohorts}
          rowKey="id"
          searchText={(row) => row.cohortCode}
          columns={[
            { title: 'Khóa', dataIndex: 'cohortCode' },
            {
              title: 'Trước',
              render: () => (correction ? `v${correction.base}` : 'Chưa gán'),
            },
            {
              title: 'Sau',
              render: () => (
                <Tag color={moving ? 'blue' : 'default'}>
                  {moving ? next : 'Giữ nguyên'}
                </Tag>
              ),
            },
          ]}
        />
      )}
      <Alert
        showIcon
        type="warning"
        title={<strong>Cảnh báo rủi ro</strong>}
        description={
          <Flex vertical gap={4}>
            <Typography.Text strong type="danger">
              Không thể xóa hoặc sửa trực tiếp nội dung sau khi ban hành.
            </Typography.Text>
            {correction ? (
              <>
                <span>
                  Bản gốc{' '}
                  {correction.status === 'HISTORICAL'
                    ? 'vẫn ở'
                    : 'tự động chuyển sang'}{' '}
                  trạng thái <strong>Lịch sử</strong>.{' '}
                  {historical && 'Phiên bản Mới nhất hiện có được giữ nguyên.'}
                </span>
                {moving && (
                  <span>
                    Chỉ chuyển các lịch chưa bị vô hiệu hóa. Lịch bắt đầu cùng
                    kỳ hiệu lực cũ sẽ theo kỳ mới, các lịch khác giữ nguyên ngày
                    bắt đầu.
                  </span>
                )}
              </>
            ) : (
              <span>
                Nếu phát hiện sai sót, hãy ban hành bản{' '}
                <strong>Đính chính</strong>.{' '}
                {pending && 'Có thể đổi học kỳ khi phiên bản còn chờ hiệu lực.'}
              </span>
            )}
          </Flex>
        }
      />
    </Flex>
  );
}

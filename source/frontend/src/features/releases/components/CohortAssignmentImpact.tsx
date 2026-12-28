import { Alert, Checkbox, Flex, Tag, Typography } from 'antd';
import { ImpactTable } from '../../../shared/releases/ImpactTable';
import {
  semesterLabel,
  todayInVietnam,
  type Cohort,
  type Semester,
} from '../../../shared/releases/semesters';
import { formatDecisionNumber } from '../../../shared/releases/decisionNumber';
import type { CohortVersionAssignment, VersionRef } from '../api/releases';
import {
  appliedAt,
  type CohortAssignmentAnalysis,
} from '../utils/cohortAssignmentIssue';

type TargetVersion = Pick<
  VersionRef,
  'versionNumber' | 'decisionNumber' | 'status'
>;
interface ChoicesProps {
  analysis: CohortAssignmentAnalysis;
  version: TargetVersion;
  semester?: Semester;
  replace: boolean;
  restore: boolean;
  onReplace: (value: boolean) => void;
  onRestore: (value: boolean) => void;
}

export function CohortAssignmentChoices({
  analysis,
  version,
  semester,
  replace,
  restore,
  onReplace,
  onRestore,
}: ChoicesProps) {
  const {
    sameSemesterConflicts: conflicts,
    disabledDuplicates: disabled,
    downgradeWarnings: warnings,
  } = analysis;
  const historical = version.status === 'HISTORICAL';
  const first = warnings[0];
  if (!disabled.length && !conflicts.length && !historical && !warnings.length)
    return null;
  return (
    <Flex vertical gap={12} style={{ marginBottom: 16 }}>
      {conflicts.length > 0 && (
        <Alert
          showIcon
          type="warning"
          title={
            <strong>
              {conflicts.length} lịch trùng học kỳ hoặc ngày bắt đầu
            </strong>
          }
          description={
            <Flex vertical gap={8}>
              <ImpactTable
                label="Tìm khóa trùng kỳ"
                rowKey="id"
                rows={conflicts}
                searchText={(row) => row.cohort.cohortCode}
                columns={[
                  {
                    title: 'Khóa',
                    render: (_, row) => (
                      <strong>{row.cohort.cohortCode}</strong>
                    ),
                  },
                  {
                    title: 'Bản đang áp dụng',
                    render: (_, row) => (
                      <Tag color="orange">
                        v{row.version.versionNumber} · HK{' '}
                        {row.fromSemester.semesterCode}
                      </Tag>
                    ),
                  },
                  {
                    title: 'Sẽ đổi thành',
                    render: () => (
                      <Tag color="blue">
                        v{version.versionNumber} · HK {semester?.semesterCode}
                      </Tag>
                    ),
                  },
                ]}
              />
              <Checkbox
                checked={replace}
                onChange={(e) => onReplace(e.target.checked)}
              >
                Thay thế các dòng gán cũ trùng học kỳ này (vô hiệu hóa mềm dòng
                cũ, vẫn khôi phục được)
              </Checkbox>
            </Flex>
          }
        />
      )}
      {disabled.length > 0 && (
        <Alert
          showIcon
          type="warning"
          title={
            disabled.length === 1
              ? `Khóa ${disabled[0].cohort.cohortCode} đã vô hiệu hóa phiên bản ${version.versionNumber} từ HK ${disabled[0].fromSemester.semesterCode}. Có thể Khôi phục lịch này.`
              : `${disabled.length} khóa đã vô hiệu hóa phiên bản ${version.versionNumber}`
          }
          description={
            <Flex vertical gap={8}>
              {disabled.length > 1 && (
                <ImpactTable
                  label="Tìm khóa cần khôi phục"
                  rows={disabled}
                  rowKey="id"
                  searchText={(row) => row.cohort.cohortCode}
                  columns={[
                    {
                      title: 'Khóa',
                      render: (_, row) => row.cohort.cohortCode,
                    },
                    {
                      title: 'Học kỳ đã vô hiệu hóa',
                      render: (_, row) => row.fromSemester.semesterCode,
                    },
                    {
                      title: 'Học kỳ mới',
                      render: () => semester?.semesterCode ?? 'Chưa chọn',
                    },
                  ]}
                />
              )}
              <Checkbox
                checked={restore}
                disabled={!semester?.startDate}
                onChange={(e) => onRestore(e.target.checked)}
              >
                Khôi phục lại dòng đã vô hiệu hóa trước đó và chuyển sang học kỳ
                này
              </Checkbox>
            </Flex>
          }
        />
      )}
      {(historical || first) && (
        <Alert
          showIcon
          type="warning"
          title={
            <strong>
              Bạn đang gán phiên bản {historical ? 'lịch sử' : 'cũ'} (v
              {version.versionNumber})
              {warnings.length === 1 && ` cho khóa ${first.cohortCode}`}
              {warnings.length === 1 &&
                first.currentVersion &&
                ` (đang dùng v${first.currentVersion} ở kỳ đã chọn)`}
              .
            </strong>
          }
          description={
            <>
              Từ học kỳ đã chọn, khóa sẽ áp dụng v{version.versionNumber} cho
              đến khi có lịch tiếp theo.
              {warnings.length > 1 && (
                <ImpactTable
                  label="Tìm khóa áp dụng bản cũ"
                  rows={warnings}
                  rowKey="cohortCode"
                  searchText={(row) => row.cohortCode}
                  columns={[
                    { title: 'Khóa', dataIndex: 'cohortCode' },
                    {
                      title: 'Trước',
                      render: (_, row) =>
                        row.currentVersion
                          ? 'v' + row.currentVersion
                          : 'Chưa gán',
                    },
                    {
                      title: 'Sau',
                      render: (_, row) => (
                        <Tag color="orange">v{row.targetVersion}</Tag>
                      ),
                    },
                  ]}
                />
              )}
            </>
          }
        />
      )}
    </Flex>
  );
}

interface ConfirmationProps {
  analysis: CohortAssignmentAnalysis;
  version: TargetVersion;
  semester: Semester;
  cohorts: Cohort[];
  rows: CohortVersionAssignment[];
  current?: CohortVersionAssignment;
}

export function CohortAssignmentConfirmation({
  analysis,
  version,
  semester,
  cohorts,
  rows,
  current,
}: ConfirmationProps) {
  const {
    sameSemesterConflicts: conflicts,
    disabledDuplicates: disabled,
    downgradeWarnings: warnings,
  } = analysis;
  const past = [current?.fromSemester.startDate, semester.startDate].some(
    (date) => date && date <= todayInVietnam(),
  );
  const otherRows = current
    ? rows.filter((item) => item.id !== current.id)
    : rows;
  const oldDate = current?.fromSemester.startDate;
  const newDate = semester.startDate;
  const movedLater = Boolean(
    current && oldDate && newDate && newDate > oldDate,
  );
  const movedEarlier = Boolean(
    current && oldDate && newDate && newDate < oldDate,
  );
  const fallbackInGap =
    movedLater && current && oldDate
      ? appliedAt(otherRows, current.cohort.id, oldDate)
      : undefined;
  const replacedInRange =
    movedEarlier && current && newDate
      ? appliedAt(otherRows, current.cohort.id, newDate)
      : undefined;
  return (
    <Flex vertical gap={12}>
      <div>
        <strong>Phiên bản {version.versionNumber}</strong> ·{' '}
        {version.decisionNumber?.trim() && 'Văn bản phê duyệt '}
        {formatDecisionNumber(version.decisionNumber)}
      </div>
      <ImpactTable
        label="Tìm khóa trong lịch gán"
        rows={cohorts}
        rowKey="id"
        searchText={(row) => row.cohortCode}
        columns={[
          {
            title: 'Khóa',
            width: '18%',
            render: (_, row) => <strong>{row.cohortCode}</strong>,
          },
          {
            title: 'Tác động',
            render: (_, row) => {
              const replaced = conflicts.filter((c) => c.cohort.id === row.id);
              const restored = disabled.find((c) => c.cohort.id === row.id);
              const before = appliedAt(otherRows, row.id, semester.startDate!);
              return (
                <Flex vertical align="start" gap={4}>
                  {current ? (
                    movedLater ? (
                      <div>
                        HK {current.fromSemester.semesterCode} → trước HK{' '}
                        {semester.semesterCode}:{' '}
                        <strong>
                          {fallbackInGap
                            ? `v${fallbackInGap.version.versionNumber}`
                            : 'Chưa gán'}
                        </strong>
                      </div>
                    ) : movedEarlier ? (
                      <div>
                        HK {semester.semesterCode} → trước HK{' '}
                        {current.fromSemester.semesterCode}:{' '}
                        {replacedInRange
                          ? `v${replacedInRange.version.versionNumber}`
                          : 'Chưa gán'}{' '}
                        → <strong>v{version.versionNumber}</strong>
                      </div>
                    ) : (
                      <div>
                        {before
                          ? 'v' + before.version.versionNumber
                          : 'Chưa gán'}{' '}
                        → <strong>v{version.versionNumber}</strong>
                      </div>
                    )
                  ) : (
                    <div>
                      {before ? 'v' + before.version.versionNumber : 'Chưa gán'}{' '}
                      → <strong>v{version.versionNumber}</strong>
                    </div>
                  )}
                  {replaced.map((c) => (
                    <Tag key={c.id} color="orange">
                      Thay thế v{c.version.versionNumber} · HK{' '}
                      {c.fromSemester.semesterCode}
                    </Tag>
                  ))}
                  {restored ? (
                    <Tag color="gold">Khôi phục &amp; đổi kỳ</Tag>
                  ) : current ? (
                    <Tag color={movedLater ? 'orange' : 'blue'}>
                      {movedLater
                        ? 'Dời muộn hơn'
                        : movedEarlier
                          ? 'Dời sớm hơn'
                          : 'Đổi kỳ'}
                    </Tag>
                  ) : (
                    !replaced.length && <Tag color="green">Gán mới</Tag>
                  )}
                </Flex>
              );
            },
          },
          {
            title: 'Từ học kỳ',
            render: (_, row) => {
              const old =
                current ?? disabled.find((c) => c.cohort.id === row.id);
              return (
                <>
                  {old && <>{old.fromSemester.semesterCode} → </>}
                  <strong>{semesterLabel(semester)}</strong>
                </>
              );
            },
          },
        ]}
      />
      <Alert
        showIcon
        type={past || (movedLater && !fallbackInGap) ? 'error' : 'warning'}
        title={<strong>Cảnh báo rủi ro</strong>}
        description={
          <Flex vertical gap={6}>
            {current && movedLater && (
              <span>
                {fallbackInGap ? (
                  <>
                    <strong>Khoảng kỳ trước mốc mới:</strong> Từ HK{' '}
                    <strong>{current.fromSemester.semesterCode}</strong> đến
                    trước HK <strong>{semester.semesterCode}</strong>, khóa{' '}
                    <strong>{current.cohort.cohortCode}</strong> sẽ quay về{' '}
                    <strong>v{fallbackInGap.version.versionNumber}</strong> (từ
                    HK {fallbackInGap.fromSemester.semesterCode}) thay vì v
                    {version.versionNumber}.
                  </>
                ) : (
                  <>
                    <strong>Tạo khoảng trống áp dụng:</strong> Từ HK{' '}
                    <strong>{current.fromSemester.semesterCode}</strong> đến
                    trước HK <strong>{semester.semesterCode}</strong>, khóa{' '}
                    <strong>{current.cohort.cohortCode}</strong> sẽ thành{' '}
                    <strong>Chưa gán phiên bản</strong> (do không có dòng gán
                    nào trước đó; hệ thống không tự lấy phiên bản của khóa
                    khác).
                  </>
                )}
              </span>
            )}
            {current && movedEarlier && (
              <span>
                <strong>Áp dụng sớm hơn:</strong> Từ HK{' '}
                <strong>{semester.semesterCode}</strong> đến trước HK{' '}
                <strong>{current.fromSemester.semesterCode}</strong>, khóa{' '}
                <strong>{current.cohort.cohortCode}</strong> sẽ chuyển từ{' '}
                <strong>
                  {replacedInRange
                    ? `v${replacedInRange.version.versionNumber}`
                    : 'Chưa gán'}
                </strong>{' '}
                sang <strong>v{version.versionNumber}</strong>.
              </span>
            )}
            <span>
              {past
                ? 'Học kỳ liên quan đã bắt đầu: kết quả tra cứu CTĐT và dữ liệu API dDUT của các học kỳ đã/đang diễn ra có thể thay đổi ngay, dễ lệch với thực tế sinh viên đã học.'
                : 'Nếu điều chỉnh lịch của kỳ đã bắt đầu, kết quả tra cứu có thể thay đổi.'}
            </span>
            {warnings.length > 0 && (
              <strong>
                {current
                  ? `Chỉ ảnh hưởng riêng khóa ${current.cohort.cohortCode} (các khóa khác giữ nguyên). Khóa này tiếp tục dùng phiên bản ${version.status === 'HISTORICAL' ? 'lịch sử' : 'cũ'} v${version.versionNumber} từ HK ${semester.semesterCode} đến mốc gán tiếp theo.`
                  : `${warnings.length} khóa sẽ áp dụng phiên bản ${version.status === 'HISTORICAL' ? 'lịch sử' : 'cũ'} v${version.versionNumber} từ HK ${semester.semesterCode} đến mốc gán tiếp theo.`}
              </strong>
            )}
            {conflicts.length > 0 && (
              <Typography.Text strong type="danger">
                {conflicts.length} lịch trùng kỳ sẽ bị vô hiệu hóa. Muốn khôi
                phục, hãy vô hiệu hóa lịch mới trước.
              </Typography.Text>
            )}
            {disabled.length > 0 && (
              <strong>
                Khôi phục {disabled.length} lịch đã vô hiệu hóa tại kỳ đã chọn.
              </strong>
            )}
          </Flex>
        }
      />
    </Flex>
  );
}

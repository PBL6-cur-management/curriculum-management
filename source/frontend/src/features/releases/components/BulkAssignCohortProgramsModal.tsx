import { useMemo, useState } from 'react';
import {
  Alert,
  App,
  Button,
  Flex,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { TableColumnsType } from 'antd';
import { ImpactTable } from '../../../shared/releases/ImpactTable';
import { StatusTag } from '../../../shared/design-system/StatusTag';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import {
  isBeforeCohortIntake,
  todayInVietnam,
  type Semester,
} from '../../../shared/releases/semesters';
import {
  useCohorts,
  useSemesters,
} from '../../../shared/releases/useReleaseOptions';
import type {
  CohortBulkAssignPreviewItem,
  CohortBulkAssignVersionOption,
} from '../api/releases';
import {
  ASSIGNMENT_STATUS_COLORS,
  ASSIGNMENT_STATUS_LABELS,
} from '../constants/releaseLabels';
import {
  useBulkAssignCohortPrograms,
  useCohortActivePrograms,
} from '../hooks/useReleases';

interface BulkAssignCohortProgramsModalProps {
  open: boolean;
  initialCohortId?: string;
  lockCohort?: boolean;
  onClose: () => void;
}

// BulkAssignCohortProgramsDto limits one request to 300 distinct version IDs.
const MAX_ASSIGNMENTS = 300;

interface ConfirmSnapshot {
  cohortId: string;
  cohortCode: string;
  semesterId: string;
  semesterCode: string;
  semesterStartDate: string | null;
  rows: CohortBulkAssignPreviewItem[];
  versionIds: string[];
  hiddenVersionIds: Set<string>;
  eligibleSignature: string;
}

interface ResolvedRow extends CohortBulkAssignPreviewItem {
  eligibleVersionOptions: CohortBulkAssignVersionOption[];
  chosenVersionStatus: 'ACTIVE' | 'PENDING' | 'DRAFT' | 'HISTORICAL';
  programKey: string;
}

function resolveBulkAssignItems(
  raw: readonly CohortBulkAssignPreviewItem[],
  semStart: string | null | undefined,
  versionOverrides: Readonly<Record<string, string>>,
): ResolvedRow[] {
  return raw.map((item) => {
    const programKey = item.programId ?? item.programCode;
    const candidates: CohortBulkAssignVersionOption[] =
      item.candidateVersions && item.candidateVersions.length > 0
        ? item.candidateVersions
        : [
            {
              versionId: item.activeVersionId,
              versionNumber: item.versionNumber ?? null,
              status: item.versionStatus ?? 'ACTIVE',
              decisionNumber: item.decisionNumber ?? null,
              effectiveSemesterCode: null,
              effectiveSemesterStartDate:
                item.effectiveSemesterStartDate ?? null,
              assignmentDisabled: Boolean(item.assignmentDisabled),
            },
          ];
    const eligibleVersionOptions = semStart
      ? candidates.filter(
          (v) =>
            !v.assignmentDisabled &&
            Boolean(v.effectiveSemesterStartDate) &&
            semStart >= v.effectiveSemesterStartDate!,
        )
      : [];
    const overrideId = versionOverrides[programKey];
    const chosen =
      eligibleVersionOptions.find((v) => v.versionId === overrideId) ??
      eligibleVersionOptions[0] ??
      candidates[0]!;
    return {
      ...item,
      programKey,
      activeVersionId: chosen.versionId,
      versionNumber: chosen.versionNumber,
      versionStatus: chosen.status,
      chosenVersionStatus: chosen.status,
      decisionNumber: chosen.decisionNumber,
      effectiveSemesterStartDate: chosen.effectiveSemesterStartDate,
      assignmentDisabled: chosen.assignmentDisabled,
      eligibleVersionOptions,
    };
  });
}

function isIntakeSemester(semester: Semester, year: number) {
  return (
    semester.academicYear.startsWith(`${year}-`) &&
    Boolean(semester.startDate && semester.startDate >= `${year}-01-01`)
  );
}

export function BulkAssignCohortProgramsModal({
  open,
  initialCohortId,
  lockCohort = false,
  onClose,
}: BulkAssignCohortProgramsModalProps) {
  const { message } = App.useApp();
  const cohorts = useCohorts();
  const semesters = useSemesters();
  const [selectedCohortId, setSelectedCohortId] = useState<string>(
    initialCohortId ?? '',
  );
  const [selectedSemesterId, setSelectedSemesterId] = useState<string>('');
  const [referenceYear, setReferenceYear] = useState<number | undefined>();
  const [selectedFaculty, setSelectedFaculty] = useState<string | undefined>();
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [step, setStep] = useState<'select' | 'confirm'>('select');
  const [confirmSnapshot, setConfirmSnapshot] =
    useState<ConfirmSnapshot | null>(null);
  const [userSelection, setUserSelection] = useState<{
    cohortId: string;
    keys: string[];
  } | null>(null);
  const [versionOverrides, setVersionOverrides] = useState<
    Record<string, string>
  >({});

  const startedSemesters = useMemo(
    () => (semesters.data ?? []).filter((s) => Boolean(s.startDate)),
    [semesters.data],
  );

  const latestCohort = useMemo(
    () =>
      (cohorts.data ?? [])
        .filter((cohort) =>
          startedSemesters.some((term) =>
            isIntakeSemester(term, cohort.intakeYear),
          ),
        )
        .toSorted((a, b) => b.intakeYear - a.intakeYear)[0],
    [cohorts.data, startedSemesters],
  );
  const effectiveCohortId =
    selectedCohortId || initialCohortId || latestCohort?.id || '';
  const selectedCohort = cohorts.data?.find((c) => c.id === effectiveCohortId);
  const suggestedSemester = selectedCohort
    ? startedSemesters
        .filter((term) => isIntakeSemester(term, selectedCohort.intakeYear))
        .toSorted((a, b) => a.termInYear - b.termInYear)[0]
    : undefined;
  const selectedSemester = selectedSemesterId
    ? startedSemesters.find((s) => s.id === selectedSemesterId)
    : suggestedSemester;
  const effectiveSemesterId = selectedSemester?.id;
  const semStart = selectedSemester?.startDate;
  const beforeIntake =
    selectedCohort && isBeforeCohortIntake(semStart, selectedCohort.intakeYear);

  const preview = useCohortActivePrograms(
    effectiveCohortId,
    open && Boolean(selectedCohort),
  );
  const bulkAssign = useBulkAssignCohortPrograms();
  const loading = cohorts.isPending || semesters.isPending || preview.isLoading;
  const optionsFailed = cohorts.isError || semesters.isError;

  const items = useMemo(
    () =>
      resolveBulkAssignItems(preview.data ?? [], semStart, versionOverrides),
    [preview.data, semStart, versionOverrides],
  );

  // Reference year and faculty filters both scope which programs are eligible for selection.
  // Free-text search only narrows visible table rows.
  const scopedItems = useMemo(
    () =>
      items.filter((item) => {
        if (
          referenceYear !== undefined &&
          !item.appliedIntakeYears?.includes(referenceYear)
        ) {
          return false;
        }
        if (selectedFaculty && item.facultyName !== selectedFaculty) {
          return false;
        }
        return true;
      }),
    [items, referenceYear, selectedFaculty],
  );

  const eligibleItems = semStart
    ? scopedItems.filter(
        (item) =>
          !item.alreadyAssigned &&
          !item.assignmentDisabled &&
          item.effectiveSemesterStartDate &&
          semStart >= item.effectiveSemesterStartDate,
      )
    : [];

  const eligibleIds = eligibleItems.map((item) => item.activeVersionId);

  const eligibleSignature = JSON.stringify(
    eligibleItems
      .map(
        (item) =>
          `${item.programId}:${item.activeVersionId}:${item.versionNumber ?? ''}`,
      )
      .sort(),
  );

  const availableYears = useMemo(() => {
    const set = new Set<number>();
    for (const item of items) {
      for (const year of item.appliedIntakeYears ?? []) {
        set.add(year);
      }
    }
    return [...set].sort((a, b) => b - a);
  }, [items]);

  const availableFaculties = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      if (item.facultyName) set.add(item.facultyName);
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'vi'));
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return scopedItems.filter((item) => {
      if (!q) return true;
      return (
        item.programCode.toLowerCase().includes(q) ||
        item.programName.toLowerCase().includes(q) ||
        item.facultyName.toLowerCase().includes(q)
      );
    });
  }, [scopedItems, searchText]);

  const eligibleIdSet = new Set(eligibleIds);
  const filteredEligibleIds = filteredItems
    .map((item) => item.activeVersionId)
    .filter((id) => eligibleIdSet.has(id));

  const selectedKeys = (
    userSelection && userSelection.cohortId === effectiveCohortId
      ? userSelection.keys
      : eligibleIds.length <= MAX_ASSIGNMENTS
        ? eligibleIds
        : []
  ).filter((id) => eligibleIdSet.has(id));
  const visibleIds = new Set(filteredItems.map((item) => item.activeVersionId));
  const hiddenSelectedCount = selectedKeys.filter(
    (id) => !visibleIds.has(id),
  ).length;

  const handleCohortChange = (nextId: string) => {
    setSelectedCohortId(nextId);
    setSelectedSemesterId('');
    setSelectedFaculty(undefined);
    setUserSelection(null);
    setVersionOverrides({});
    setAttemptedSubmit(false);
    setConfirmSnapshot(null);
    setStep('select');
  };

  const handleVersionOverride = (
    row: ResolvedRow,
    nextVersionId: string,
  ) => {
    const prevVersionId = row.activeVersionId;
    setVersionOverrides((prev) => ({ ...prev, [row.programKey]: nextVersionId }));
    setUserSelection((prev) => {
      if (!prev || prev.cohortId !== effectiveCohortId) return prev;
      if (!prev.keys.includes(prevVersionId)) return prev;
      return {
        ...prev,
        keys: prev.keys.map((k) => (k === prevVersionId ? nextVersionId : k)),
      };
    });
  };

  const resetLocalState = () => {
    setSelectedCohortId(initialCohortId ?? '');
    setSelectedSemesterId('');
    setReferenceYear(undefined);
    setSelectedFaculty(undefined);
    setSearchText('');
    setUserSelection(null);
    setVersionOverrides({});
    setAttemptedSubmit(false);
    setConfirmSnapshot(null);
    setStep('select');
  };

  const missingFields = [
    !selectedCohort && 'Chọn khóa tuyển sinh.',
    !effectiveSemesterId && 'Chọn học kỳ áp dụng có ngày bắt đầu.',
    selectedKeys.length === 0 &&
      'Chọn ít nhất 1 chương trình đào tạo để áp dụng.',
  ].filter(Boolean);

  const selectedIdSet = new Set(selectedKeys);
  const selectedRows = items.filter((row) =>
    selectedIdSet.has(row.activeVersionId),
  );

  const snapshotStale =
    confirmSnapshot !== null &&
    (preview.isError ||
      confirmSnapshot.cohortId !== effectiveCohortId ||
      confirmSnapshot.semesterId !== effectiveSemesterId ||
      confirmSnapshot.eligibleSignature !== eligibleSignature);

  const handleProceedToConfirm = () => {
    if (
      loading ||
      optionsFailed ||
      preview.isError ||
      preview.isFetching ||
      bulkAssign.isPending ||
      selectedKeys.length > MAX_ASSIGNMENTS ||
      beforeIntake
    )
      return;
    if (!effectiveSemesterId || missingFields.length > 0) {
      setAttemptedSubmit(true);
      return;
    }
    setConfirmSnapshot({
      cohortId: effectiveCohortId,
      cohortCode: selectedCohort?.cohortCode ?? '',
      semesterId: effectiveSemesterId,
      semesterCode: selectedSemester?.semesterCode ?? '',
      semesterStartDate: semStart ?? null,
      rows: selectedRows,
      versionIds: [...selectedKeys],
      hiddenVersionIds: new Set(
        selectedKeys.filter((id) => !visibleIds.has(id)),
      ),
      eligibleSignature,
    });
    setStep('confirm');
  };

  const handleConfirmAssign = async () => {
    if (
      bulkAssign.isPending ||
      !confirmSnapshot ||
      snapshotStale ||
      preview.isFetching ||
      confirmSnapshot.versionIds.length === 0 ||
      confirmSnapshot.versionIds.length > MAX_ASSIGNMENTS ||
      beforeIntake
    ) {
      if (!confirmSnapshot || confirmSnapshot.versionIds.length === 0) {
        setConfirmSnapshot(null);
        setStep('select');
      }
      return;
    }
    try {
      const result = await bulkAssign.mutateAsync({
        cohortId: confirmSnapshot.cohortId,
        body: {
          fromSemesterId: confirmSnapshot.semesterId,
          versionIds: confirmSnapshot.versionIds,
        },
      });
      const skippedText =
        result.skipped > 0
          ? ` (bỏ qua ${result.skipped.toLocaleString('vi-VN')})`
          : '';
      if (result.assigned === 0) {
        void message.warning(
          `Không áp dụng thêm CTĐT nào. Đã bỏ qua ${result.skipped} CTĐT. Hãy kiểm tra lại lịch áp dụng.`,
        );
        setConfirmSnapshot(null);
        setStep('select');
        return;
      }
      void message.success(
        `Đã áp dụng ${result.assigned.toLocaleString('vi-VN')} CTĐT hiện hành cho khóa ${confirmSnapshot.cohortCode}${skippedText}.`,
      );
      onClose();
    } catch (error) {
      void message.error(
        errorMessage(error, 'Không thể áp dụng hàng loạt CTĐT cho khóa.'),
      );
    }
  };

  const columns: TableColumnsType<ResolvedRow> = [
    {
      title: 'Mã CTĐT',
      dataIndex: 'programCode',
      width: 145,
      render: (code: string) => (
        <Typography.Text strong>{code}</Typography.Text>
      ),
    },
    {
      title: 'Tên chương trình đào tạo',
      dataIndex: 'programName',
      ellipsis: true,
    },
    {
      title: 'Khoa',
      dataIndex: 'facultyName',
      width: 165,
      ellipsis: true,
    },
    {
      title: 'Phiên bản áp dụng',
      key: 'version',
      width: 195,
      render: (_, row) => {
        if (
          !row.alreadyAssigned &&
          row.eligibleVersionOptions.length > 1
        ) {
          return (
            <Select<string>
              size="small"
              aria-label={`Chọn phiên bản cho ${row.programCode}`}
              style={{ width: '100%' }}
              value={row.activeVersionId}
              onChange={(nextId) => handleVersionOverride(row, nextId)}
              options={row.eligibleVersionOptions.map((opt) => ({
                value: opt.versionId,
                label: `${opt.versionNumber ? `v${opt.versionNumber}` : 'Chưa có số'} · ${
                  opt.status === 'PENDING' ? 'Chờ hiệu lực' : 'Hiện hành'
                }`,
              }))}
            />
          );
        }
        return (
          <Flex wrap align="center" gap={4}>
            <Tag
              color={row.chosenVersionStatus === 'PENDING' ? 'cyan' : 'blue'}
              style={{ marginInlineEnd: 0 }}
            >
              {row.versionNumber ? `v${row.versionNumber}` : 'Chưa có số'}
            </Tag>
            {row.chosenVersionStatus === 'PENDING' && (
              <Tag color="gold" style={{ marginInlineEnd: 0 }}>
                Chờ hiệu lực
              </Tag>
            )}
          </Flex>
        );
      },
    },
    {
      title: 'Trạng thái khóa',
      key: 'status',
      width: 160,
      render: (_, row) => {
        if (row.assignmentDisabled || row.alreadyAssigned) {
          return (
            <Flex vertical align="start" gap={4}>
              {row.assignmentDisabled && (
                <StatusTag
                  status="DISABLED"
                  labelMap={ASSIGNMENT_STATUS_LABELS}
                  colorMap={ASSIGNMENT_STATUS_COLORS}
                />
              )}
              {row.alreadyAssigned && (
                <Tag color="green" style={{ marginInlineEnd: 0 }}>
                  Đã gán
                  {row.assignedVersionNumber &&
                    ` v${row.assignedVersionNumber}`}
                </Tag>
              )}
            </Flex>
          );
        }
        if (!row.effectiveSemesterStartDate) {
          return <Tag color="warning">Thiếu ngày hiệu lực</Tag>;
        }
        if (semStart && semStart < row.effectiveSemesterStartDate) {
          return (
            <Tag color="warning" style={{ marginInlineEnd: 0 }}>
              Hiệu lực sau kỳ chọn
            </Tag>
          );
        }
        return <Tag style={{ marginInlineEnd: 0 }}>Chưa gán</Tag>;
      },
    },
  ];

  const pending = bulkAssign.isPending;
  const activeConfirm = step === 'confirm' ? confirmSnapshot : null;

  return (
    <Modal
      open={open}
      centered
      title={
        activeConfirm
          ? `Xác nhận áp dụng ${activeConfirm.versionIds.length} CTĐT cho khóa ${activeConfirm.cohortCode}?`
          : 'Áp dụng nhanh CTĐT hiện hành cho khóa'
      }
      width={920}
      styles={{
        body: {
          maxHeight: 'calc(100vh - 200px)',
          overflowY: 'auto',
          overflowX: 'hidden',
          paddingInlineEnd: 4,
        },
      }}
      afterClose={resetLocalState}
      closable={!pending}
      keyboard={!pending}
      mask={{ closable: !pending }}
      onCancel={() => !pending && onClose()}
      footer={
        activeConfirm ? (
          <Space>
            <Button
              disabled={pending}
              onClick={() => {
                setConfirmSnapshot(null);
                setStep('select');
              }}
            >
              Quay lại
            </Button>
            <Button
              type="primary"
              loading={pending}
              disabled={
                activeConfirm.versionIds.length === 0 ||
                snapshotStale ||
                preview.isFetching
              }
              onClick={() => void handleConfirmAssign()}
            >
              Xác nhận áp dụng
            </Button>
          </Space>
        ) : (
          <Space>
            <Button disabled={pending} onClick={() => !pending && onClose()}>
              Hủy
            </Button>
            <Button
              type="primary"
              loading={pending}
              disabled={
                loading ||
                optionsFailed ||
                preview.isError ||
                selectedKeys.length > MAX_ASSIGNMENTS ||
                Boolean(beforeIntake) ||
                Boolean(
                  selectedCohort &&
                    (!effectiveSemesterId || !selectedKeys.length),
                )
              }
              onClick={handleProceedToConfirm}
            >
              {`Áp dụng (${selectedKeys.length.toLocaleString('vi-VN')} CTĐT)`}
            </Button>
          </Space>
        )
      }
      destroyOnHidden
    >
      {activeConfirm ? (
        <Flex vertical gap={12}>
          <Flex wrap gap={6}>
            <Tag color="green">
              <strong>{activeConfirm.versionIds.length} CTĐT được áp dụng</strong>
            </Tag>
            <Tag color="blue">
              <strong>Khóa {activeConfirm.cohortCode}</strong>
            </Tag>
            <Tag color="blue">Từ học kỳ {activeConfirm.semesterCode}</Tag>
          </Flex>
          {snapshotStale && (
            <Alert
              showIcon
              type="error"
              title="Danh sách CTĐT hợp lệ vừa thay đổi"
              description="Dữ liệu CTĐT hiện hành của khóa vừa được cập nhật. Hãy quay lại bước chọn để kiểm tra và xác nhận lại."
            />
          )}
          {activeConfirm.hiddenVersionIds.size > 0 && (
            <Alert
              showIcon
              type="warning"
              title={
                <Typography.Text strong type="danger">
                  {activeConfirm.hiddenVersionIds.size} CTĐT đã chọn đang bị ẩn
                  bởi bộ lọc tìm kiếm và vẫn sẽ được áp dụng.
                </Typography.Text>
              }
            />
          )}
          <ImpactTable
            label="Tìm CTĐT đã chọn"
            height={240}
            width={520}
            rows={activeConfirm.rows}
            searchText={(row) =>
              [row.programCode, row.programName, row.facultyName].join(' ')
            }
            rowKey="activeVersionId"
            columns={[
              {
                title: 'CTĐT',
                render: (_, row) => (
                  <>
                    <strong>{row.programCode}</strong> {row.programName}{' '}
                    {activeConfirm.hiddenVersionIds.has(
                      row.activeVersionId,
                    ) && <Tag color="orange">Đang ẩn</Tag>}
                  </>
                ),
              },
              {
                title: 'Trước → Sau',
                width: '36%',
                render: (_, row) => (
                  <>
                    {row.assignedVersionNumber
                      ? 'v' + row.assignedVersionNumber
                      : 'Chưa gán'}{' '}
                    →{' '}
                    <Tag color="green">
                      {row.versionNumber
                        ? 'v' + row.versionNumber
                        : 'Chưa có số'}
                    </Tag>
                  </>
                ),
              },
            ]}
          />
          {activeConfirm.semesterStartDate &&
            activeConfirm.semesterStartDate <= todayInVietnam() && (
              <Typography.Text type="danger" strong>
                Học kỳ đã bắt đầu. Kết quả tra cứu của khóa có thể thay đổi
                ngay.
              </Typography.Text>
            )}
          <span>
            Nếu có CTĐT gán nhầm, có thể chọn <strong>Vô hiệu hóa</strong> ngay
            trên trang Chi tiết Khóa.
          </span>
        </Flex>
      ) : (
        <Flex vertical gap={12}>
          {optionsFailed ? (
            <Alert
              type="error"
              showIcon
              title="Không tải được khóa tuyển sinh hoặc học kỳ."
              action={
                <Button
                  onClick={() => {
                    void cohorts.refetch();
                    void semesters.refetch();
                  }}
                >
                  Tải lại
                </Button>
              }
            />
          ) : beforeIntake ? (
            <Alert
              type="warning"
              showIcon
              title={`Học kỳ đã chọn trước năm tuyển sinh của ${selectedCohort?.cohortCode}. Hãy chọn học kỳ từ năm tuyển sinh trở đi để có thể áp dụng.`}
            />
          ) : !loading && selectedCohort && !effectiveSemesterId ? (
            <Alert
              type="warning"
              showIcon
              title={`Chưa có lịch học cho khóa ${selectedCohort.intakeYear}. Hãy cập nhật ngày bắt đầu hoặc chọn học kỳ khác.`}
            />
          ) : !loading && !selectedCohort && !latestCohort ? (
            <Alert
              type="warning"
              showIcon
              title="Chưa có khóa tuyển sinh khớp với lịch học. Hãy kiểm tra khóa và ngày bắt đầu học kỳ."
            />
          ) : (
            <Alert
              type="info"
              showIcon
              title="Lọc theo năm hoặc khoa để chọn các CTĐT cần áp dụng. Mỗi CTĐT tự động lấy phiên bản mới nhất có hiệu lực tại học kỳ đã chọn (gồm bản chờ hiệu lực); chỉ chọn tối đa 1 phiên bản cho mỗi CTĐT."
            />
          )}
          {attemptedSubmit && missingFields.length > 0 && (
            <Alert
              type="warning"
              showIcon
              role="alert"
              title={missingFields.join(' ')}
            />
          )}
          <Flex gap={12} wrap>
            <div style={{ flex: '1 1 260px', minWidth: 0 }}>
              <Typography.Text
                strong
                style={{ display: 'block', marginBottom: 4 }}
              >
                Khóa tuyển sinh
              </Typography.Text>
              <Select
                aria-label="Khóa tuyển sinh"
                style={{ width: '100%' }}
                showSearch={{ optionFilterProp: 'label' }}
                disabled={lockCohort}
                loading={cohorts.isPending}
                value={effectiveCohortId || undefined}
                onChange={handleCohortChange}
                placeholder="Chọn khóa tuyển sinh"
                options={(cohorts.data ?? []).map((cohort) => ({
                  value: cohort.id,
                  label: `${cohort.cohortCode} (năm ${cohort.intakeYear})`,
                }))}
              />
            </div>
            <div style={{ flex: '1.4 1 320px', minWidth: 0 }}>
              <Typography.Text
                strong
                style={{ display: 'block', marginBottom: 4 }}
              >
                Áp dụng từ học kỳ
              </Typography.Text>
              <Select
                aria-label="Áp dụng từ học kỳ"
                style={{ width: '100%' }}
                showSearch={{ optionFilterProp: 'label' }}
                loading={semesters.isPending}
                status={
                  !loading &&
                  selectedCohort &&
                  (!effectiveSemesterId || beforeIntake)
                    ? 'warning'
                    : undefined
                }
                value={effectiveSemesterId || undefined}
                onChange={setSelectedSemesterId}
                placeholder="Chọn học kỳ đã có ngày bắt đầu"
                options={startedSemesters.map((semester) => ({
                  value: semester.id,
                  label: `${semester.semesterCode} · ${semester.academicYear} (bắt đầu ${semester.startDate})`,
                }))}
              />
            </div>
          </Flex>

          <Flex justify="space-between" align="center" wrap gap={8}>
            <Space wrap size="small">
              <Select<number>
                aria-label="Lọc theo năm áp dụng trước"
                allowClear
                style={{ width: 210 }}
                placeholder="Lọc theo năm áp dụng trước"
                value={referenceYear}
                onChange={(year) => {
                  setReferenceYear(year);
                  setUserSelection(null);
                }}
                options={availableYears.map((y) => ({
                  value: y,
                  label: `Áp dụng năm ${y} (K${y})`,
                }))}
              />
              <Select<string>
                aria-label="Lọc theo khoa"
                allowClear
                showSearch={{ optionFilterProp: 'label' }}
                style={{ width: 210 }}
                placeholder="Lọc theo khoa"
                value={selectedFaculty}
                onChange={(faculty) => {
                  setSelectedFaculty(faculty);
                  setUserSelection(null);
                }}
                options={availableFaculties.map((faculty) => ({
                  value: faculty,
                  label: faculty,
                }))}
              />
              <Input.Search
                allowClear
                style={{ width: 240 }}
                placeholder="Tìm theo mã CTĐT, tên hoặc khoa..."
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
              />
            </Space>
            <Space size="small" wrap>
              <Typography.Text type="secondary" className="tabular">
                Đã chọn{' '}
                <strong>{selectedKeys.length.toLocaleString('vi-VN')}</strong>{' '}
                CTĐT
                {hiddenSelectedCount > 0 &&
                  ` (${hiddenSelectedCount.toLocaleString('vi-VN')} đang ẩn bởi bộ lọc)`}
              </Typography.Text>
              <Tooltip
                title={
                  filteredEligibleIds.length > MAX_ASSIGNMENTS
                    ? `Đang có ${filteredEligibleIds.length.toLocaleString('vi-VN')} CTĐT — hãy lọc theo Khoa hoặc Năm xuống ≤ ${MAX_ASSIGNMENTS} để chọn tất cả.`
                    : undefined
                }
              >
                <span>
                  <Button
                    size="small"
                    disabled={
                      filteredEligibleIds.length === 0 ||
                      filteredEligibleIds.length > MAX_ASSIGNMENTS
                    }
                    onClick={() =>
                      setUserSelection({
                        cohortId: effectiveCohortId,
                        keys: filteredEligibleIds,
                      })
                    }
                  >
                    Chọn tất cả chưa gán
                  </Button>
                </span>
              </Tooltip>
              <Button
                size="small"
                disabled={!selectedKeys.length}
                onClick={() =>
                  setUserSelection({ cohortId: effectiveCohortId, keys: [] })
                }
              >
                Bỏ chọn tất cả
              </Button>
            </Space>
          </Flex>

          {loading && (
            <Typography.Text role="status">
              Đang tải dữ liệu gán CTĐT…
            </Typography.Text>
          )}
          {eligibleIds.length > MAX_ASSIGNMENTS && (
            <Alert
              showIcon
              type={selectedKeys.length > MAX_ASSIGNMENTS ? 'error' : 'info'}
              title={`Tối đa ${MAX_ASSIGNMENTS} CTĐT mỗi lần. Lọc theo khoa, năm hoặc chọn từng chương trình trong danh sách.`}
            />
          )}
          {!preview.isError &&
            filteredItems.some((row) => row.assignmentDisabled) && (
              <Typography.Text>
                Dòng gán đã vô hiệu hóa không thể chọn hàng loạt. Để dùng lại,
                chọn “Khôi phục” trên đúng dòng khóa và phiên bản trong lịch sử
                gán.
              </Typography.Text>
            )}
          <Table<ResolvedRow>
            rowKey="activeVersionId"
            size="small"
            loading={loading}
            dataSource={preview.isError ? [] : filteredItems}
            columns={columns}
            pagination={{
              pageSize: 25,
              showSizeChanger: false,
              hideOnSinglePage: true,
              showTotal: (total) => `${total.toLocaleString('vi-VN')} CTĐT`,
            }}
            scroll={{ y: 260, x: 760 }}
            locale={{
              emptyText:
                loading || optionsFailed ? null : preview.isError ? (
                  <Alert
                    type="error"
                    showIcon
                    title="Không tải được danh sách CTĐT hiện hành."
                    action={
                      <Button onClick={() => void preview.refetch()}>
                        Tải lại danh sách CTĐT
                      </Button>
                    }
                  />
                ) : selectedCohort ? (
                  'Không có CTĐT hiện hành nào phù hợp.'
                ) : (
                  'Chọn khóa tuyển sinh để xem danh sách CTĐT.'
                ),
            }}
            rowSelection={{
              preserveSelectedRowKeys: true,
              selectedRowKeys: selectedKeys,
              onChange: (keys) =>
                setUserSelection({
                  cohortId: effectiveCohortId,
                  keys: keys.map(String),
                }),
              getCheckboxProps: (record) => ({
                disabled: !eligibleIdSet.has(record.activeVersionId),
              }),
            }}
          />
        </Flex>
      )}
    </Modal>
  );
}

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
import type { CohortBulkAssignPreviewItem } from '../api/releases';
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
  const [userSelection, setUserSelection] = useState<{
    cohortId: string;
    keys: string[];
  } | null>(null);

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

  const items = useMemo<CohortBulkAssignPreviewItem[]>(
    () => preview.data ?? [],
    [preview.data],
  );

  // The reference year determines which programs to copy. Search only hides rows.
  const yearItems = useMemo(
    () =>
      referenceYear === undefined
        ? items
        : items.filter((item) =>
            item.appliedIntakeYears?.includes(referenceYear),
          ),
    [items, referenceYear],
  );

  const eligibleIds = semStart
    ? yearItems
        .filter(
          (item) =>
            !item.alreadyAssigned &&
            !item.assignmentDisabled &&
            item.effectiveSemesterStartDate &&
            semStart >= item.effectiveSemesterStartDate,
        )
        .map((item) => item.activeVersionId)
    : [];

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
    return yearItems.filter((item) => {
      if (selectedFaculty && item.facultyName !== selectedFaculty) return false;
      if (!q) return true;
      return (
        item.programCode.toLowerCase().includes(q) ||
        item.programName.toLowerCase().includes(q) ||
        item.facultyName.toLowerCase().includes(q)
      );
    });
  }, [yearItems, selectedFaculty, searchText]);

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
    setAttemptedSubmit(false);
    setStep('select');
  };

  const resetLocalState = () => {
    setSelectedCohortId(initialCohortId ?? '');
    setSelectedSemesterId('');
    setReferenceYear(undefined);
    setSelectedFaculty(undefined);
    setSearchText('');
    setUserSelection(null);
    setAttemptedSubmit(false);
    setStep('select');
  };

  const missingFields = [
    !selectedCohort && 'Chọn khóa tuyển sinh.',
    !effectiveSemesterId && 'Chọn học kỳ áp dụng có ngày bắt đầu.',
    selectedKeys.length === 0 &&
      'Chọn ít nhất 1 chương trình đào tạo để áp dụng.',
  ].filter(Boolean);

  const handleProceedToConfirm = () => {
    if (
      loading ||
      optionsFailed ||
      preview.isError ||
      bulkAssign.isPending ||
      selectedKeys.length > MAX_ASSIGNMENTS ||
      beforeIntake
    )
      return;
    if (!effectiveSemesterId || missingFields.length > 0) {
      setAttemptedSubmit(true);
      return;
    }
    setStep('confirm');
  };

  const handleConfirmAssign = async () => {
    if (
      bulkAssign.isPending ||
      !effectiveSemesterId ||
      selectedKeys.length === 0 ||
      selectedKeys.length > MAX_ASSIGNMENTS ||
      beforeIntake
    ) {
      if (selectedKeys.length === 0) setStep('select');
      return;
    }
    try {
      const result = await bulkAssign.mutateAsync({
        cohortId: effectiveCohortId,
        body: {
          fromSemesterId: effectiveSemesterId,
          versionIds: selectedKeys,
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
        setStep('select');
        return;
      }
      void message.success(
        `Đã áp dụng ${result.assigned.toLocaleString('vi-VN')} CTĐT hiện hành cho khóa ${selectedCohort?.cohortCode ?? ''}${skippedText}.`,
      );
      onClose();
    } catch (error) {
      void message.error(
        errorMessage(error, 'Không thể áp dụng hàng loạt CTĐT cho khóa.'),
      );
    }
  };

  const columns: TableColumnsType<CohortBulkAssignPreviewItem> = [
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
      width: 170,
      ellipsis: true,
    },
    {
      title: 'Phiên bản hiện hành',
      key: 'version',
      width: 135,
      render: (_, row) => (
        <Tag color="blue" style={{ marginInlineEnd: 0 }}>
          {row.versionNumber ? `v${row.versionNumber}` : 'Chưa có số'}
        </Tag>
      ),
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

  const selectedIdSet = new Set(selectedKeys);
  const selectedRows = items.filter((row) =>
    selectedIdSet.has(row.activeVersionId),
  );
  const pending = bulkAssign.isPending;

  return (
    <Modal
      open={open}
      centered
      title={
        step === 'confirm'
          ? `Xác nhận áp dụng ${selectedKeys.length} CTĐT cho khóa ${selectedCohort?.cohortCode}?`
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
        step === 'confirm' ? (
          <Space>
            <Button disabled={pending} onClick={() => setStep('select')}>
              Quay lại
            </Button>
            <Button
              type="primary"
              loading={pending}
              disabled={selectedKeys.length === 0}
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
      {step === 'confirm' ? (
        <Flex vertical gap={12}>
          <Flex wrap gap={6}>
            <Tag color="green">
              <strong>{selectedKeys.length} CTĐT được áp dụng</strong>
            </Tag>
            <Tag color="blue">
              <strong>Khóa {selectedCohort?.cohortCode}</strong>
            </Tag>
            <Tag color="blue">Từ học kỳ {selectedSemester?.semesterCode}</Tag>
          </Flex>
          {hiddenSelectedCount > 0 && (
            <Alert
              showIcon
              type="warning"
              title={
                <Typography.Text strong type="danger">
                  {hiddenSelectedCount} CTĐT đã chọn đang bị ẩn bởi bộ lọc tìm
                  kiếm và vẫn sẽ được áp dụng.
                </Typography.Text>
              }
            />
          )}
          <ImpactTable
            label="Tìm CTĐT đã chọn"
            height={240}
            width={520}
            rows={selectedRows}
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
                    {!visibleIds.has(row.activeVersionId) && (
                      <Tag color="orange">Đang ẩn</Tag>
                    )}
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
          {semStart && semStart <= todayInVietnam() && (
            <Typography.Text type="danger" strong>
              Học kỳ đã bắt đầu. Kết quả tra cứu của khóa có thể thay đổi ngay.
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
              title="Lọc theo năm hoặc khoa để chọn các CTĐT cần áp dụng. Mỗi CTĐT được gán theo phiên bản hiện hành."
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
                  label: `${semester.semesterCode} · ${semester.academicYear} (bắt đầu ${semester.startDate}${semester.startDateEstimated ? ', ước lượng' : ''})`,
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
                onChange={setSelectedFaculty}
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
          <Table<CohortBulkAssignPreviewItem>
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

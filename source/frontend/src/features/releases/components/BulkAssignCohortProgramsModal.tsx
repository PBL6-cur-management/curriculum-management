import { useMemo, useState } from 'react';
import {
  Alert,
  App,
  Button,
  Col,
  Flex,
  Input,
  Modal,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { TableColumnsType } from 'antd';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import {
  useCohorts,
  useSemesters,
} from '../../../shared/releases/useReleaseOptions';
import type { CohortBulkAssignPreviewItem } from '../api/releases';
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
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [userSelection, setUserSelection] = useState<{
    cohortId: string;
    keys: string[];
  } | null>(null);

  const effectiveCohortId =
    selectedCohortId || initialCohortId || cohorts.data?.[0]?.id || '';
  const selectedCohort = (cohorts.data ?? []).find(
    (c) => c.id === effectiveCohortId,
  );

  const startedSemesters = useMemo(
    () => (semesters.data ?? []).filter((s) => Boolean(s.startDate)),
    [semesters.data],
  );

  // Auto-suggest HK1 of the cohort's intake year (e.g. 2710 for K2027) when user hasn't picked one yet.
  const suggestedSemesterId = useMemo(() => {
    if (!selectedCohort) return startedSemesters[0]?.id ?? '';
    const yearPrefix = `${selectedCohort.intakeYear}-`;
    const intakeFall = startedSemesters.find(
      (s) => s.academicYear.startsWith(yearPrefix) && s.termInYear === 1,
    );
    return intakeFall?.id ?? startedSemesters[0]?.id ?? '';
  }, [selectedCohort, startedSemesters]);

  const effectiveSemesterId = selectedSemesterId || suggestedSemesterId;
  const selectedSemester = startedSemesters.find(
    (s) => s.id === effectiveSemesterId,
  );

  const preview = useCohortActivePrograms(effectiveCohortId, open);
  const bulkAssign = useBulkAssignCohortPrograms();

  const items = useMemo(() => preview.data ?? [], [preview.data]);

  const eligibleIds = useMemo(() => {
    const semStart = selectedSemester?.startDate ?? null;
    return items
      .filter((item) => {
        if (item.alreadyAssigned) return false;
        if (
          semStart &&
          item.effectiveSemesterStartDate &&
          semStart < item.effectiveSemesterStartDate
        ) {
          return false;
        }
        return true;
      })
      .map((item) => item.activeVersionId);
  }, [items, selectedSemester?.startDate]);

  const availableYears = useMemo(() => {
    const set = new Set<number>();
    for (const item of items) {
      for (const year of item.appliedIntakeYears ?? []) {
        set.add(year);
      }
    }
    return [...set].sort((a, b) => b - a);
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return items.filter((item) => {
      if (
        referenceYear !== undefined &&
        !(item.appliedIntakeYears ?? []).includes(referenceYear)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.programCode.toLowerCase().includes(q) ||
        item.programName.toLowerCase().includes(q) ||
        item.facultyName.toLowerCase().includes(q)
      );
    });
  }, [items, searchText, referenceYear]);

  const filteredEligibleIds = useMemo(() => {
    const allowed = new Set(eligibleIds);
    return filteredItems
      .map((item) => item.activeVersionId)
      .filter((id) => allowed.has(id));
  }, [filteredItems, eligibleIds]);

  const eligibleIdSet = new Set(eligibleIds);
  const selectedKeys = (
    userSelection && userSelection.cohortId === effectiveCohortId
      ? userSelection.keys
      : referenceYear !== undefined
        ? filteredEligibleIds
        : eligibleIds
  ).filter((id) => eligibleIdSet.has(id));
  const visibleIds = new Set(filteredItems.map((item) => item.activeVersionId));
  const hiddenSelectedCount = selectedKeys.filter(
    (id) => !visibleIds.has(id),
  ).length;

  const handleCohortChange = (nextId: string) => {
    setSelectedCohortId(nextId);
    setSelectedSemesterId('');
    setUserSelection(null);
  };

  const missingFields = [
    !effectiveCohortId && 'Chọn khóa tuyển sinh.',
    !effectiveSemesterId && 'Chọn học kỳ áp dụng có ngày bắt đầu.',
    selectedKeys.length === 0 &&
      'Chọn ít nhất 1 chương trình đào tạo để áp dụng.',
  ].filter(Boolean);

  const handleSubmit = async () => {
    if (missingFields.length > 0) {
      setAttemptedSubmit(true);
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
          v{row.versionNumber ?? '1.0'}
        </Tag>
      ),
    },
    {
      title: 'Trạng thái khóa',
      key: 'status',
      width: 140,
      render: (_, row) => {
        if (row.alreadyAssigned) {
          return (
            <Tag color="green" style={{ marginInlineEnd: 0 }}>
              Đã gán v{row.assignedVersionNumber ?? '?'}
            </Tag>
          );
        }
        if (
          selectedSemester?.startDate &&
          row.effectiveSemesterStartDate &&
          selectedSemester.startDate < row.effectiveSemesterStartDate
        ) {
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

  return (
    <Modal
      open={open}
      title="Áp dụng nhanh CTĐT hiện hành cho khóa"
      width={920}
      okText={`Áp dụng (${selectedKeys.length.toLocaleString('vi-VN')} CTĐT)`}
      cancelText="Hủy"
      afterClose={() => setAttemptedSubmit(false)}
      confirmLoading={bulkAssign.isPending}
      onOk={() => void handleSubmit()}
      onCancel={onClose}
      destroyOnHidden
    >
      <Flex vertical gap={12}>
        <Alert
          type="info"
          showIcon
          title="Chọn khóa tuyển sinh và học kỳ bắt đầu để áp dụng đồng loạt các phiên bản CTĐT hiện hành (ACTIVE). CTĐT nào không tuyển sinh trong năm đó có thể bỏ tick."
        />
        {attemptedSubmit && missingFields.length > 0 && (
          <Alert
            type="warning"
            showIcon
            role="alert"
            title={missingFields.join(' ')}
          />
        )}
        <Row gutter={12}>
          <Col xs={24} sm={10}>
            <Typography.Text
              strong
              style={{ display: 'block', marginBottom: 4 }}
            >
              Khóa tuyển sinh
            </Typography.Text>
            <Select
              style={{ width: '100%' }}
              showSearch
              optionFilterProp="label"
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
          </Col>
          <Col xs={24} sm={14}>
            <Typography.Text
              strong
              style={{ display: 'block', marginBottom: 4 }}
            >
              Áp dụng từ học kỳ
            </Typography.Text>
            <Select
              style={{ width: '100%' }}
              showSearch
              optionFilterProp="label"
              loading={semesters.isPending}
              value={effectiveSemesterId || undefined}
              onChange={setSelectedSemesterId}
              placeholder="Chọn học kỳ đã có ngày bắt đầu"
              options={startedSemesters.map((semester) => ({
                value: semester.id,
                label: `${semester.semesterCode} · ${semester.academicYear} (bắt đầu ${semester.startDate})`,
              }))}
            />
          </Col>
        </Row>

        <Flex justify="space-between" align="center" wrap gap={8}>
          <Space wrap size="small">
            <Select<number>
              allowClear
              style={{ width: 220 }}
              placeholder="Lọc theo năm áp dụng trước"
              value={referenceYear}
              onChange={(year) => {
                setReferenceYear(year);
                if (year !== undefined) {
                  const allowed = new Set(eligibleIds);
                  const next = items
                    .filter((item) =>
                      (item.appliedIntakeYears ?? []).includes(year),
                    )
                    .map((item) => item.activeVersionId)
                    .filter((id) => allowed.has(id));
                  setUserSelection({ cohortId: effectiveCohortId, keys: next });
                } else {
                  setUserSelection(null);
                }
              }}
              options={availableYears.map((y) => ({
                value: y,
                label: `Áp dụng năm ${y} (K${y})`,
              }))}
            />
            <Input.Search
              allowClear
              style={{ width: 260 }}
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
            <Button
              size="small"
              onClick={() =>
                setUserSelection({
                  cohortId: effectiveCohortId,
                  keys: filteredEligibleIds,
                })
              }
            >
              Chọn tất cả chưa gán
            </Button>
            <Button
              size="small"
              onClick={() =>
                setUserSelection({ cohortId: effectiveCohortId, keys: [] })
              }
            >
              Bỏ chọn tất cả
            </Button>
          </Space>
        </Flex>

        <Table<CohortBulkAssignPreviewItem>
          rowKey="activeVersionId"
          size="small"
          loading={preview.isPending}
          dataSource={filteredItems}
          columns={columns}
          pagination={false}
          scroll={{ y: 340, x: 760 }}
          locale={{
            emptyText: 'Không có CTĐT hiện hành nào phù hợp.',
          }}
          rowSelection={{
            preserveSelectedRowKeys: true,
            selectedRowKeys: selectedKeys,
            onChange: (keys) =>
              setUserSelection({
                cohortId: effectiveCohortId,
                keys: keys.map(String),
              }),
            getCheckboxProps: (record) => {
              const tooEarly = Boolean(
                selectedSemester?.startDate &&
                record.effectiveSemesterStartDate &&
                selectedSemester.startDate < record.effectiveSemesterStartDate,
              );
              return {
                disabled: record.alreadyAssigned || tooEarly,
              };
            },
          }}
        />
      </Flex>
    </Modal>
  );
}

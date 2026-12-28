import {
  Alert,
  App,
  Button,
  Checkbox,
  Flex,
  Input,
  Modal,
  Radio,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { TableColumnsType } from 'antd';
import type { CSSProperties } from 'react';
import { useMemo, useState } from 'react';
import { palette, radius } from '../../../shared/design-system/tokens';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import type {
  BulkAssignTrackMode,
  Curriculum,
  CurriculumItem,
  ProgramTrack,
} from '../api/curriculum';
import { useBulkAssignTrackItems } from '../hooks/useCurriculum';

interface BulkAssignTrackModalProps {
  curriculum: Curriculum;
  initialItemIds?: string[];
  defaultTrackId?: string;
  onClose: () => void;
  onSuccess?: () => void;
}

type KindChoice = 'KEEP' | 'COMPULSORY' | 'ELECTIVE';

const lower = (text: string) => text.toLocaleLowerCase('vi');

const toHundredths = (raw: string | null | undefined): number => {
  if (raw === null || raw === undefined || raw === '') return 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0;
};

const formatCredits = (hundredths: number): string => {
  const value = hundredths / 100;
  return Number.isInteger(value)
    ? String(value)
    : value.toFixed(2).replace(/0$/, '');
};

const pairKey = (trackId: string | null, courseId: string): string =>
  `${trackId ?? ''}|${courseId}`;

const WRAPPING_TAG_STYLE: CSSProperties = {
  maxWidth: '100%',
  whiteSpace: 'normal',
  overflowWrap: 'anywhere',
  height: 'auto',
  marginInlineEnd: 0,
  lineHeight: 1.35,
};

interface TrackCreditProjection {
  track: ProgramTrack;
  currentBB: number;
  projectedBB: number;
  targetBB: number | null;
  currentTC: number;
  projectedTC: number;
  targetTC: number | null;
  exceedsBB: boolean;
}

function projectTrackCredits(
  curriculum: Curriculum,
  selectedItemIds: readonly string[],
  targetTrackIds: readonly string[],
  mode: BulkAssignTrackMode,
  kind: KindChoice,
): TrackCreditProjection[] {
  if (targetTrackIds.length === 0) return [];

  const currentBB = new Map<string, number>();
  const currentTC = new Map<string, number>();
  const projectedBB = new Map<string, number>();
  const projectedTC = new Map<string, number>();
  const taken = new Set<string>();
  const itemById = new Map<string, CurriculumItem>();

  for (const item of curriculum.items) {
    itemById.set(item.id, item);
    const tid = item.track?.id ?? null;
    taken.add(pairKey(tid, item.course.id));
    if (tid) {
      const credits = toHundredths(item.course.credits);
      if (item.isElective) {
        const next = (currentTC.get(tid) ?? 0) + credits;
        currentTC.set(tid, next);
        projectedTC.set(tid, next);
      } else {
        const next = (currentBB.get(tid) ?? 0) + credits;
        currentBB.set(tid, next);
        projectedBB.set(tid, next);
      }
    }
  }

  const addCredits = (
    tid: string | null,
    isElective: boolean,
    delta: number,
  ) => {
    if (!tid) return;
    const map = isElective ? projectedTC : projectedBB;
    map.set(tid, (map.get(tid) ?? 0) + delta);
  };

  const overrideElective = kind === 'KEEP' ? undefined : kind === 'ELECTIVE';

  for (const itemId of selectedItemIds) {
    const source = itemById.get(itemId);
    if (!source) continue;
    const sourceTrackId = source.track?.id ?? null;
    const credits = toHundredths(source.course.credits);
    const nextElective = overrideElective ?? source.isElective;
    let cloneTargets = targetTrackIds;

    if (mode === 'MOVE') {
      const first = targetTrackIds[0] ?? null;
      cloneTargets = targetTrackIds.slice(1);
      if (sourceTrackId === first) {
        if (
          overrideElective !== undefined &&
          overrideElective !== source.isElective &&
          first !== null
        ) {
          addCredits(first, source.isElective, -credits);
          addCredits(first, overrideElective, credits);
        }
      } else if (!taken.has(pairKey(first, source.course.id))) {
        addCredits(sourceTrackId, source.isElective, -credits);
        addCredits(first, nextElective, credits);
        taken.delete(pairKey(sourceTrackId, source.course.id));
        taken.add(pairKey(first, source.course.id));
      }
    }

    for (const targetTrackId of cloneTargets) {
      const key = pairKey(targetTrackId, source.course.id);
      if (taken.has(key)) continue;
      addCredits(targetTrackId, nextElective, credits);
      taken.add(key);
    }
  }

  const trackById = new Map(curriculum.tracks.map((t) => [t.id, t]));
  return targetTrackIds.flatMap((tid) => {
    const track = trackById.get(tid);
    if (!track) return [];
    const curBB = currentBB.get(tid) ?? 0;
    const projBB = projectedBB.get(tid) ?? 0;
    const targetBB =
      track.compulsoryCredits !== null
        ? toHundredths(track.compulsoryCredits)
        : null;
    const curTC = currentTC.get(tid) ?? 0;
    const projTC = projectedTC.get(tid) ?? 0;
    const targetTC =
      track.electiveCredits !== null
        ? toHundredths(track.electiveCredits)
        : null;
    const exceedsBB = targetBB !== null && projBB > targetBB && projBB > curBB;
    return [
      {
        track,
        currentBB: curBB,
        projectedBB: projBB,
        targetBB,
        currentTC: curTC,
        projectedTC: projTC,
        targetTC,
        exceedsBB,
      },
    ];
  });
}

function CreditSummaryBadge({
  label,
  current,
  projected,
  target,
  isElective,
}: {
  label: string;
  current: number;
  projected: number;
  target: number | null;
  isElective: boolean;
}) {
  const changed = projected !== current;
  const valueText = changed
    ? `${formatCredits(current)} → ${formatCredits(projected)}`
    : formatCredits(projected);

  if (target === null) {
    return (
      <Typography.Text type="secondary" style={{ fontSize: 14 }}>
        {label}:{' '}
        <Typography.Text strong className="tabular">
          {valueText} TC
        </Typography.Text>
      </Typography.Text>
    );
  }

  let statusTag: { color: string; text: string };
  if (!isElective) {
    if (projected > target) {
      statusTag = {
        color: 'error',
        text: `Vượt ${formatCredits(projected - target)} TC`,
      };
    } else if (projected === target) {
      statusTag = { color: 'success', text: 'Đủ' };
    } else {
      statusTag = {
        color: 'warning',
        text: `Thiếu ${formatCredits(target - projected)} TC`,
      };
    }
  } else if (projected >= target) {
    statusTag = { color: 'success', text: 'Đạt tối thiểu' };
  } else {
    statusTag = {
      color: 'warning',
      text: `Thiếu ${formatCredits(target - projected)} TC`,
    };
  }

  return (
    <Flex align="center" gap={6} className="tabular">
      <Typography.Text type="secondary" style={{ fontSize: 14 }}>
        {label}:
      </Typography.Text>
      <Typography.Text
        strong
        type={!isElective && projected > target ? 'danger' : undefined}
        style={{ fontSize: 14 }}
      >
        {valueText} / {formatCredits(target)} TC
      </Typography.Text>
      <Tag color={statusTag.color} style={{ marginInlineEnd: 0 }}>
        {statusTag.text}
      </Tag>
    </Flex>
  );
}

export function BulkAssignTrackModal({
  curriculum,
  initialItemIds,
  defaultTrackId,
  onClose,
  onSuccess,
}: BulkAssignTrackModalProps) {
  const { message } = App.useApp();
  const assign = useBulkAssignTrackItems(curriculum.version.id);
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>(
    initialItemIds ?? [],
  );
  const [search, setSearch] = useState('');
  const [trackFilter, setTrackFilter] = useState<string>('ALL');
  const [toCommon, setToCommon] = useState(false);
  const [targetTrackIds, setTargetTrackIds] = useState<string[]>(
    defaultTrackId ? [defaultTrackId] : [],
  );
  const [mode, setMode] = useState<BulkAssignTrackMode>('MOVE');
  const [kind, setKind] = useState<KindChoice>('KEEP');

  const visible = useMemo(() => {
    const needle = lower(search.trim());
    return curriculum.items.filter(
      (row) =>
        (needle === '' ||
          lower(row.course.courseCode).includes(needle) ||
          lower(row.course.courseName).includes(needle)) &&
        (trackFilter === 'ALL' ||
          (trackFilter === 'COMMON'
            ? row.track === null
            : row.track?.id === trackFilter)),
    );
  }, [curriculum.items, search, trackFilter]);

  const selectedCredits = useMemo(() => {
    const selectedSet = new Set(selectedItemIds);
    let total = 0;
    for (const row of curriculum.items) {
      if (selectedSet.has(row.id)) {
        total += toHundredths(row.course.credits);
      }
    }
    return total;
  }, [curriculum.items, selectedItemIds]);

  const existingPairs = useMemo(
    () =>
      new Set(
        curriculum.items.map((item) =>
          pairKey(item.track?.id ?? null, item.course.id),
        ),
      ),
    [curriculum.items],
  );

  const trackCountByCourse = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of curriculum.items) {
      if (item.track) {
        counts.set(item.course.id, (counts.get(item.course.id) ?? 0) + 1);
      }
    }
    return counts;
  }, [curriculum.items]);

  const disabledReason = (row: CurriculumItem): string | null => {
    if (toCommon) {
      if (row.track === null) return 'Đã ở khung chung';
      if ((trackCountByCourse.get(row.course.id) ?? 0) > 1)
        return 'Có ở nhiều định hướng';
      return null;
    }
    if (mode === 'COPY' && row.track === null) {
      return 'Khung chung (không thể sao chép trùng)';
    }
    if (
      targetTrackIds.length > 0 &&
      targetTrackIds.every((tid) =>
        existingPairs.has(pairKey(tid, row.course.id)),
      ) &&
      (mode === 'COPY' || kind === 'KEEP')
    ) {
      return 'Đã có ở đích';
    }
    return null;
  };

  const selectedCommonCount = useMemo(() => {
    const selectedSet = new Set(selectedItemIds);
    return curriculum.items.filter(
      (row) => selectedSet.has(row.id) && row.track === null,
    ).length;
  }, [curriculum.items, selectedItemIds]);

  const projections = useMemo(
    () =>
      toCommon
        ? []
        : projectTrackCredits(
            curriculum,
            selectedItemIds,
            targetTrackIds,
            mode,
            kind,
          ),
    [curriculum, selectedItemIds, targetTrackIds, mode, kind, toCommon],
  );

  const exceededTracks = useMemo(
    () => projections.filter((p) => p.exceedsBB),
    [projections],
  );

  const columns: TableColumnsType<CurriculumItem> = [
    { title: 'Mã HP', render: (_v, row) => row.course.courseCode, width: 100 },
    {
      title: 'Tên học phần',
      render: (_v, row) => {
        const reason = disabledReason(row);
        return (
          <Flex align="center" gap={6} wrap>
            <span>{row.course.courseName}</span>
            {reason && <Tag style={{ marginInlineEnd: 0 }}>{reason}</Tag>}
          </Flex>
        );
      },
    },
    {
      title: 'TC',
      align: 'right',
      width: 56,
      className: 'tabular',
      render: (_v, row) => row.course.credits,
    },
    { title: 'HK', dataIndex: 'plannedSemester', align: 'center', width: 52 },
    {
      title: 'Loại',
      width: 86,
      render: (_v, row) => (row.isElective ? 'Tự chọn' : 'Bắt buộc'),
    },
    {
      title: 'Định hướng',
      width: 126,
      render: (_v, row) =>
        row.track ? (
          <Tag color="geekblue" style={WRAPPING_TAG_STYLE}>
            {row.track.trackCode}
          </Tag>
        ) : (
          <Tag style={WRAPPING_TAG_STYLE}>Khung chung</Tag>
        ),
    },
  ];

  const canSubmit =
    selectedItemIds.length > 0 &&
    (toCommon || targetTrackIds.length > 0) &&
    exceededTracks.length === 0;

  const submit = () => {
    assign.mutate(
      {
        itemIds: selectedItemIds,
        trackIds: toCommon ? [] : targetTrackIds,
        mode: toCommon ? 'MOVE' : mode,
        ...(kind !== 'KEEP' ? { isElective: kind === 'ELECTIVE' } : {}),
      },
      {
        onSuccess: (res) => {
          const parts: string[] = [];
          if (res.updated > 0) parts.push(`cập nhật ${res.updated}`);
          if (res.created > 0) parts.push(`tạo mới ${res.created}`);
          if (res.skipped > 0) parts.push(`bỏ qua ${res.skipped}`);
          void message.success(
            parts.length > 0
              ? `Đã ${parts.join(', ')} học phần.`
              : 'Không có học phần nào thay đổi.',
          );
          onSuccess?.();
          onClose();
        },
        onError: (err) => {
          void message.error(
            errorMessage(err, 'Không gán được học phần vào định hướng.'),
          );
        },
      },
    );
  };

  return (
    <Modal
      open
      centered
      title="Gán học phần vào định hướng chuyên sâu"
      width={860}
      closable={!assign.isPending}
      keyboard={!assign.isPending}
      mask={{ closable: !assign.isPending }}
      cancelButtonProps={{ disabled: assign.isPending }}
      onCancel={() => {
        if (!assign.isPending) onClose();
      }}
      destroyOnHidden
      styles={{
        body: { maxHeight: 'calc(100vh - 200px)', overflowY: 'auto' },
      }}
      footer={
        <Space>
          <Button
            disabled={assign.isPending}
            onClick={() => {
              if (!assign.isPending) onClose();
            }}
          >
            Hủy
          </Button>
          <Button
            type="primary"
            disabled={!canSubmit}
            loading={assign.isPending}
            onClick={submit}
          >
            Gán
          </Button>
        </Space>
      }
    >
      <Flex vertical gap="middle">
        <Typography.Text strong>1. Định hướng đích và chế độ</Typography.Text>
        <Checkbox
          checked={toCommon}
          onChange={(e) => {
            const next = e.target.checked;
            setToCommon(next);
            if (next) {
              setMode('MOVE');
              setSelectedItemIds((ids) =>
                ids.filter((id) => {
                  const row = curriculum.items.find((item) => item.id === id);
                  return (
                    row &&
                    row.track !== null &&
                    (trackCountByCourse.get(row.course.id) ?? 0) <= 1
                  );
                }),
              );
            }
          }}
        >
          Đưa về Khung chung (bỏ gán định hướng)
        </Checkbox>
        {!toCommon && (
          <>
            <Select
              mode="multiple"
              aria-label="Định hướng đích"
              placeholder="Chọn một hoặc nhiều định hướng đích"
              value={targetTrackIds}
              onChange={setTargetTrackIds}
              options={curriculum.tracks.map((t) => ({
                value: t.id,
                label: `${t.trackCode} — ${t.trackName}`,
              }))}
            />
            <Flex wrap align="center" justify="space-between" gap="small">
              <Radio.Group
                value={mode}
                onChange={(e) => {
                  const nextMode = e.target.value as BulkAssignTrackMode;
                  setMode(nextMode);
                  if (nextMode === 'COPY') {
                    setSelectedItemIds((ids) =>
                      ids.filter((id) => {
                        const row = curriculum.items.find(
                          (item) => item.id === id,
                        );
                        return row && row.track !== null;
                      }),
                    );
                  }
                }}
              >
                <Space wrap>
                  <Radio value="MOVE">Chuyển sang định hướng đích</Radio>
                  <Radio value="COPY">Sao chép thêm (giữ dòng gốc)</Radio>
                </Space>
              </Radio.Group>
              <Flex align="center" gap="small">
                <span>Loại sau khi gán:</span>
                <Select<KindChoice>
                  style={{ width: 140 }}
                  aria-label="Loại học phần sau khi gán"
                  value={kind}
                  onChange={setKind}
                  options={[
                    { value: 'KEEP', label: 'Giữ nguyên' },
                    { value: 'COMPULSORY', label: 'Bắt buộc' },
                    { value: 'ELECTIVE', label: 'Tự chọn' },
                  ]}
                />
              </Flex>
            </Flex>
          </>
        )}
        {toCommon && (
          <Flex align="center" gap="small">
            <span>Loại sau khi gán:</span>
            <Select<KindChoice>
              style={{ width: 140 }}
              aria-label="Loại học phần sau khi gán"
              value={kind}
              onChange={setKind}
              options={[
                { value: 'KEEP', label: 'Giữ nguyên' },
                { value: 'COMPULSORY', label: 'Bắt buộc' },
                { value: 'ELECTIVE', label: 'Tự chọn' },
              ]}
            />
          </Flex>
        )}

        {projections.length > 0 && (
          <Flex
            vertical
            gap={6}
            style={{
              background: palette.slate50,
              border: `1px solid ${palette.slate200}`,
              borderRadius: radius.md,
              padding: '8px 12px',
            }}
          >
            {projections.map((p) => (
              <Flex
                key={p.track.id}
                wrap
                align="center"
                justify="space-between"
                gap={8}
              >
                <Typography.Text strong style={{ fontSize: 14 }}>
                  {p.track.trackCode} — {p.track.trackName}
                </Typography.Text>
                <Flex wrap align="center" gap={12}>
                  <CreditSummaryBadge
                    label="Bắt buộc"
                    current={p.currentBB}
                    projected={p.projectedBB}
                    target={p.targetBB}
                    isElective={false}
                  />
                  <CreditSummaryBadge
                    label="Tự chọn"
                    current={p.currentTC}
                    projected={p.projectedTC}
                    target={p.targetTC}
                    isElective
                  />
                </Flex>
              </Flex>
            ))}
          </Flex>
        )}

        {exceededTracks.length > 0 && (
          <Alert
            type="error"
            showIcon
            title={
              exceededTracks.length === 1
                ? `Định hướng ${exceededTracks[0]!.track.trackCode} vượt định mức tín chỉ bắt buộc (${formatCredits(exceededTracks[0]!.projectedBB)} / ${formatCredits(exceededTracks[0]!.targetBB!)} TC).`
                : `Có ${exceededTracks.length} định hướng vượt định mức tín chỉ bắt buộc.`
            }
            description="Vui lòng bỏ bớt học phần bắt buộc hoặc chuyển mục 'Loại sau khi gán' sang Tự chọn."
          />
        )}

        <Typography.Text strong>
          2. Chọn học phần đã có trong khung
        </Typography.Text>
        <Typography.Text type="secondary" style={{ fontSize: 13 }}>
          Danh sách này chỉ gồm các học phần đã nằm trong khung chương trình. Để
          thêm học phần mới từ danh mục trường, hãy dùng nút{' '}
          <strong>Thêm học phần</strong> ở góc trên bên phải.
        </Typography.Text>
        {!toCommon && mode === 'MOVE' && selectedCommonCount > 0 && (
          <Alert
            type="warning"
            showIcon
            title={`Đang chọn ${selectedCommonCount} học phần từ Khung chung`}
            description="Thao tác Chuyển sẽ rút các học phần này khỏi Khung chung và chỉ giữ ở định hướng đích (các định hướng khác sẽ không còn học phần này)."
          />
        )}
        <Flex wrap gap="small" align="center" justify="space-between">
          <Flex wrap gap="small" align="center">
            <Input
              allowClear
              style={{ width: 260 }}
              placeholder="Tìm mã hoặc tên học phần..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select
              style={{ width: 190 }}
              aria-label="Lọc theo định hướng hiện tại"
              value={trackFilter}
              onChange={setTrackFilter}
              options={[
                { value: 'ALL', label: 'Tất cả' },
                { value: 'COMMON', label: 'Khung chung' },
                ...curriculum.tracks.map((t) => ({
                  value: t.id,
                  label: t.trackCode,
                })),
              ]}
            />
          </Flex>
          <Flex wrap gap={6} align="center" className="tabular">
            <Tag color="blue" style={{ marginInlineEnd: 0 }}>
              Đã chọn {selectedItemIds.length} học phần
            </Tag>
            <Tag style={{ marginInlineEnd: 0 }}>
              {formatCredits(selectedCredits)} TC
            </Tag>
            <Button
              size="small"
              disabled={selectedItemIds.length === 0}
              onClick={() => setSelectedItemIds([])}
            >
              Bỏ chọn
            </Button>
          </Flex>
        </Flex>
        <Table<CurriculumItem>
          size="small"
          rowKey="id"
          pagination={false}
          scroll={{ x: 760, y: 240 }}
          columns={columns}
          dataSource={visible}
          rowSelection={{
            selectedRowKeys: selectedItemIds,
            preserveSelectedRowKeys: true,
            getCheckboxProps: (row) => ({
              disabled: Boolean(disabledReason(row)),
            }),
            onChange: (keys) => setSelectedItemIds(keys.map(String)),
          }}
        />
      </Flex>
    </Modal>
  );
}

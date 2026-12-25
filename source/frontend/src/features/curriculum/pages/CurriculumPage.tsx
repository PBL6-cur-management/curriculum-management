import { EditOutlined } from '@ant-design/icons';
import { Button, Flex, Result, Segmented, Skeleton } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useParams, useSearchParams } from 'react-router';
import { FOCUS_PARAM } from '../../../routes';
import { ApiError } from '../../../shared/api/client';
import { RequestDraftBanner } from '../../../shared/change-requests/RequestDraftBanner';
import { palette, radius } from '../../../shared/design-system/tokens';
import type { CurriculumItem, ProgramTrack } from '../api/curriculum';
import { BulkAssignTrackModal } from '../components/BulkAssignTrackModal';
import { CurriculumAddButton } from '../components/CurriculumAddButton';
import { CurriculumFiltersBar } from '../components/CurriculumFiltersBar';
import { CurriculumItemModal } from '../components/CurriculumItemModal';
import { CurriculumStructureModal } from '../components/CurriculumStructureModal';
import { CurriculumTable } from '../components/CurriculumTable';
import {
  CurriculumTotals,
  ProgramCreditsLine,
} from '../components/CurriculumTotals';
import {
  CurriculumWarningsPanel,
  itemElementId,
} from '../components/CurriculumWarningsPanel';
import { ProgramTrackBar } from '../components/ProgramTrackBar';
import { ProgramTrackModal } from '../components/ProgramTrackModal';
import { RequisitesModal } from '../components/RequisitesModal';
import { SemesterBoard } from '../components/SemesterBoard';
import {
  CURRICULUM_VIEW,
  CURRICULUM_VIEW_LABELS,
  type CurriculumView,
} from '../constants/curriculumLabels';
import { useCurriculum } from '../hooks/useCurriculum';
import {
  EMPTY_CURRICULUM_FILTERS,
  useCurriculumFilters,
} from '../hooks/useCurriculumFilters';

const VIEW_OPTIONS = (
  Object.keys(CURRICULUM_VIEW_LABELS) as CurriculumView[]
).map((value) => ({ value, label: CURRICULUM_VIEW_LABELS[value] }));

export function CurriculumPage() {
  const { versionId = '' } = useParams();
  const { data: curriculum, isPending, error } = useCurriculum(versionId);
  const [view, setView] = useState<CurriculumView>(CURRICULUM_VIEW.rows);
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const focusedLocation = useRef<string | null>(null);
  const { filters, setFilters, visible, filtered } = useCurriculumFilters(
    curriculum?.items ?? [],
    searchParams.get('track') ?? undefined,
  );
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [bulkAssignOpen, setBulkAssignOpen] = useState(false);
  const [editingStructure, setEditingStructure] = useState(false);
  const [editing, setEditing] = useState<CurriculumItem | 'new' | null>(null);
  const [editingTrack, setEditingTrack] = useState<ProgramTrack | 'new' | null>(
    null,
  );
  const [requisitesOf, setRequisitesOf] = useState<CurriculumItem | null>(null);

  const focusId = searchParams.get(FOCUS_PARAM);
  const focusVisible = visible.some((row) => row.id === focusId);
  const focusKnown = Boolean(
    focusId && curriculum?.items.some((row) => row.id === focusId),
  );
  // Reveal once per navigation. Later searches may hide the focused row.
  useEffect(() => {
    if (!focusKnown) {
      focusedLocation.current = null;
      return;
    }
    if (focusedLocation.current === location.key) return;
    if (!focusVisible) {
      setFilters(EMPTY_CURRICULUM_FILTERS);
      return;
    }
    focusedLocation.current = location.key;
    document
      .getElementById(itemElementId(focusId!))
      ?.scrollIntoView({ block: 'center' });
  }, [focusKnown, focusVisible, focusId, location.key, setFilters]);

  if (isPending) return <Skeleton active />;
  if (!curriculum) {
    if (error instanceof ApiError && error.status === 403)
      return (
        <Result
          status="403"
          title="Bạn không có quyền xem khung chương trình này"
        />
      );
    return <Result status="404" title="Không tìm thấy khung chương trình" />;
  }

  const { version } = curriculum;
  const creditTrack =
    curriculum.tracks.find((track) => track.id === filters.trackFilter) ??
    curriculum.tracks[0];
  const credits = curriculum.trackCredits?.find(
    (entry) => entry.trackId === creditTrack?.id,
  );
  const canSelect = curriculum.canEditStructure;
  const itemIdSet = new Set(curriculum.items.map((item) => item.id));
  const validSelectedItemIds = selectedItemIds.filter((id) =>
    itemIdSet.has(id),
  );
  const includeCommon = filters.trackIncludeCommon ?? true;
  const showTrackSection =
    curriculum.tracks.length > 0 || curriculum.canEditStructure;

  return (
    <Flex vertical gap={10}>
      <RequestDraftBanner request={version.sourceRequest} />

      {/* Band 1: Unified credit summary + view toggle + primary action */}
      <Flex
        wrap
        align="center"
        justify="space-between"
        gap={10}
        style={{
          background: palette.white,
          border: `1px solid ${palette.slate200}`,
          borderRadius: radius.md,
          padding: '8px 14px',
        }}
      >
        <ProgramCreditsLine
          credits={credits ?? curriculum.programCredits}
          trackCode={
            credits ? creditTrack?.trackCode : curriculum.tracks[0]?.trackCode
          }
          semesterCount={version.semesterCount}
          action={
            curriculum.canEditStructure ? (
              <Button
                size="small"
                icon={<EditOutlined />}
                onClick={() => setEditingStructure(true)}
              >
                Sửa tín chỉ & học kỳ
              </Button>
            ) : undefined
          }
          inline
        />
        <Flex wrap align="center" gap={8}>
          <Segmented<CurriculumView>
            size="small"
            options={VIEW_OPTIONS}
            value={view}
            onChange={setView}
          />
          <CurriculumAddButton
            curriculum={curriculum}
            onAdd={() => setEditing('new')}
          />
        </Flex>
      </Flex>

      <CurriculumWarningsPanel
        warnings={curriculum.warnings}
        onViewItem={(itemId) => {
          const next = new URLSearchParams(searchParams);
          next.set(FOCUS_PARAM, itemId);
          setSearchParams(next, { replace: true, state: location.state });
        }}
      />

      {/* Band 2: Unified track pills (when present) + search & filters inside one clean card */}
      <Flex
        vertical
        gap={10}
        style={{
          background: palette.white,
          border: `1px solid ${palette.slate200}`,
          borderRadius: radius.md,
          padding: '10px 14px',
        }}
      >
        {showTrackSection && (
          <div
            style={{
              paddingBottom: 10,
              borderBottom: `1px solid ${palette.slate100}`,
            }}
          >
            <ProgramTrackBar
              embedded
              curriculum={curriculum}
              value={filters.trackFilter ?? 'ALL'}
              includeCommon={includeCommon}
              onToggleIncludeCommon={(next) =>
                setFilters({ ...filters, trackIncludeCommon: next })
              }
              canEdit={curriculum.canEditStructure}
              onChange={(trackFilter) =>
                setFilters({ ...filters, trackFilter })
              }
              onAdd={() => setEditingTrack('new')}
              onEdit={(track) => setEditingTrack(track)}
              onBulkAssign={() => setBulkAssignOpen(true)}
            />
          </div>
        )}
        <CurriculumFiltersBar
          embedded
          curriculum={curriculum}
          filters={filters}
          filtered={filtered}
          onChange={setFilters}
        />
      </Flex>

      {canSelect && validSelectedItemIds.length > 0 && (
        <Flex align="center" gap="small" wrap>
          <span>Đã chọn {validSelectedItemIds.length} học phần</span>
          <Button
            size="small"
            type="primary"
            onClick={() => setBulkAssignOpen(true)}
          >
            Gán định hướng
          </Button>
          <Button size="small" onClick={() => setSelectedItemIds([])}>
            Bỏ chọn
          </Button>
        </Flex>
      )}
      {view === CURRICULUM_VIEW.rows ? (
        <CurriculumTable
          selectedItemIds={canSelect ? validSelectedItemIds : undefined}
          onSelectItems={canSelect ? setSelectedItemIds : undefined}
          curriculum={curriculum}
          items={visible}
          sortable={!filtered && curriculum.canEditStructure}
          onEdit={setEditing}
          onRequisites={setRequisitesOf}
          focusId={focusId}
        />
      ) : (
        <SemesterBoard
          curriculum={curriculum}
          items={visible}
          onEdit={setEditing}
          onRequisites={setRequisitesOf}
        />
      )}
      <CurriculumTotals
        curriculum={curriculum}
        highlightedBlock={filters.blockSymbol}
      />
      {editing && (
        <CurriculumItemModal
          curriculum={curriculum}
          item={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {editingTrack && (
        <ProgramTrackModal
          versionId={version.id}
          track={editingTrack === 'new' ? null : editingTrack}
          onClose={() => setEditingTrack(null)}
        />
      )}
      {bulkAssignOpen && (
        <BulkAssignTrackModal
          curriculum={curriculum}
          initialItemIds={validSelectedItemIds}
          defaultTrackId={
            filters.trackFilter &&
            filters.trackFilter !== 'ALL' &&
            filters.trackFilter !== 'COMMON'
              ? filters.trackFilter
              : undefined
          }
          onClose={() => setBulkAssignOpen(false)}
          onSuccess={() => setSelectedItemIds([])}
        />
      )}
      {editingStructure && (
        <CurriculumStructureModal
          curriculum={curriculum}
          onClose={() => setEditingStructure(false)}
        />
      )}
      {requisitesOf && (
        <RequisitesModal
          versionId={version.id}
          item={requisitesOf}
          onClose={() => setRequisitesOf(null)}
        />
      )}
    </Flex>
  );
}

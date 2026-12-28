import { EditOutlined } from '@ant-design/icons';
import { Button, Flex, Result, Segmented, Skeleton } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useParams, useSearchParams } from 'react-router';
import { FOCUS_PARAM } from '../../../routes';
import { ApiError } from '../../../shared/api/client';
import { RequestDraftBanner } from '../../../shared/change-requests/RequestDraftBanner';
import { compareDecimals } from '../../../shared/decimal/decimal';
import { palette, radius } from '../../../shared/design-system/tokens';
import type {
  CreditBreakdown,
  Curriculum,
  CurriculumItem,
  ProgramTrack,
} from '../api/curriculum';
import { BulkAssignTrackModal } from '../components/BulkAssignTrackModal';
import { CurriculumAddButton } from '../components/CurriculumAddButton';
import { CurriculumFiltersBar } from '../components/CurriculumFiltersBar';
import { CurriculumItemModal } from '../components/CurriculumItemModal';
import { CurriculumStructureModal } from '../components/CurriculumStructureModal';
import { CurriculumTable } from '../components/CurriculumTable';
import {
  CurriculumTotals,
  ProgramCreditsLine,
  type AllTracksSummary,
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

function toCents(value: string): number {
  const num = Number(value);
  return Number.isFinite(num) ? Math.round(num * 100) : 0;
}

function formatCents(cents: number): string {
  const whole = Math.trunc(cents / 100);
  const frac = Math.abs(cents % 100);
  if (frac === 0) return String(whole);
  const padded = String(frac).padStart(2, '0').replace(/0+$/, '');
  return `${whole}.${padded}`;
}

function fallbackBreakdown(
  curriculum: Curriculum,
  trackId: string | null,
): CreditBreakdown {
  const items = curriculum.items.filter(
    (item) => (item.track?.id ?? null) === trackId,
  );
  const groups = curriculum.electiveGroups.filter(
    (group) => (group.trackId ?? null) === trackId,
  );
  let compulsory = 0;
  for (const item of items) {
    if (!item.isElective) compulsory += toCents(item.course.credits);
  }
  let elective = 0;
  for (const group of groups) {
    const memberCents = items
      .filter((item) => item.electiveGroup?.id === group.id)
      .map((item) => toCents(item.course.credits))
      .sort((a, b) => a - b);
    const byCourses = group.minCourses
      ? memberCents.slice(0, group.minCourses).reduce((a, b) => a + b, 0)
      : 0;
    const byCredits = group.minCredits ? toCents(group.minCredits) : 0;
    elective += Math.max(byCredits, byCourses);
  }
  return {
    compulsory: formatCents(compulsory),
    elective: formatCents(elective),
    total: formatCents(compulsory + elective),
  };
}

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
  const hasTracks = curriculum.tracks.length > 0;
  const activeTrackFilter = filters.trackFilter ?? 'ALL';
  const includeCommon = filters.trackIncludeCommon ?? true;
  const selectedTrack = curriculum.tracks.find(
    (track) => track.id === activeTrackFilter,
  );
  const selectedTrackCredits = selectedTrack
    ? curriculum.trackCredits?.find(
        (entry) => entry.trackId === selectedTrack.id,
      )
    : undefined;
  const commonCredits =
    curriculum.commonCredits ?? fallbackBreakdown(curriculum, null);

  let creditsLineCredits = curriculum.programCredits;
  let creditsLineLabel: string | undefined;
  let creditsLineShowDeclared = true;
  let allTracksSummary: AllTracksSummary | undefined;

  if (hasTracks) {
    if (activeTrackFilter === 'COMMON') {
      creditsLineLabel = 'Khung chung';
      creditsLineCredits = {
        computed: commonCredits,
        declared: commonCredits,
        mismatch: false,
      };
      creditsLineShowDeclared = false;
    } else if (selectedTrack) {
      if (includeCommon) {
        creditsLineLabel = `Khung chung + ${selectedTrack.trackCode}`;
        creditsLineCredits = selectedTrackCredits ?? curriculum.programCredits;
        creditsLineShowDeclared = true;
      } else {
        const trackComputed =
          selectedTrackCredits?.trackComputed ??
          fallbackBreakdown(curriculum, selectedTrack.id);
        const trackDeclared = selectedTrackCredits?.trackDeclared ?? null;
        creditsLineLabel = `Riêng ${selectedTrack.trackCode}`;
        creditsLineCredits = {
          computed: trackComputed,
          declared: trackDeclared ?? trackComputed,
          mismatch: Boolean(
            trackDeclared &&
              (compareDecimals(
                trackComputed.compulsory,
                trackDeclared.compulsory,
              ) !== 0 ||
                compareDecimals(
                  trackComputed.elective,
                  trackDeclared.elective,
                ) !== 0),
          ),
        };
        creditsLineShowDeclared = trackDeclared !== null;
      }
    } else {
      const entries =
        curriculum.trackCredits && curriculum.trackCredits.length > 0
          ? curriculum.trackCredits
          : [curriculum.programCredits];
      const sortedTotals = entries
        .map((e) => e.computed.total)
        .sort(compareDecimals);
      allTracksSummary = {
        trackCount: curriculum.tracks.length,
        common: commonCredits,
        minTotal: sortedTotals[0] ?? commonCredits.total,
        maxTotal: sortedTotals[sortedTotals.length - 1] ?? commonCredits.total,
        mismatchCount: entries.filter((e) => e.mismatch).length,
      };
    }
  }

  const scopedTotalsItems =
    hasTracks && activeTrackFilter !== 'ALL'
      ? curriculum.items.filter((item) => {
          if (activeTrackFilter === 'COMMON') return item.track === null;
          if (includeCommon) {
            return item.track === null || item.track.id === activeTrackFilter;
          }
          return item.track?.id === activeTrackFilter;
        })
      : undefined;
  const scopedTotalsLabel =
    hasTracks && activeTrackFilter !== 'ALL' ? creditsLineLabel : undefined;

  const canSelect = curriculum.canEditStructure;
  const itemIdSet = new Set(curriculum.items.map((item) => item.id));
  const validSelectedItemIds = selectedItemIds.filter((id) =>
    itemIdSet.has(id),
  );
  const showTrackSection = hasTracks || curriculum.canEditStructure;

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
          credits={creditsLineCredits}
          label={creditsLineLabel}
          showDeclared={creditsLineShowDeclared}
          allTracksSummary={allTracksSummary}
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
        scopedItems={scopedTotalsItems}
        scopeLabel={scopedTotalsLabel}
      />
      {editing && (
        <CurriculumItemModal
          curriculum={curriculum}
          item={editing === 'new' ? null : editing}
          defaultTrackId={selectedTrack?.id}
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

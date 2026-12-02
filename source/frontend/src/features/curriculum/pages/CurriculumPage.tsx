import { EditOutlined, UserSwitchOutlined } from '@ant-design/icons';
import { Button, Alert, Flex, Result, Segmented, Skeleton } from 'antd';
import { useEffect, useRef, useState } from 'react';
import {
  generatePath,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router';
import { FOCUS_PARAM, ROUTES } from '../../../routes';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { useCan } from '../../../shared/auth/useCan';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import { ApiError } from '../../../shared/api/client';
import { RequestDraftBanner } from '../../../shared/change-requests/RequestDraftBanner';
import { versionLabel } from '../../../shared/constants/versionLabels';
import { palette, radius } from '../../../shared/design-system/tokens';
import type { CurriculumItem, ProgramTrack } from '../api/curriculum';
import { BulkAssignTrackModal } from '../components/BulkAssignTrackModal';
import { CurriculumAddButton } from '../components/CurriculumAddButton';
import { CurriculumFiltersBar } from '../components/CurriculumFiltersBar';
import { CurriculumItemModal } from '../components/CurriculumItemModal';
import { CurriculumStructureModal } from '../components/CurriculumStructureModal';
import { ProgramTrackBar } from '../components/ProgramTrackBar';
import { ProgramTrackModal } from '../components/ProgramTrackModal';
import { CurriculumTable } from '../components/CurriculumTable';
import {
  CurriculumTotals,
  ProgramCreditsLine,
} from '../components/CurriculumTotals';
import { CurriculumWarningsPanel } from '../components/CurriculumWarningsPanel';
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
import { itemElementId } from '../components/CurriculumWarningsPanel';
import { useMe } from '../../../shared/auth/useMe';
import { useSemesters } from '../../../shared/releases/useReleaseOptions';
import {
  semesterLabel,
  type Semester,
} from '../../../shared/releases/semesters';
import { EligibilityReasons } from '../../../shared/registration-eligibility/EligibilityReasons';
import { EligibilityContextBar } from '../components/EligibilityContextBar';
import { useRegistrationEligibility } from '../hooks/useRegistrationEligibility';
import {
  ELIGIBILITY_CONTEXT_RELOAD_LIMIT,
  ELIGIBILITY_SEMESTER_PARAM,
  ELIGIBILITY_STUDENT_PARAM,
} from '../constants/curriculumLabels';

const VIEW_OPTIONS = (
  Object.keys(CURRICULUM_VIEW_LABELS) as CurriculumView[]
).map((value) => ({ value, label: CURRICULUM_VIEW_LABELS[value] }));

function currentSemester(semesters?: Semester[]): Semester | undefined {
  if (!Array.isArray(semesters) || semesters.length === 0) return undefined;
  const dated = semesters.filter(
    (s): s is Semester & { startDate: string } => s.startDate !== null,
  );
  if (dated.length === 0) return undefined;
  const today = new Date().toISOString().slice(0, 10);
  const started = dated
    .filter((s) => s.startDate <= today)
    .sort((a, b) => b.startDate.localeCompare(a.startDate));
  if (started.length > 0) return started[0];
  return [...dated].sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
}

export function CurriculumPage() {
  const { programId = '', versionId = '' } = useParams();
  const curriculumQuery = useCurriculum(versionId);
  const { data: curriculum, isPending, error } = curriculumQuery;
  const [view, setView] = useState<CurriculumView>(CURRICULUM_VIEW.rows);
  const [searchParams, setSearchParams] = useSearchParams();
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
  const [eligibilityBarOpen, setEligibilityBarOpen] = useState(false);
  const navigate = useNavigate();
  const { data: me } = useMe();
  const canViewEligibility = useCan(
    PERMISSIONS.studentViewRegistrationEligibility,
  );
  const staff =
    canViewEligibility &&
    Boolean(
      me?.roles?.some(
        (role) => role.roleCode === 'R1' || role.roleCode === 'R3',
      ),
    );
  const semesters = useSemesters();
  const studentId = searchParams.get(ELIGIBILITY_STUDENT_PARAM) ?? '';
  const semesterId = searchParams.get(ELIGIBILITY_SEMESTER_PARAM) ?? '';
  const knownSemester =
    Array.isArray(semesters.data) &&
    semesters.data.some(
      (semester) => semester.id === semesterId && semester.startDate !== null,
    );
  const evaluationSemester = Array.isArray(semesters.data)
    ? semesters.data.find((semester) => semester.id === semesterId)
    : undefined;
  const [selectionProgram, setSelectionProgram] = useState(programId);
  const sameProgram = selectionProgram === programId;
  const lookup =
    staff && studentId && knownSemester && sameProgram
      ? { studentId, programId, semesterId }
      : null;
  const eligibility = useRegistrationEligibility(lookup);
  const { refetch: refetchEligibility } = eligibility;
  const { refetch: refetchCurriculum } = curriculumQuery;
  const answer = eligibility.isError ? undefined : eligibility.data;
  const identityMatches = Boolean(
    answer &&
    lookup &&
    answer.context.studentId === lookup.studentId &&
    answer.context.programId === lookup.programId &&
    answer.context.semesterId === lookup.semesterId,
  );
  const studentMode = staff && Boolean(studentId);
  const contextKey = `${programId}:${studentId}:${semesterId}:${versionId}`;
  const [shownReason, setShownReason] = useState<{
    contextKey: string;
    itemId: string;
  } | null>(null);
  const reload = useRef({ key: '', count: 0 });
  const versionMatches = Boolean(
    identityMatches &&
    answer?.context.programVersionId === versionId &&
    curriculum?.version.id === versionId &&
    curriculum.version.programId === programId,
  );
  const curriculumItemIds = new Set(curriculum?.items.map((item) => item.id));
  const itemIds = new Set(answer?.items.map((item) => item.itemId));
  // On tracked programs, backend evaluates only the student's applicable frame (common-core + their track),
  // which is a valid subset of the full base curriculum. Every evaluated item must exist in the curriculum
  // and every common-core item must be covered; untracked programs still match 1-to-1.
  const itemSetMatches = Boolean(
    versionMatches &&
    answer &&
    curriculum &&
    answer.items.length === itemIds.size &&
    answer.items.every((item) => curriculumItemIds.has(item.itemId)) &&
    curriculum.items
      .filter((item) => item.track === null)
      .every((item) => itemIds.has(item.id)) &&
    (curriculum.tracks.length > 0 || curriculum.items.length === itemIds.size),
  );
  useEffect(() => {
    if (sameProgram) return;
    setSelectionProgram(programId);
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete(ELIGIBILITY_STUDENT_PARAM);
        next.delete(ELIGIBILITY_SEMESTER_PARAM);
        return next;
      },
      { replace: true },
    );
  }, [programId, sameProgram, setSearchParams]);
  useEffect(() => {
    if (
      !identityMatches ||
      !answer ||
      answer.context.programVersionId === versionId
    )
      return;
    const next = new URLSearchParams(searchParams);
    next.delete(FOCUS_PARAM);
    void navigate(
      `${generatePath(ROUTES.curriculum, { programId, versionId: answer.context.programVersionId })}?${next}`,
      { replace: true },
    );
  }, [identityMatches, answer, versionId, programId, searchParams, navigate]);
  useEffect(() => {
    if (!versionMatches || itemSetMatches || !answer || !curriculum) return;
    if (reload.current.key !== contextKey)
      reload.current = { key: contextKey, count: 0 };
    if (reload.current.count >= ELIGIBILITY_CONTEXT_RELOAD_LIMIT) return;
    reload.current.count++;
    void Promise.all([refetchEligibility(), refetchCurriculum()]);
  }, [
    versionMatches,
    itemSetMatches,
    answer,
    curriculum,
    contextKey,
    refetchEligibility,
    refetchCurriculum,
  ]);
  const changeContext = (
    nextStudent: string | undefined,
    nextSemester = semesterId,
  ) => {
    setShownReason(null);
    setEditing(null);
    setRequisitesOf(null);
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete(FOCUS_PARAM);
      if (nextStudent) next.set(ELIGIBILITY_STUDENT_PARAM, nextStudent);
      else next.delete(ELIGIBILITY_STUDENT_PARAM);
      if (nextSemester) next.set(ELIGIBILITY_SEMESTER_PARAM, nextSemester);
      else next.delete(ELIGIBILITY_SEMESTER_PARAM);
      return next;
    });
  };
  const showEligibilityBar = staff && (studentMode || eligibilityBarOpen);
  const contextBar = showEligibilityBar ? (
    <EligibilityContextBar
      key={programId}
      programId={programId}
      semesterId={knownSemester ? semesterId : ''}
      studentId={studentId || undefined}
      onSemesterChange={(next) => changeContext(undefined, next)}
      onStudentChange={(next) => changeContext(next)}
      onRecompute={
        lookup
          ? () => {
              setShownReason(null);
              void eligibility.refetch();
            }
          : undefined
      }
      computing={eligibility.isFetching}
    />
  ) : null;
  const eligibilityByItemId = itemSetMatches
    ? new Map(answer!.items.map((item) => [item.itemId, item]))
    : undefined;
  const focusId = searchParams.get(FOCUS_PARAM);
  const focusVisible = visible.some((row) => row.id === focusId);
  const focusKnown = Boolean(
    focusId && curriculum?.items.some((row) => row.id === focusId),
  );
  // Arriving from the consistency result: clear a filter that hides the row, then bring it into view.
  useEffect(() => {
    if (!focusKnown) return;
    if (!focusVisible) {
      setFilters(EMPTY_CURRICULUM_FILTERS);
      return;
    }
    document
      .getElementById(itemElementId(focusId!))
      ?.scrollIntoView({ block: 'center' });
  }, [focusKnown, focusVisible, focusId, setFilters]);
  if (studentId && !me) return <Skeleton active />;
  if (studentId && me && !staff)
    return (
      <Result
        status="403"
        title="Bạn không có quyền xem khung theo sinh viên"
        extra={
          <Button onClick={() => changeContext(undefined)}>
            Bỏ chọn sinh viên
          </Button>
        }
      />
    );
  if (studentMode && !knownSemester)
    return (
      <Flex vertical gap="middle">
        {contextBar}
        <Alert
          type="info"
          showIcon
          title="Chọn học kỳ để tính điều kiện đăng ký"
        />
      </Flex>
    );
  if (studentMode && eligibility.isError)
    return (
      <Flex vertical gap="middle">
        {contextBar}
        <Alert
          type="error"
          showIcon
          title={errorMessage(
            eligibility.error,
            'Không tính được điều kiện đăng ký; hãy kiểm tra ngữ cảnh và thử lại.',
          )}
        />
      </Flex>
    );
  if (studentMode && curriculumQuery.isError)
    return (
      <Flex vertical gap="middle">
        {contextBar}
        <Alert
          type="error"
          showIcon
          title={errorMessage(
            error,
            'Không tải được khung áp dụng; hãy thử tải lại.',
          )}
          action={
            <Button
              onClick={() => {
                void refetchCurriculum();
              }}
            >
              Tải lại khung
            </Button>
          }
        />
      </Flex>
    );
  if (
    isPending ||
    (studentMode &&
      (eligibility.isPending ||
        eligibility.isFetching ||
        (identityMatches && answer?.context.programVersionId !== versionId)))
  )
    return (
      <Flex vertical gap="middle">
        {contextBar}
        {studentMode && (
          <span>Đang mở khung của phiên bản áp dụng cho sinh viên...</span>
        )}
        <Skeleton active />
      </Flex>
    );
  if (studentMode && !itemSetMatches)
    return (
      <Flex vertical gap="middle">
        {contextBar}
        <Alert
          type="error"
          showIcon
          title="Khung chương trình đã thay đổi; hãy tải lại để tính điều kiện đăng ký"
        />
      </Flex>
    );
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
  const canSelect = !studentMode && curriculum.canEditStructure;
  const includeCommon = filters.trackIncludeCommon ?? true;
  // In student mode, display only courses that belong to the student's applicable frame (common + enrolled track).
  const displayItems =
    studentMode && eligibilityByItemId
      ? visible.filter((row) => eligibilityByItemId.has(row.id))
      : visible;
  const studentTrack =
    studentMode && eligibilityByItemId
      ? curriculum.items.find(
          (row) => row.track !== null && eligibilityByItemId.has(row.id),
        )?.track ?? null
      : null;
  const showTrackSection =
    !studentMode && (curriculum.tracks.length > 0 || curriculum.canEditStructure);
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
          credits={curriculum.programCredits}
          semesterCount={version.semesterCount}
          action={
            !studentMode && curriculum.canEditStructure ? (
              <Button
                size="small"
                icon={<EditOutlined />}
                onClick={() => setEditingStructure(true)}
              >
                Sửa TC & HK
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
          {staff && (
            <Button
              size="small"
              type={showEligibilityBar ? 'primary' : 'default'}
              ghost={showEligibilityBar}
              icon={<UserSwitchOutlined />}
              aria-expanded={showEligibilityBar}
              onClick={() => {
                if (studentMode) {
                  changeContext(undefined);
                  setEligibilityBarOpen(false);
                } else {
                  const nextOpen = !eligibilityBarOpen;
                  setEligibilityBarOpen(nextOpen);
                  if (nextOpen && !knownSemester) {
                    const active = currentSemester(semesters.data);
                    if (active) {
                      changeContext(undefined, active.id);
                    }
                  }
                }
              }}
            >
              Kiểm tra ĐK SV
            </Button>
          )}
          {!studentMode && (
            <CurriculumAddButton
              curriculum={curriculum}
              onAdd={() => setEditing('new')}
            />
          )}
        </Flex>
      </Flex>

      <CurriculumWarningsPanel warnings={curriculum.warnings} />
      {contextBar}
      {studentMode && answer && (
        <>
          <Alert
            type="info"
            showIcon
            title={`Học kỳ xét: ${evaluationSemester ? semesterLabel(evaluationSemester) : semesterId} · ${answer.context.source === 'COHORT' ? 'Theo khóa' : 'Ngoại lệ'} · ${versionLabel(version)}${studentTrack ? ` · Chuyên ngành ${studentTrack.trackCode}` : ''} · ${displayItems.length} học phần áp dụng`}
          />
          {answer.warnings.length > 0 && (
            <Alert
              type="warning"
              showIcon
              title="Cần kiểm tra cấu hình điều kiện"
              description={
                <ul>
                  {answer.warnings.map((warning) => (
                    <li key={`${warning.code}:${warning.course.id}`}>
                      {warning.message}
                    </li>
                  ))}
                </ul>
              }
            />
          )}
        </>
      )}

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

      {canSelect && selectedItemIds.length > 0 && (
        <Flex align="center" gap="small" wrap>
          <span>Đã chọn {selectedItemIds.length} học phần</span>
          <Button size="small" type="primary" onClick={() => setBulkAssignOpen(true)}>
            Gán chuyên ngành
          </Button>
          <Button size="small" onClick={() => setSelectedItemIds([])}>
            Bỏ chọn
          </Button>
        </Flex>
      )}
      {view === CURRICULUM_VIEW.rows ? (
        <CurriculumTable
          selectedItemIds={canSelect ? selectedItemIds : undefined}
          onSelectItems={canSelect ? setSelectedItemIds : undefined}
          curriculum={curriculum}
          items={displayItems}
          sortable={!studentMode && !filtered && curriculum.canEditStructure}
          studentMode={studentMode}
          eligibilityByItemId={eligibilityByItemId}
          onShowEligibility={(itemId) => setShownReason({ contextKey, itemId })}
          onEdit={setEditing}
          onRequisites={setRequisitesOf}
          focusId={focusId}
        />
      ) : (
        <SemesterBoard
          curriculum={curriculum}
          items={displayItems}
          studentMode={studentMode}
          eligibilityByItemId={eligibilityByItemId}
          onShowEligibility={(itemId) => setShownReason({ contextKey, itemId })}
          onEdit={setEditing}
          onRequisites={setRequisitesOf}
        />
      )}
      <CurriculumTotals
        curriculum={curriculum}
        highlightedBlock={filters.blockSymbol}
      />
      {studentMode && (
        <EligibilityReasons
          item={
            shownReason?.contextKey === contextKey
              ? (eligibilityByItemId?.get(shownReason.itemId) ?? null)
              : null
          }
          onClose={() => setShownReason(null)}
        />
      )}
      {!studentMode && editing && (
        <CurriculumItemModal
          curriculum={curriculum}
          item={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {!studentMode && editingTrack && (
        <ProgramTrackModal
          versionId={version.id}
          track={editingTrack === 'new' ? null : editingTrack}
          onClose={() => setEditingTrack(null)}
        />
      )}
      {!studentMode && bulkAssignOpen && (
        <BulkAssignTrackModal
          curriculum={curriculum}
          initialItemIds={selectedItemIds}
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
      {!studentMode && editingStructure && (
        <CurriculumStructureModal
          curriculum={curriculum}
          onClose={() => setEditingStructure(false)}
        />
      )}
      {!studentMode && requisitesOf && (
        <RequisitesModal
          versionId={version.id}
          item={requisitesOf}
          onClose={() => setRequisitesOf(null)}
        />
      )}
    </Flex>
  );
}

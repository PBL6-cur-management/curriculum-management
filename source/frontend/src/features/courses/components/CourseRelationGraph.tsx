import {
  CompressOutlined,
  ReloadOutlined,
  ZoomInOutlined,
  ZoomOutOutlined,
} from '@ant-design/icons';
import {
  Button,
  Flex,
  Input,
  Pagination,
  Skeleton,
  Space,
  Tooltip,
  Typography,
} from 'antd';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { generatePath, useNavigate } from 'react-router';
import { ROUTES } from '../../../routes';
import {
  GRAPH_LINK_STYLES,
  type CanvasRelation,
} from '../../publication/components/courseGraphStyles';
import {
  GRAPH_ZOOM_STEP,
  layoutCourseRelations,
  MAX_GRAPH_ZOOM,
  MAX_INLINE_GRAPH_HEIGHT,
  MIN_GRAPH_ZOOM,
  relationBranches,
  RELATION_GRAPH_LABELS,
  type FocusCourse,
  type RelationRow,
} from './courseRelationLayout';

function UnavailableCanvas({ onUnavailable }: { onUnavailable?: () => void }) {
  useEffect(() => {
    onUnavailable?.();
  }, [onUnavailable]);
  return <></>;
}

// Courses without relationships do not need to download G6.
const CourseGraphCanvas = lazy(() =>
  import('../../publication/components/CourseGraphCanvas')
    .then(({ CourseGraphCanvas }) => ({ default: CourseGraphCanvas }))
    .catch(() => ({ default: UnavailableCanvas })),
);

interface CourseRelationGraphProps {
  course: FocusCourse;
  rows: RelationRow[];
  onUnavailable: () => void;
  // Optional controlled filter, so the relation table can follow the same search box.
  query?: string;
  onQueryChange?: (query: string) => void;
}

function LinkSample({ type }: { type: CanvasRelation }) {
  const { stroke, lineWidth, lineDash } = GRAPH_LINK_STYLES[type];
  return (
    <svg aria-hidden width="36" height="14" viewBox="0 0 36 14">
      <path
        d="M1 7H32"
        stroke={stroke}
        strokeWidth={lineWidth}
        strokeDasharray={lineDash?.join(' ')}
      />
      <path d="M27 2L36 7L27 12Z" fill={stroke} />
      {type === 'EQUIVALENT' && <path d="M9 2L0 7L9 12Z" fill={stroke} />}
    </svg>
  );
}

export function CourseRelationGraph({
  course,
  rows,
  onUnavailable,
  query: controlledQuery,
  onQueryChange,
}: CourseRelationGraphProps) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(1);
  const [localQuery, setLocalQuery] = useState('');
  const [viewMode, setViewMode] = useState<'auto' | 'fit' | 'manual'>('auto');
  const [manualZoom, setManualZoom] = useState(1);
  const [resetToken, setResetToken] = useState(0);
  const query = controlledQuery ?? localQuery;
  const setQuery = onQueryChange ?? setLocalQuery;
  const navigate = useNavigate();
  useEffect(() => {
    const host = box.current;
    if (!host) return;
    if (typeof ResizeObserver === 'undefined') {
      onUnavailable();
      return;
    }
    const observer = new ResizeObserver(([entry]) => {
      const next = Math.floor(entry.contentRect.width);
      if (next > 0) setWidth(next);
    });
    observer.observe(host);
    return () => observer.disconnect();
  }, [onUnavailable]);
  const branches = useMemo(
    () => relationBranches(course, rows, query),
    [course, rows, query],
  );
  const showFilter =
    rows.length +
      (course.equivalenceGroup?.members.filter((m) => m.id !== course.id)
        .length ?? 0) >
    4;
  const noHits = branches.counts.size === 0;
  const layout = useMemo(
    () => (width ? layoutCourseRelations(course, branches, width, page) : null),
    [course, branches, width, page],
  );
  const autoFit = Boolean(layout && layout.height > MAX_INLINE_GRAPH_HEIGHT);
  const isFitToView = viewMode === 'fit' || (viewMode === 'auto' && autoFit);
  const effectiveZoom = !layout
    ? 1
    : isFitToView
      ? layout.fitScale
      : viewMode === 'manual'
        ? manualZoom
        : 1;

  const handleZoomOut = () => {
    const next = Math.max(
      MIN_GRAPH_ZOOM,
      Number((effectiveZoom - GRAPH_ZOOM_STEP).toFixed(2)),
    );
    setViewMode('manual');
    setManualZoom(next);
  };

  const handleZoomIn = () => {
    const next = Math.min(
      MAX_GRAPH_ZOOM,
      Number((effectiveZoom + GRAPH_ZOOM_STEP).toFixed(2)),
    );
    setViewMode('manual');
    setManualZoom(next);
  };

  const handleFitToView = () => {
    setViewMode('fit');
    setResetToken((count) => count + 1);
  };

  const handleResetView = () => {
    setViewMode('auto');
    setManualZoom(1);
    setResetToken((count) => count + 1);
  };

  return (
    <Flex vertical gap="small" ref={box} style={{ minWidth: 0 }}>
      {(showFilter || query) && (
        <Input
          allowClear
          aria-label="Lọc sơ đồ quan hệ"
          style={{ maxWidth: 400 }}
          placeholder="Lọc theo mã, tên hoặc loại quan hệ"
          value={query}
          onChange={({ target }) => {
            setPage(1);
            setViewMode('auto');
            setQuery(target.value);
          }}
        />
      )}
      {noHits && (
        <Typography.Text role="status">
          Không có quan hệ khớp. Thử mã học phần hoặc xóa bộ lọc.
        </Typography.Text>
      )}
      <Flex justify="space-between" align="center" wrap gap="small">
        <Flex wrap gap="small">
          {Array.from(branches.counts, ([type, count]) => (
            <Flex align="center" gap={6} key={type}>
              <LinkSample type={type} />
              <Typography.Text>
                {RELATION_GRAPH_LABELS[type]} ({count})
              </Typography.Text>
            </Flex>
          ))}
        </Flex>
        {layout && !noHits && (
          <Space size={4} wrap>
            <Tooltip title="Thu nhỏ sơ đồ">
              <Button
                size="small"
                icon={<ZoomOutOutlined />}
                aria-label="Thu nhỏ sơ đồ"
                disabled={effectiveZoom <= MIN_GRAPH_ZOOM}
                onClick={handleZoomOut}
              />
            </Tooltip>
            <Typography.Text
              type="secondary"
              className="tabular"
              style={{ minWidth: 44, textAlign: 'center', fontSize: 13 }}
            >
              {Math.round(effectiveZoom * 100)}%
            </Typography.Text>
            <Tooltip title="Phóng to sơ đồ">
              <Button
                size="small"
                icon={<ZoomInOutlined />}
                aria-label="Phóng to sơ đồ"
                disabled={effectiveZoom >= MAX_GRAPH_ZOOM}
                onClick={handleZoomIn}
              />
            </Tooltip>
            <Button
              size="small"
              type={isFitToView ? 'primary' : 'default'}
              icon={<CompressOutlined />}
              aria-pressed={isFitToView}
              onClick={handleFitToView}
            >
              Vừa khung nhìn
            </Button>
            <Button
              size="small"
              icon={<ReloadOutlined />}
              onClick={handleResetView}
            >
              Đặt lại góc nhìn
            </Button>
          </Space>
        )}
      </Flex>
      {layout && layout.total > layout.pageSize && (
        <Pagination
          size="small"
          current={layout.current}
          total={layout.total}
          pageSize={layout.pageSize}
          showSizeChanger={false}
          onChange={(nextPage) => {
            setPage(nextPage);
            setViewMode('auto');
          }}
          showTotal={(total, [first, last]) =>
            `Sơ đồ hiển thị ${first}–${last} trong ${total} quan hệ`
          }
        />
      )}
      {layout && !noHits && (
        <div
          key={layout.current}
          style={{
            border: '1px solid var(--ctdt-color-border-secondary, #e2e8f0)',
            borderRadius: 8,
            overflow: 'hidden',
          }}
        >
          <Suspense
            fallback={<Skeleton active title={false} paragraph={{ rows: 3 }} />}
          >
            <CourseGraphCanvas
              nodes={layout.nodes}
              edges={layout.edges}
              width={layout.width}
              height={layout.viewportHeight}
              vertical={layout.vertical}
              focus={course.id}
              interactive
              fitToView={isFitToView}
              zoom={effectiveZoom}
              resetToken={resetToken}
              ariaLabel={`Sơ đồ quan hệ của ${course.courseCode}. Xem bảng quan hệ và nhóm tương đương để đọc chi tiết.`}
              onUnavailable={onUnavailable}
              onSelect={(id) => {
                const target = layout.nodes.find((node) => node.id === id);
                if (target && target.courseId !== course.id)
                  void navigate(
                    generatePath(ROUTES.courseDetail, {
                      courseId: target.courseId,
                    }),
                  );
              }}
            />
          </Suspense>
        </div>
      )}
      {!noHits && (
        <Typography.Text type="secondary">
          {rows.length > 0 &&
            'Mũi tên hướng tới học phần phụ thuộc hoặc học phần thay thế. '}
          Kéo nền để di chuyển, dùng nút thu phóng hoặc Vừa khung nhìn để quan
          sát trọn vẹn. Chọn một học phần trên sơ đồ để xem chi tiết.
        </Typography.Text>
      )}
    </Flex>
  );
}

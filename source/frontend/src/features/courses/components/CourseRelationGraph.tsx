import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { Button, Flex, Input, Skeleton, Typography } from 'antd';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { generatePath, useNavigate } from 'react-router';
import { ROUTES } from '../../../routes';
import {
  GRAPH_LINK_STYLES,
  type CanvasRelation,
} from '../../publication/components/courseGraphStyles';
import {
  layoutCourseRelations,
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
            setQuery(target.value);
            setPage(1);
          }}
        />
      )}
      {noHits && (
        <Typography.Text role="status">
          Không có quan hệ khớp. Thử mã học phần hoặc xóa bộ lọc.
        </Typography.Text>
      )}
      <Flex wrap gap="middle" align="center" justify="space-between">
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
        {layout && layout.pages > 1 && (
          <Flex gap="small" align="center">
            <Button
              aria-label="Trang trước"
              icon={<LeftOutlined />}
              size={layout.vertical ? 'large' : 'middle'}
              disabled={layout.page === 1}
              onClick={() => setPage(layout.page - 1)}
            />
            <Typography.Text aria-live="polite" className="tabular">
              Trang {layout.page} / {layout.pages}
            </Typography.Text>
            <Button
              aria-label="Trang sau"
              icon={<RightOutlined />}
              size={layout.vertical ? 'large' : 'middle'}
              disabled={layout.page === layout.pages}
              onClick={() => setPage(layout.page + 1)}
            />
          </Flex>
        )}
      </Flex>
      {layout && !noHits && (
        <Suspense
          fallback={<Skeleton active title={false} paragraph={{ rows: 3 }} />}
        >
          <CourseGraphCanvas
            nodes={layout.nodes}
            edges={layout.edges}
            width={layout.width}
            height={layout.height}
            vertical={layout.vertical}
            focus={course.id}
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
      )}
      {!noHits && (
        <Typography.Text type="secondary">
          {rows.length > 0 &&
            'Mũi tên hướng tới học phần phụ thuộc hoặc học phần thay thế. '}
          Chọn một học phần trên sơ đồ để xem chi tiết.
        </Typography.Text>
      )}
    </Flex>
  );
}

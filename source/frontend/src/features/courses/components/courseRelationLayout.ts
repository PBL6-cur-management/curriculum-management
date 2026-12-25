import type {
  CanvasEdge,
  CanvasNode,
} from '../../publication/components/CourseGraphCanvas';
import type { CanvasRelation } from '../../publication/components/courseGraphStyles';
import type { CourseRelation, RelatedCourse } from '../api/courseRelations';
import type { CourseDetail } from '../api/courses';
import { COURSE_STATUS_LABELS } from '../constants/courseLabels';
import {
  RELATION_TYPE_LABELS,
  relationLabel,
} from '../constants/relationLabels';

export interface RelationRow {
  relation: CourseRelation;
  other: RelatedCourse;
  label: string;
  incoming: boolean;
}

export function toRelationRow(
  relation: CourseRelation,
  courseId: string,
): RelationRow {
  const incoming = relation.targetCourse.id === courseId;
  return {
    relation,
    incoming,
    label: relationLabel(relation.relationType, incoming ? 'target' : 'source'),
    other: incoming ? relation.sourceCourse : relation.targetCourse,
  };
}

interface Neighbour {
  id: string;
  course: RelatedCourse;
  type: CanvasRelation;
  caption: string;
}

interface RelationNode extends CanvasNode {
  courseId: string;
}

export type FocusCourse = Pick<
  CourseDetail,
  'id' | 'courseCode' | 'courseName' | 'equivalenceGroup'
>;

export const RELATION_GRAPH_LABELS: Record<CanvasRelation, string> = {
  ...RELATION_TYPE_LABELS,
  EQUIVALENT: 'Tương đương',
};

// A course can have several different links to the same neighbour, even in opposite
// directions. Give each link a separate visual endpoint and retain the real navigation ID.
function searchKey(value: string) {
  return value
    .toLocaleLowerCase('vi-VN')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replaceAll('đ', 'd')
    .trim();
}

function scoreLabel(relation: CourseRelation) {
  return relation.relationType === 'PREREQUISITE' && relation.minScore !== null
    ? ` ≥ ${relation.minScore}/10`
    : '';
}

// Same matching as the graph filter, so the table below can follow the same search box.
export function rowMatchesQuery(row: RelationRow, query: string): boolean {
  const needle = searchKey(query);
  if (!needle) return true;
  return searchKey(
    [
      row.other.courseCode,
      row.other.courseName,
      RELATION_GRAPH_LABELS[row.relation.relationType],
      row.label,
      scoreLabel(row.relation),
    ].join(' '),
  ).includes(needle);
}

export function relationBranches(
  course: FocusCourse,
  rows: RelationRow[],
  query = '',
) {
  const needle = searchKey(query);
  const incoming: Neighbour[] = [];
  const outgoing: Neighbour[] = [];
  const counts = new Map<CanvasRelation, number>();
  function add(branch: Neighbour[], item: Neighbour) {
    branch.push(item);
    counts.set(item.type, (counts.get(item.type) ?? 0) + 1);
  }
  for (const row of rows) {
    if (!rowMatchesQuery(row, query)) continue;
    const { relation, other, incoming: isIncoming, label } = row;
    const type = relation.relationType;
    const score = scoreLabel(relation);
    add(isIncoming ? incoming : outgoing, {
      id: `relation:${relation.id}`,
      course: other,
      type,
      caption:
        type === 'REPLACEMENT' ? label : RELATION_TYPE_LABELS[type] + score,
    });
  }
  for (const member of course.equivalenceGroup?.members ?? []) {
    if (member.id === course.id) continue;
    if (
      needle &&
      !searchKey(
        `${member.courseCode} ${member.courseName} Tương đương · ${member.credits} TC`,
      ).includes(needle)
    )
      continue;
    add(incoming.length < outgoing.length ? incoming : outgoing, {
      id: `equivalent:${member.id}`,
      course: member,
      type: 'EQUIVALENT',
      caption: `Tương đương · ${member.credits} TC`,
    });
  }
  return { incoming, outgoing, counts };
}

const NODE_HEIGHT = 88;
const ROW_STEP = NODE_HEIGHT + 12;
const MOBILE_STEP = NODE_HEIGHT + 44;

export const MAX_INLINE_GRAPH_HEIGHT = 720;
export const MIN_GRAPH_ZOOM = 0.2;
export const MAX_GRAPH_ZOOM = 2;
export const GRAPH_ZOOM_STEP = 0.2;

export function computeFitScale(
  graphHeight: number,
  viewportHeight = MAX_INLINE_GRAPH_HEIGHT,
): number {
  if (graphHeight <= viewportHeight || graphHeight <= 0) return 1;
  return Math.max(
    MIN_GRAPH_ZOOM,
    Math.min(1, Number((viewportHeight / graphHeight).toFixed(2))),
  );
}

// Show up to 48 relations on desktop in one single page (24 on mobile), keeping
// canvas height safely within browser pixel limits even on high-DPR displays.
export const RELATIONS_PER_PAGE = 48;
export const MOBILE_RELATIONS_PER_PAGE = 24;
export function layoutCourseRelations(
  course: FocusCourse,
  branches: ReturnType<typeof relationBranches>,
  availableWidth: number,
  page = 1,
) {
  const width = Math.min(availableWidth, 960);
  const vertical = width < 680;
  const pageSize = vertical ? MOBILE_RELATIONS_PER_PAGE : RELATIONS_PER_PAGE;
  const total = branches.incoming.length + branches.outgoing.length;
  const current = Math.max(1, Math.min(page, Math.ceil(total / pageSize)));
  const start = (current - 1) * pageSize;
  const end = start + pageSize;
  const left = branches.incoming.slice(start, end);
  const right = branches.outgoing.slice(
    Math.max(0, start - branches.incoming.length),
    Math.max(0, end - branches.incoming.length),
  );
  const height = vertical
    ? NODE_HEIGHT + 12 + (left.length + right.length) * MOBILE_STEP
    : Math.max(left.length, right.length, 1) * ROW_STEP;
  const nodeWidth = vertical
    ? Math.min(width - 12, 280)
    : Math.min(224, Math.floor((width - 144) / 3));
  const x = width / 2;
  const y = vertical
    ? NODE_HEIGHT / 2 + 6 + left.length * MOBILE_STEP
    : height / 2;
  const ports: NonNullable<CanvasNode['ports']> = [];
  const nodes: RelationNode[] = [
    {
      id: course.id,
      courseId: course.id,
      x,
      y,
      width: nodeWidth,
      height: NODE_HEIGHT,
      courseCode: course.courseCode,
      courseName: course.courseName,
      caption: 'Đang xem',
      ports,
    },
  ];
  const edges: CanvasEdge[] = [];
  function place(items: Neighbour[], incoming: boolean) {
    const side = incoming ? -1 : 1;
    items.forEach((item, index) => {
      const other = item.course;
      const status =
        other.status === 'ACTIVE' ? '' : COURSE_STATUS_LABELS[other.status];
      // Space arrowheads along the edge of the selected node, away from its corners.
      const port = vertical ? undefined : item.id;
      if (port)
        ports.push({
          key: port,
          placement: [incoming ? 0 : 1, (index + 1) / (items.length + 1)],
        });
      nodes.push({
        id: item.id,
        courseId: other.id,
        courseCode: status
          ? `${other.courseCode} · ${status}`
          : other.courseCode,
        courseName: other.courseName,
        caption: item.caption,
        ports: port
          ? [{ key: port, placement: [incoming ? 1 : 0, 0.5] }]
          : undefined,
        width: nodeWidth,
        height: NODE_HEIGHT,
        x: vertical ? x : x + side * (x - nodeWidth / 2 - 6),
        y: vertical
          ? incoming
            ? y - (items.length - index) * MOBILE_STEP
            : y + (index + 1) * MOBILE_STEP
          : y + (index - (items.length - 1) / 2) * ROW_STEP,
      });
      edges.push({
        id: `link:${item.id}`,
        source: incoming ? item.id : course.id,
        target: incoming ? course.id : item.id,
        relationType: item.type,
        port,
      });
    });
  }
  place(left, true);
  place(right, false);
  const viewportHeight = Math.min(height, MAX_INLINE_GRAPH_HEIGHT);
  const fitScale = computeFitScale(height, viewportHeight);
  return {
    nodes,
    edges,
    width,
    height,
    viewportHeight,
    fitScale,
    vertical,
    total,
    current,
    pageSize,
  };
}

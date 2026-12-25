import { describe, expect, it } from 'vitest';
import type { CourseRelation, RelatedCourse } from '../api/courseRelations';
import {
  computeFitScale,
  layoutCourseRelations,
  MAX_INLINE_GRAPH_HEIGHT,
  relationBranches,
  rowMatchesQuery,
  toRelationRow,
} from './courseRelationLayout';

function course(id: string): RelatedCourse {
  return {
    id,
    courseCode: id.toUpperCase(),
    courseName: `Học phần ${id}`,
    status: 'ACTIVE',
    credits: '3',
  };
}
const focus = { ...course('a'), equivalenceGroup: null };
function row(
  id: string,
  relationType: CourseRelation['relationType'],
  incoming: boolean,
  other = course(id),
) {
  return toRelationRow(
    {
      id,
      relationType,
      sourceCourse: incoming ? other : focus,
      targetCourse: incoming ? focus : other,
      minScore: relationType === 'PREREQUISITE' ? '0' : null,
      editPath: null,
    },
    focus.id,
  );
}

describe('catalog course graph', () => {
  it('centres the course, preserves direction, zero scores and multiple links to the same course', () => {
    const same = course('b');
    const branches = relationBranches(focus, [
      row('1', 'PREREQUISITE', true, same),
      row('2', 'PRIOR', true, same),
      row('3', 'COREQUISITE', false, same),
      row('4', 'REPLACEMENT', false, same),
      row('5', 'REPLACEMENT', true, {
        ...course('old'),
        status: 'DISCONTINUED',
      }),
    ]);
    const { nodes, edges, width, height } = layoutCourseRelations(
      focus,
      branches,
      900,
    );
    const centre = nodes[0];
    expect(centre).toMatchObject({ id: 'a', x: width / 2, y: height / 2 });
    expect(nodes.filter((item) => item.courseId === 'b')).toHaveLength(4);
    expect(new Set(nodes.map((node) => node.id)).size).toBe(6);
    expect(edges).toHaveLength(5);
    for (const edge of edges) {
      const source = nodes.find((node) => node.id === edge.source)!;
      const target = nodes.find((node) => node.id === edge.target)!;
      expect(source.x).toBeLessThan(target.x);
      expect([source.id, target.id]).toContain(focus.id);
    }
    expect(nodes.map((item) => item.caption)).toEqual([
      'Đang xem',
      'Tiên quyết ≥ 0/10',
      'Học trước',
      'Thay thế cho',
      'Song hành',
      'Được thay thế bởi',
    ]);
    expect(nodes.find((item) => item.courseId === 'old')?.courseCode).toContain(
      'Ngừng mở lớp',
    );
    expect(nodes.every((node) => !('semester' in node))).toBe(true);
  });

  it('keeps equivalence separate from ordering links, skips self and retains actual credits', () => {
    const courseWithGroup = {
      ...focus,
      equivalenceGroup: {
        id: 'g',
        groupCode: 'GROUP',
        members: [focus, { ...course('b'), credits: '2.5' }],
      },
    };
    const branches = relationBranches(courseWithGroup, []);
    const { edges, nodes } = layoutCourseRelations(
      courseWithGroup,
      branches,
      320,
    );
    expect(edges).toHaveLength(1);
    expect(edges[0].relationType).toBe('EQUIVALENT');
    expect(nodes[1]).toMatchObject({
      courseId: 'b',
      caption: 'Tương đương · 2.5 TC',
    });
  });

  it.each([390, 960])(
    'paginates all 140 relations within the canvas budget at %i px',
    (width) => {
      const rows = Array.from({ length: 140 }, (_, i) =>
        row(String(i), 'PRIOR', true),
      );
      const branches = relationBranches(focus, rows);
      const ids = new Set<string>();
      const first = layoutCourseRelations(focus, branches, width, 1);
      for (
        let page = 1;
        page <= Math.ceil(rows.length / first.pageSize);
        page++
      ) {
        const layout = layoutCourseRelations(focus, branches, width, page);
        expect(layout.height).toBeLessThan(5000);
        expect(layout.height * 3).toBeLessThan(16384);
        layout.edges.forEach((edge) => ids.add(edge.id));
      }
      expect(ids.size).toBe(140);
    },
  );

  it.each(['Cần đạt', '5/10', 'Tiên quyết', 'hoc phan B'])(
    'shares table matching for %s',
    (query) => {
      const target = row('b', 'PREREQUISITE', true);
      target.relation.minScore = '5';
      const rows = [target, row('c', 'PRIOR', true)];
      expect(rows.filter((item) => rowMatchesQuery(item, query))).toEqual([
        target,
      ]);
      expect(
        relationBranches(focus, rows, query).incoming.map(
          (item) => item.course.id,
        ),
      ).toEqual(['b']);
    },
  );

  it.each([270, 680, 1200])(
    'lays out all branches in a single view within %i px without overlapping nodes',
    (width) => {
      const rows = Array.from({ length: 23 }, (_, i) =>
        row(String(i), 'PRIOR', i < 17),
      );
      const branches = relationBranches(focus, rows);
      const layout = layoutCourseRelations(focus, branches, width);
      expect(layout.vertical).toBe(width < 680);
      expect(layout.width).toBeLessThanOrEqual(width);
      const all: string[] = [];
      for (const node of layout.nodes) {
        expect(node.x - node.width! / 2).toBeGreaterThanOrEqual(0);
        expect(node.x + node.width! / 2).toBeLessThanOrEqual(layout.width);
        expect(node.y - node.height! / 2).toBeGreaterThanOrEqual(0);
        expect(node.y + node.height! / 2).toBeLessThanOrEqual(layout.height);
        if (node.courseId !== focus.id) all.push(node.courseId);
        for (const other of layout.nodes) {
          if (other.id === node.id) continue;
          expect(
            Math.abs(node.x - other.x) >= node.width! ||
              Math.abs(node.y - other.y) >= node.height!,
          ).toBe(true);
        }
      }
      expect(all.sort()).toEqual(rows.map((item) => item.other.id).sort());
    },
  );

  it('caps inline viewportHeight to MAX_INLINE_GRAPH_HEIGHT and computes fitScale for 48 same-side relations (P1-8)', () => {
    const rows = Array.from({ length: 48 }, (_, i) =>
      row(String(i), 'PRIOR', true),
    );
    const branches = relationBranches(focus, rows);
    const layout = layoutCourseRelations(focus, branches, 960, 1);
    expect(layout.height).toBe(4800);
    expect(layout.viewportHeight).toBe(MAX_INLINE_GRAPH_HEIGHT);
    expect(layout.fitScale).toBe(computeFitScale(4800, MAX_INLINE_GRAPH_HEIGHT));
    expect(layout.fitScale).toBeGreaterThanOrEqual(0.2);
    expect(layout.fitScale).toBeLessThan(1);
  });
});

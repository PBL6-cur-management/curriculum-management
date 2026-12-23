import { describe, expect, it } from 'vitest';
import type { CourseRelation, RelatedCourse } from '../api/courseRelations';
import {
  layoutCourseRelations,
  relationBranches,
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
      1,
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
      1,
    );
    expect(edges).toHaveLength(1);
    expect(edges[0].relationType).toBe('EQUIVALENT');
    expect(nodes[1]).toMatchObject({
      courseId: 'b',
      caption: 'Tương đương · 2.5 TC',
    });
  });

  it.each([270, 680, 1200])(
    'pages all branches within the available %i px without overlapping nodes',
    (width) => {
      const rows = Array.from({ length: 23 }, (_, i) =>
        row(String(i), 'PRIOR', i < 17),
      );
      const branches = relationBranches(focus, rows);
      const last = layoutCourseRelations(focus, branches, width, 999);
      expect(last.page).toBe(last.pages);
      expect(last.vertical).toBe(width < 680);
      const all: string[] = [];
      for (let page = 1; page <= last.pages; page++) {
        const layout = layoutCourseRelations(focus, branches, width, page);
        expect(layout.height).toBeLessThanOrEqual(400);
        expect(layout.width).toBeLessThanOrEqual(width);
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
      }
      expect(all.sort()).toEqual(rows.map((item) => item.other.id).sort());
    },
  );
});

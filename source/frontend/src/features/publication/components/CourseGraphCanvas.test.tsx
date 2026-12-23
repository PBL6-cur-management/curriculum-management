import type { GraphOptions } from '@antv/g6';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CourseGraphCanvas, type CanvasEdge } from './CourseGraphCanvas';

const graph = vi.hoisted(() => ({
  create: vi.fn<(options: GraphOptions) => void>(),
  draw: vi.fn(async () => {}),
  states: vi.fn(async () => {}),
  destroy: vi.fn(),
}));

vi.mock('@antv/g6', () => ({
  Graph: class {
    constructor(options: GraphOptions) {
      graph.create(options);
    }
    on = vi.fn();
    render = graph.draw;
    setElementState = graph.states;
    destroy = graph.destroy;
  },
}));

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    measureText: (text: string) => ({ width: text.length * 7 }),
  } as CanvasRenderingContext2D);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

const nodes = [
  { id: 'a', courseCode: 'A', courseName: 'Học phần A', x: 100, y: 50 },
  { id: 'b', courseCode: 'B', courseName: 'Học phần B', x: 340, y: 50 },
];
const props = { nodes, width: 480, height: 100, onSelect: vi.fn() };
const link = (type: CanvasEdge['relationType']): CanvasEdge => ({
  id: type,
  source: 'a',
  target: 'b',
  relationType: type,
});

it('distinguishes the five catalog edge types and only gives equivalence two arrowheads', async () => {
  const types = [
    'PREREQUISITE',
    'PRIOR',
    'COREQUISITE',
    'REPLACEMENT',
    'EQUIVALENT',
  ] as const;
  render(
    <CourseGraphCanvas
      {...props}
      focus="a"
      edges={types.map(link)}
      ariaLabel="Quan hệ của A"
    />,
  );
  expect(screen.getByRole('img', { name: 'Quan hệ của A' })).toBeVisible();
  await waitFor(() => expect(graph.draw).toHaveBeenCalledOnce());
  const data = graph.create.mock.calls[0][0].data!;
  const styles = data.edges!.map((edge) => edge.style!);
  expect(styles.every((style) => style.endArrow)).toBe(true);
  expect(styles.map((style) => style.startArrow)).toEqual([
    false,
    false,
    false,
    false,
    true,
  ]);
  expect(new Set(styles.map((style) => style.stroke)).size).toBe(5);
  expect(styles[2].lineDash).toBeDefined();
  expect(styles[3].lineDash).not.toEqual(styles[2].lineDash);
  expect(data.nodes![0].style!.fill).not.toEqual(data.nodes![1].style!.fill);
  expect(graph.states).not.toHaveBeenCalled();
});

it('retains the semester graph corequisite and highlights the selected dependency chain', async () => {
  render(
    <CourseGraphCanvas
      {...props}
      selected="a"
      edges={[link('COREQUISITE')]}
      columns={[{ key: '1', label: 'Học kỳ 1', x: 0 }]}
      chain={{
        ancestors: new Set(),
        descendants: new Set(),
        corequisites: new Set(['b']),
      }}
    />,
  );
  expect(screen.getByText('Học kỳ 1')).toBeVisible();
  expect(graph.create.mock.calls[0][0].data!.edges![0].style!.endArrow).toBe(
    false,
  );
  await waitFor(() =>
    expect(graph.states).toHaveBeenCalledWith(
      {
        a: ['selected'],
        b: ['descendant'],
        COREQUISITE: ['activeCorequisite'],
      },
      false,
    ),
  );
});

it('signals a failed draw so the course can expose its accessible table', async () => {
  graph.draw.mockRejectedValueOnce(new Error('Canvas unavailable'));
  const onUnavailable = vi.fn();
  render(
    <CourseGraphCanvas
      {...props}
      edges={[link('PRIOR')]}
      focus="a"
      onUnavailable={onUnavailable}
    />,
  );
  await waitFor(() => expect(onUnavailable).toHaveBeenCalledOnce());
});

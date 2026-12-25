import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RelatedCourse } from '../api/courseRelations';
import { CourseRelationGraph } from './CourseRelationGraph';
import { MAX_INLINE_GRAPH_HEIGHT, toRelationRow } from './courseRelationLayout';

const canvasProps = vi.hoisted(() => ({
  latest: null as Record<string, unknown> | null,
}));

vi.mock('../../publication/components/CourseGraphCanvas', () => ({
  CourseGraphCanvas: (props: Record<string, unknown>) => {
    canvasProps.latest = props;
    return (
      <div
        data-testid="mock-graph-canvas"
        data-height={String(props.height)}
        data-fit={String(props.fitToView)}
        data-zoom={String(props.zoom)}
      />
    );
  },
}));

function makeCourse(id: string): RelatedCourse {
  return {
    id,
    courseCode: `HP${id}`,
    courseName: `Học phần ${id}`,
    status: 'ACTIVE',
    credits: '3',
  };
}

const focusCourse = { ...makeCourse('0'), equivalenceGroup: null };

const OriginalResizeObserver = window.ResizeObserver;

beforeEach(() => {
  canvasProps.latest = null;
  window.ResizeObserver = class {
    private callback: ResizeObserverCallback;
    constructor(callback: ResizeObserverCallback) {
      this.callback = callback;
    }
    observe() {
      this.callback(
        [
          {
            contentRect: { width: 960 } as DOMRectReadOnly,
          } as ResizeObserverEntry,
        ],
        this as unknown as ResizeObserver,
      );
    }
    disconnect() {}
    unobserve() {}
  };
});

afterEach(() => {
  window.ResizeObserver = OriginalResizeObserver;
});

describe('CourseRelationGraph viewport controls (P1-8)', () => {
  it('defaults to fit-to-view with capped viewportHeight for 40 relations and supports zoom/reset controls', async () => {
    const rows = Array.from({ length: 40 }, (_, i) => {
      const other = makeCourse(String(i + 1));
      return toRelationRow(
        {
          id: `rel-${i}`,
          relationType: 'PRIOR',
          sourceCourse: other,
          targetCourse: focusCourse,
          minScore: null,
          editPath: null,
        },
        focusCourse.id,
      );
    });

    render(
      <MemoryRouter>
        <CourseRelationGraph
          course={focusCourse}
          rows={rows}
          onUnavailable={vi.fn()}
        />
      </MemoryRouter>,
    );

    const canvas = await screen.findByTestId('mock-graph-canvas');
    expect(canvas).toHaveAttribute('data-height', String(MAX_INLINE_GRAPH_HEIGHT));
    expect(canvas).toHaveAttribute('data-fit', 'true');
    const fitBtn = screen.getByRole('button', { name: /Vừa khung nhìn/ });
    expect(fitBtn).toHaveAttribute('aria-pressed', 'true');

    // Zooming in exits fit-to-view into manual zoom mode.
    fireEvent.click(screen.getByRole('button', { name: 'Phóng to sơ đồ' }));
    await waitFor(() => expect(canvas).toHaveAttribute('data-fit', 'false'));
    expect(fitBtn).toHaveAttribute('aria-pressed', 'false');

    // Clicking fit-to-view re-enables fit mode.
    fireEvent.click(fitBtn);
    await waitFor(() => expect(canvas).toHaveAttribute('data-fit', 'true'));

    // Resetting restores default view (auto-fit for oversized graph).
    fireEvent.click(screen.getByRole('button', { name: 'Phóng to sơ đồ' }));
    fireEvent.click(screen.getByRole('button', { name: /Đặt lại góc nhìn/ }));
    await waitFor(() => expect(canvas).toHaveAttribute('data-fit', 'true'));
  });
});

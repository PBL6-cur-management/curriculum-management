import {
  Graph,
  type EdgeData,
  type IElementEvent,
  type NodeData,
} from '@antv/g6';
import { useEffect, useRef, useState } from 'react';
import { fontStack, palette } from '../../../shared/design-system/tokens';
import type { GraphEdge } from '../api/publication';
import { GRAPH_LINK_STYLES, type CanvasRelation } from './courseGraphStyles';
import { wrapCourseLabel } from '../graph/wrapCourseLabel';
import {
  COLUMN_WIDTH,
  HEADER_HEIGHT,
  NODE_HEIGHT,
  NODE_WIDTH,
  type GraphColumn,
  type PlacedNode,
} from '../graph/courseGraphLayout';

export interface CanvasNode extends Pick<
  PlacedNode,
  'id' | 'courseCode' | 'courseName' | 'x' | 'y'
> {
  external?: boolean;
  caption?: string;
  width?: number;
  height?: number;
  ports?: { key: string; placement: [number, number] }[];
}

export interface CanvasEdge extends Pick<
  GraphEdge,
  'id' | 'source' | 'target'
> {
  relationType: CanvasRelation;
  port?: string;
}

interface CourseGraphCanvasProps {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  columns?: GraphColumn[];
  width: number;
  height: number;
  selected?: string | null;
  highlighted?: string | null;
  chain?: {
    ancestors: Set<string>;
    descendants: Set<string>;
    corequisites: Set<string>;
  } | null;
  onSelect: (nodeId: string | null) => void;
  onHover?: (nodeId: string | null) => void;
  focus?: string;
  vertical?: boolean;
  interactive?: boolean;
  fitToView?: boolean;
  zoom?: number;
  resetToken?: number;
  ariaLabel?: string;
  onUnavailable?: () => void;
}

function nodeData(
  node: CanvasNode,
  measure: (text: string) => number,
  focus?: string,
): NodeData {
  const width = node.width ?? NODE_WIDTH;
  const current = node.id === focus;
  const name = wrapCourseLabel(node.courseName, width - 12, measure);
  return {
    id: node.id,
    data: { external: node.external },
    style: {
      x: node.x,
      y: node.y,
      size: [width, node.height ?? NODE_HEIGHT],
      ports: node.ports,
      radius: 8,
      fill: current
        ? palette.brandSoft
        : node.external
          ? palette.slate100
          : palette.white,
      stroke: current ? palette.brand : palette.slate300,
      lineWidth: current ? 2.5 : 1,
      opacity: 1,
      lineDash: node.external ? [4, 3] : undefined,
      labelText: [node.courseCode, name, node.caption]
        .filter(Boolean)
        .join('\n'),
      labelWordWrap: false,
      labelMaxWidth: width - 12,
      labelMaxLines: node.caption ? 4 : 3,
      labelPlacement: 'center',
      labelFill: current ? palette.brandStrong : palette.slate900,
      labelFontFamily: fontStack,
      labelFontWeight: current ? 600 : 400,
      labelFontSize: focus ? 14 : 13,
      labelLineHeight: focus ? 18 : 14,
      cursor: current ? 'default' : 'pointer',
    },
  };
}

function edgeData(edge: CanvasEdge, focused: boolean): EdgeData {
  const style = GRAPH_LINK_STYLES[edge.relationType];
  return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    data: { relationType: edge.relationType },
    style: {
      ...style,
      sourcePort: edge.port,
      targetPort: edge.port,
      opacity: focused ? 1 : edge.relationType === 'PREREQUISITE' ? 0.25 : 0.16,
      endArrow: focused || edge.relationType !== 'COREQUISITE',
      endArrowFill: style.stroke,
      startArrow: edge.relationType === 'EQUIVALENT',
      startArrowFill: style.stroke,
    },
  };
}

// Positions come from either the semester layout or the focused course's neighbours.
export function CourseGraphCanvas({
  nodes,
  edges,
  columns = [],
  width,
  height,
  selected,
  highlighted,
  chain,
  onSelect,
  onHover,
  focus,
  vertical = false,
  interactive = false,
  fitToView = false,
  zoom,
  resetToken = 0,
  ariaLabel = 'Cây chương trình đào tạo theo học kỳ. Danh sách phụ thuộc bên dưới có cùng nội dung.',
  onUnavailable,
}: CourseGraphCanvasProps) {
  const scrollBox = useRef<HTMLDivElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const graph = useRef<Graph | null>(null);
  const [drawn, setDrawn] = useState(0);
  const select = useRef(onSelect);
  useEffect(() => {
    select.current = onSelect;
  }, [onSelect]);
  const hover = useRef(onHover);
  useEffect(() => {
    hover.current = onHover;
  }, [onHover]);

  useEffect(() => {
    const host = container.current;
    if (!host) return;
    const context = document.createElement('canvas').getContext('2d');
    if (!context && onUnavailable) {
      onUnavailable();
      return;
    }
    if (context) context.font = `${focus ? 14 : 13}px ${fontStack}`;
    const measure = (text: string) =>
      context?.measureText(text).width ?? Array.from(text).length * 7;
    let instance: Graph;
    try {
      instance = new Graph({
        container: host,
        devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        width,
        height,
        animation: false,
        data: {
          nodes: nodes.map((node) => nodeData(node, measure, focus)),
          edges: edges.map((edge) => edgeData(edge, Boolean(focus))),
        },
        node: {
          type: 'rect',
          state: {
            // Every lit state names its opacity: G6 keeps a state-only attribute after the state is
            // cleared, so a node dimmed by one selection would stay faded when the next one lights it.
            selected: { stroke: palette.brand, lineWidth: 3, opacity: 1 },
            ancestor: { stroke: palette.pass, lineWidth: 2, opacity: 1 },
            descendant: { stroke: palette.warn, lineWidth: 2, opacity: 1 },
            dimmed: { opacity: 0.35 },
          },
        },
        edge: {
          type: vertical ? 'cubic-vertical' : 'cubic-horizontal',
          state: {
            activePrerequisite: {
              stroke: GRAPH_LINK_STYLES.PREREQUISITE.stroke,
              lineWidth: 3,
              opacity: 1,
            },
            activePrior: {
              stroke: GRAPH_LINK_STYLES.PRIOR.stroke,
              lineWidth: 2.5,
              opacity: 1,
            },
            activeCorequisite: {
              stroke: GRAPH_LINK_STYLES.COREQUISITE.stroke,
              lineWidth: 2.5,
              opacity: 1,
            },
            dimmed: { opacity: 0.08 },
          },
        },
        // Fixed scale for semester columns; interactive focus graphs support panning and zoom controls.
        behaviors: interactive ? ['drag-canvas'] : [],
        ...(interactive && { zoomRange: [0.1, 2.5] }),
      });
    } catch (error) {
      if (!onUnavailable) throw error;
      onUnavailable();
      return;
    }
    instance.on('node:pointerenter', (event: IElementEvent) => {
      const node = nodes.find((item) => item.id === event.target.id);
      if (node) host.title = `${node.courseCode} — ${node.courseName}`;
      hover.current?.(event.target.id);
    });
    instance.on('node:pointerleave', () => {
      host.removeAttribute('title');
      hover.current?.(null);
    });
    instance.on('node:click', (event: IElementEvent) =>
      select.current(event.target.id),
    );
    instance.on('canvas:click', () => select.current(null));
    // G6 renders asynchronously: hand the instance out only once drawn, and never destroy it mid-render
    // (StrictMode mounts twice in development).
    let alive = true;
    const rendered = instance
      .render()
      .then(() => {
        if (!alive) return;
        graph.current = instance;
        setDrawn((count) => count + 1);
      })
      .catch(() => {
        if (alive) onUnavailable?.();
      });
    return () => {
      alive = false;
      host.removeAttribute('title');
      graph.current = null;
      void rendered.finally(() => instance.destroy());
    };
  }, [nodes, edges, width, height, focus, vertical, interactive, onUnavailable]);

  useEffect(() => {
    const instance = graph.current;
    if (!instance || !interactive) return;
    if (fitToView && typeof instance.fitView === 'function') {
      void instance.fitView({ when: 'always' }).catch(() => undefined);
      return;
    }
    if (typeof zoom === 'number' && typeof instance.zoomTo === 'function') {
      void instance
        .zoomTo(zoom)
        .then(() =>
          typeof instance.fitCenter === 'function'
            ? instance.fitCenter()
            : undefined,
        )
        .catch(() => undefined);
    }
  }, [drawn, interactive, fitToView, zoom, resetToken]);

  const activeNode = highlighted ?? selected ?? null;

  useEffect(() => {
    const instance = graph.current;
    if (!instance || focus) return;
    const states: Record<string, string[]> = {};
    for (const node of nodes) {
      if (!activeNode || !chain) states[node.id] = [];
      else if (node.id === activeNode) states[node.id] = ['selected'];
      else if (chain.ancestors.has(node.id)) states[node.id] = ['ancestor'];
      else if (
        chain.descendants.has(node.id) ||
        chain.corequisites.has(node.id)
      )
        states[node.id] = ['descendant'];
      else states[node.id] = ['dimmed'];
    }
    const lit =
      activeNode && chain
        ? new Set([
            activeNode,
            ...chain.ancestors,
            ...chain.descendants,
            ...chain.corequisites,
          ])
        : null;
    for (const edge of edges)
      states[edge.id] = !lit
        ? []
        : lit.has(edge.source) && lit.has(edge.target)
          ? [
              edge.relationType === 'PREREQUISITE'
                ? 'activePrerequisite'
                : edge.relationType === 'COREQUISITE'
                  ? 'activeCorequisite'
                  : 'activePrior',
            ]
          : ['dimmed'];
    void instance.setElementState(states, false).catch(() => undefined);
  }, [activeNode, chain, nodes, edges, drawn, focus]);

  useEffect(() => {
    if (!selected) return;
    const box = scrollBox.current;
    if (!box) return;
    const target = nodes.find((node) => node.id === selected);
    if (!target) return;
    const left = Math.max(0, target.x - box.clientWidth / 2);
    if (typeof box.scrollTo === 'function') {
      box.scrollTo({
        left,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'auto'
          : 'smooth',
      });
    } else {
      box.scrollLeft = left;
    }
  }, [selected, nodes]);

  return (
    <div ref={scrollBox} style={{ overflowX: 'auto', paddingBottom: 8 }}>
      <div
        style={{
          position: 'relative',
          width,
          marginInline: focus ? 'auto' : undefined,
        }}
      >
        {columns.map((column) => (
          <div
            key={column.key}
            aria-hidden
            style={{
              position: 'absolute',
              left: column.x,
              top: 0,
              width: COLUMN_WIDTH - 56,
              height: HEADER_HEIGHT - 8,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 8,
              background: 'var(--ctdt-color-fill-quaternary)',
              fontSize: 13,
              fontWeight: 600,
              color: 'var(--ctdt-color-text-secondary)',
              zIndex: 1,
            }}
          >
            {column.label}
          </div>
        ))}
        <div
          ref={container}
          role="img"
          aria-label={ariaLabel}
          style={{ width, height }}
        />
      </div>
    </div>
  );
}

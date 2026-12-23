import { palette } from '../../../shared/design-system/tokens';
import type { GraphEdge } from '../api/publication';

// The catalog also links discontinued courses and members of an equivalence group.
// These two links are never ordering constraints in a program version.
export type CanvasRelation =
  GraphEdge['relationType'] | 'REPLACEMENT' | 'EQUIVALENT';

interface LinkStyle {
  stroke: string;
  lineWidth: number;
  lineDash?: number[];
}

export const GRAPH_LINK_STYLES: Record<CanvasRelation, LinkStyle> = {
  PREREQUISITE: { stroke: palette.failStrong, lineWidth: 2.5 },
  PRIOR: { stroke: palette.brand, lineWidth: 1.5 },
  COREQUISITE: { stroke: palette.warn, lineWidth: 2, lineDash: [6, 4] },
  REPLACEMENT: {
    stroke: palette.slate600,
    lineWidth: 2,
    lineDash: [8, 3, 2, 3],
  },
  EQUIVALENT: { stroke: palette.passStrong, lineWidth: 2, lineDash: [3, 3] },
};

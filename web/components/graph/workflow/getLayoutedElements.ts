/**
 * Dagre layout helper. Ported from CodeWords'
 * `features/chat/components/graph/lib/getLayoutedElements.ts`.
 *
 * Pure function: given reactflow Nodes + Edges, returns positioned
 * copies. No side effects, deterministic.
 */

import { Position, type Edge, type Node } from "reactflow";
import dagre from "dagre";

export type LayoutDirection = "TB" | "LR";

const DEFAULT_NODE_WIDTH = 220;
const DEFAULT_NODE_HEIGHT = 72;

export function getLayoutedElements(
  nodes: Node[],
  edges: Edge[],
  direction: LayoutDirection = "TB",
): { nodes: Node[]; edges: Edge[] } {
  if (nodes.length === 0) return { nodes: [], edges };

  const isHorizontal = direction === "LR";
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: direction, ranksep: 56, nodesep: 48, edgesep: 10 });

  for (const node of nodes) {
    g.setNode(node.id, {
      width: node.width ?? DEFAULT_NODE_WIDTH,
      height: node.height ?? DEFAULT_NODE_HEIGHT,
    });
  }
  for (const edge of edges) {
    g.setEdge(edge.source, edge.target);
  }

  dagre.layout(g);

  const positioned: Node[] = nodes.map((node) => {
    const n = g.node(node.id);
    const w = node.width ?? DEFAULT_NODE_WIDTH;
    const h = node.height ?? DEFAULT_NODE_HEIGHT;
    return {
      ...node,
      targetPosition: isHorizontal ? Position.Left : Position.Top,
      sourcePosition: isHorizontal ? Position.Right : Position.Bottom,
      position: {
        x: n.x - w / 2,
        y: n.y - h / 2,
      },
    };
  });

  return { nodes: positioned, edges };
}

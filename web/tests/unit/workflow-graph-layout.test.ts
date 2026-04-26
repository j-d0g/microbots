/**
 * Layout helper anchor — feed a known graph into getLayoutedElements
 * and assert the dagre output is deterministic and well-shaped.
 */
import { describe, it, expect } from "vitest";
import { Position, type Edge, type Node } from "reactflow";
import { getLayoutedElements } from "../../components/graph/workflow/getLayoutedElements";

function makeLinearGraph(n: number): { nodes: Node[]; edges: Edge[] } {
  const nodes: Node[] = Array.from({ length: n }, (_, i) => ({
    id: `n${i}`,
    data: { label: `node ${i}` },
    position: { x: 0, y: 0 },
  }));
  const edges: Edge[] = [];
  for (let i = 1; i < n; i++) {
    edges.push({ id: `e${i}`, source: `n${i - 1}`, target: `n${i}` });
  }
  return { nodes, edges };
}

describe("getLayoutedElements", () => {
  it("returns empty for empty input", () => {
    const out = getLayoutedElements([], []);
    expect(out.nodes).toEqual([]);
    expect(out.edges).toEqual([]);
  });

  it("positions a 3-node linear graph deterministically (TB)", () => {
    const { nodes, edges } = makeLinearGraph(3);
    const a = getLayoutedElements(nodes, edges, "TB");
    const b = getLayoutedElements(nodes, edges, "TB");
    expect(a.nodes.map((n) => n.position)).toEqual(
      b.nodes.map((n) => n.position),
    );
    // top→bottom layout means y strictly increases along the chain.
    expect(a.nodes[0].position.y).toBeLessThan(a.nodes[1].position.y);
    expect(a.nodes[1].position.y).toBeLessThan(a.nodes[2].position.y);
    // Source/target positions wired for vertical flow.
    expect(a.nodes[0].sourcePosition).toBe(Position.Bottom);
    expect(a.nodes[0].targetPosition).toBe(Position.Top);
  });

  it("LR direction puts nodes on a horizontal axis", () => {
    const { nodes, edges } = makeLinearGraph(3);
    const out = getLayoutedElements(nodes, edges, "LR");
    expect(out.nodes[0].position.x).toBeLessThan(out.nodes[1].position.x);
    expect(out.nodes[0].sourcePosition).toBe(Position.Right);
    expect(out.nodes[0].targetPosition).toBe(Position.Left);
  });

  it("preserves edges unchanged", () => {
    const { nodes, edges } = makeLinearGraph(4);
    const out = getLayoutedElements(nodes, edges);
    expect(out.edges).toEqual(edges);
  });
});

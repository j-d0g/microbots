"use client";

/**
 * WorkflowGraphView — n8n-style structured DAG for the workflows window.
 *
 * Reactflow + dagre. Bezier edges (default). One custom node component
 * (`WorkflowNode`). Renders the in-memory `WorkflowStepGraph` driven by
 * agent tool calls; falls back to a default linear graph derived from
 * the workflow's `skill_chain` when no rich graph has been emitted.
 */

import { useMemo } from "react";
import ReactFlow, {
  Background,
  Controls,
  ConnectionLineType,
  type Edge,
  type Node,
} from "reactflow";
import "reactflow/dist/style.css";

import { WorkflowNode } from "./WorkflowNode";
import { getLayoutedElements } from "./getLayoutedElements";
import type { WorkflowStepGraph, WorkflowStepNode } from "./types";

const NODE_TYPES = { workflowStep: WorkflowNode };

export function WorkflowGraphView({
  graph,
}: {
  graph: WorkflowStepGraph | null;
}) {
  const { nodes, edges } = useMemo(() => {
    if (!graph || graph.steps.length === 0) {
      return { nodes: [] as Node[], edges: [] as Edge[] };
    }
    const rfNodes: Node[] = graph.steps.map((s: WorkflowStepNode) => ({
      id: s.id,
      type: "workflowStep",
      data: s,
      position: { x: 0, y: 0 },
    }));
    const rfEdges: Edge[] = graph.edges.map((e, i) => ({
      id: `e-${e.source}-${e.target}-${i}`,
      source: e.source,
      target: e.target,
      label: e.label,
      type: "default",
    }));
    return getLayoutedElements(rfNodes, rfEdges, "TB");
  }, [graph]);

  if (!graph || graph.steps.length === 0) {
    return (
      <div
        data-testid="wf-graph-empty"
        className="flex h-full items-center justify-center font-mono text-[11px] text-ink-35"
      >
        no graph yet — agent emits steps via workflows_update_step_graph.
      </div>
    );
  }

  return (
    <div
      data-testid="wf-graph-canvas"
      className="h-full w-full"
      style={{ minHeight: 240 }}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        connectionLineType={ConnectionLineType.Bezier}
        fitView
        fitViewOptions={{ padding: 0.18, maxZoom: 1.1 }}
        proOptions={{ hideAttribution: true }}
        nodesDraggable
        nodesConnectable={false}
        elementsSelectable
      >
        <Background gap={16} size={1} />
        <Controls
          showInteractive={false}
          className="!rounded !border !border-rule/40 !bg-paper-2/80"
        />
      </ReactFlow>
    </div>
  );
}

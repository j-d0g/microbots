/**
 * Workflow step graph types — n8n-style structured DAG, mirrors
 * CodeWords' WorkflowStepGraphSchema. Lives independently of the
 * KG `Workflow.skill_chain` (which is a flat ordered list); the
 * graph is an in-memory enrichment driven by agent tool calls.
 */

export type NodeStatus = "idle" | "active" | "success" | "error";

export type NodeCategory =
  | "processing"
  | "pipedream"
  | "composio"
  | "native"
  | "api"
  | "others";

export type NodeType =
  | "run-manually"
  | "run-on-trigger"
  | "run-on-schedule"
  | "standard";

export interface WorkflowStepNode {
  id: string;
  label: string;
  description?: string;
  integration?: string;
  category: NodeCategory;
  type: NodeType;
  status: NodeStatus;
  icon?: string;
}

export interface WorkflowStepEdge {
  source: string;
  target: string;
  label?: string;
}

export interface WorkflowStepGraph {
  steps: WorkflowStepNode[];
  edges: WorkflowStepEdge[];
}

/** Build a default linear graph from a Workflow's `skill_chain`.
 *  Used when the agent hasn't supplied a richer graph yet. */
export function skillChainToGraph(
  skillChain: { skill_slug: string; step_order: number }[] | undefined,
): WorkflowStepGraph {
  const ordered = [...(skillChain ?? [])].sort(
    (a, b) => a.step_order - b.step_order,
  );
  const steps: WorkflowStepNode[] = ordered.map((s) => ({
    id: `step-${s.step_order}`,
    label: s.skill_slug,
    category: "processing",
    type: "standard",
    status: "idle",
  }));
  const edges: WorkflowStepEdge[] = [];
  for (let i = 1; i < steps.length; i++) {
    edges.push({ source: steps[i - 1].id, target: steps[i].id });
  }
  return { steps, edges };
}

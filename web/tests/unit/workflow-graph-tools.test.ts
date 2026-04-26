/**
 * Workflow graph agent-tool anchors.
 *
 * Asserts the new workflow window-tools (update_step_graph,
 * view_step_graph, set_node_status) emit the right ui.tool events
 * and that applyToolToSnapshot recognises them (so the recentActions
 * ring records them as ok=true rather than "Unknown tool").
 */
import { describe, it, expect } from "vitest";
import { workflowsWindowTools } from "../../lib/agent/window-tools/workflows";
import { applyToolToSnapshot } from "../../lib/agent/server-snapshot";
import type { AgentToolCtx } from "../../lib/agent/tools";
import type { AgentEvent } from "../../lib/agent-client";
import type { CanvasSnapshot } from "../../lib/agent/types";

function makeCtx(): AgentToolCtx & { events: AgentEvent[] } {
  const events: AgentEvent[] = [];
  const snap: CanvasSnapshot = {
    viewport: { w: 1920, h: 1080 },
    grid: "",
    focusedId: null,
    windows: [],
    recentActions: [],
    user: { query: "test", userId: null },
    ui: { mode: "chat" },
    integrations: [],
    backend: { surrealOk: true, composioOk: true },
  };
  return {
    snapshot: snap,
    emit: (e) => events.push(e),
    events,
  };
}

const SAMPLE_STEPS = [
  {
    id: "fetch",
    label: "Fetch issues",
    category: "api" as const,
    type: "standard" as const,
    status: "idle" as const,
  },
  {
    id: "summarize",
    label: "Summarize",
    category: "processing" as const,
    type: "standard" as const,
    status: "idle" as const,
  },
];
const SAMPLE_EDGES = [{ source: "fetch", target: "summarize" }];

describe("workflows_update_step_graph", () => {
  it("emits ui.tool with steps + edges and returns a message", async () => {
    const ctx = makeCtx();
    const tools = workflowsWindowTools(ctx);
    const tool = tools.workflows_update_step_graph;
    const result = await tool.execute(
      { steps: SAMPLE_STEPS, edges: SAMPLE_EDGES, slug: "demo" },
      { toolCallId: "t1", messages: [] },
    );
    expect(typeof result).toBe("string");
    const uiTool = ctx.events.find(
      (e) => e.type === "ui.tool" && (e as { tool?: string }).tool === "update_step_graph",
    ) as { args?: Record<string, unknown> } | undefined;
    expect(uiTool).toBeDefined();
    expect(uiTool!.args).toMatchObject({
      steps: SAMPLE_STEPS,
      edges: SAMPLE_EDGES,
      slug: "demo",
    });
  });
});

describe("workflows_set_node_status", () => {
  it("emits ui.tool with node_id + status", async () => {
    const ctx = makeCtx();
    const tools = workflowsWindowTools(ctx);
    const tool = tools.workflows_set_node_status;
    await tool.execute(
      { node_id: "fetch", status: "active" },
      { toolCallId: "t2", messages: [] },
    );
    const uiTool = ctx.events.find(
      (e) => e.type === "ui.tool" && (e as { tool?: string }).tool === "set_node_status",
    ) as { args?: Record<string, unknown> } | undefined;
    expect(uiTool).toBeDefined();
    expect(uiTool!.args).toMatchObject({ node_id: "fetch", status: "active" });
  });
});

describe("applyToolToSnapshot — workflow graph tools", () => {
  it("records update_step_graph / view_step_graph / set_node_status as ok", () => {
    const ctx = makeCtx();
    const start = ctx.snapshot;
    const a = applyToolToSnapshot(start, "workflows_update_step_graph", {
      steps: SAMPLE_STEPS,
      edges: SAMPLE_EDGES,
    });
    const b = applyToolToSnapshot(a.snapshot, "workflows_view_step_graph", {});
    const c = applyToolToSnapshot(b.snapshot, "workflows_set_node_status", {
      node_id: "fetch",
      status: "success",
    });
    const last3 = c.snapshot.recentActions.slice(-3);
    expect(last3.every((r) => r.ok === true)).toBe(true);
    expect(last3.map((r) => r.tool)).toEqual([
      "workflows_update_step_graph",
      "workflows_view_step_graph",
      "workflows_set_node_status",
    ]);
  });
});

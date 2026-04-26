# p5 — Reference snippets (verbatim from CodeWords + microbots)

All snippets are quoted from the indicated source so the build agent can mirror exactly. **Do not import from these CodeWords paths at runtime** — they're a different repo. Re-implement in microbots.

---

## 1. CodeWords graph-node component (verbatim)

**Source:** `/Users/jordantran/Agemo/agemo/sites/apps/codewords-ui/src/features/chat/components/graph/Nodes.tsx:1-67`

```tsx
import { getThemeVariable } from "@workspace/ui/lib/theme-variables";
import { GraphNode } from "@workspace/ui/system/organism/Graph/GraphNode";
import React, { type SVGProps } from "react";
import { Handle, Position, type NodeProps } from "reactflow";
import { toLookupIntegrationId } from "~/features/integrations/utils/providerIdentity";
import { useIntegrationMetadata } from "./hooks/useIntegrationMetadata";

export type NodeStatus = "active" | "success" | "error" | "idle";

export interface CustomNodeData {
  id: string;
  label: string;
  description?: string;
  integration?: string | null;
  problem?: string | null;
  icon?: React.ComponentType<SVGProps<SVGSVGElement>> | string;
  status?: NodeStatus;
  type: "run-manually" | "run-on-trigger" | "run-on-schedule" | "standard";
  iconName?: string;
  category?:
    | "processing" | "pipedream" | "composio" | "native" | "api" | "others";
}

const BLACK_40 = getThemeVariable("--color-ds-black-40");
const BLACK_100 = getThemeVariable("--color-ds-black-100");

const BaseCustomNode: React.FC<NodeProps<CustomNodeData>> = ({ data }) => {
  const status = data.status || "idle";

  return (
    <>
      <Handle
        type="target"
        position={Position.Top}
        style={{
          background: BLACK_40,
          width: 12,
          height: 12,
          border: "2px solid " + BLACK_100,
        }}
      />
      <GraphNode
        type={data.type}
        title={data.label}
        description={data.description || ""}
        icon={data.icon}
        status={status}
        problem={data.problem}
        integrationName={data.integration || undefined}
        category={data.category === "composio" ? "pipedream" : data.category}
      />
      <Handle
        type="source"
        position={Position.Bottom}
        style={{
          background: BLACK_40,
          width: 12,
          height: 12,
          border: "2px solid " + BLACK_100,
        }}
      />
    </>
  );
};
```

**Microbots adaptation note:** there's no `@workspace/ui` package in microbots. Replace `<GraphNode .../>` with a Tailwind 4 styled card that matches microbots' design tokens (`text-ink-90`, `border-rule`, `bg-paper-2`, `font-mono`). Mirror `WorkflowsWindow.tsx` styling (lines 198-208 show the existing skill-chain card style).

---

## 2. Step-graph schema (verbatim, TypeScript)

**Source:** `/Users/jordantran/Agemo/agemo/sites/apps/codewords-ui/src/features/chat/utils/tools.ts:498-619`

```ts
const WorkflowStepGraphStepSchema = z.object({
  id: z.string(),
  label: z.string()
    .describe("The name of the node, keep it short, dont include integration names here"),
  description: z.string()
    .describe("The description of the nodes functionality, maximum 10 words")
    .optional(),
  integration: z.string()
    .describe(/* slug per category */)
    .optional(),
  category: z.enum(["processing", "pipedream", "composio", "native", "api", "others"]),
  type: z.enum(["run-manually", "run-on-trigger", "run-on-schedule", "standard"]),
  icon: z.string().optional(),  // standard nodes only
});

const WorkflowStepGraphEdgeSchema = z.object({
  source: z.string(),
  target: z.string(),
  label: z.string().optional(),
});

const WorkflowStepGraphSchema = z.object({
  steps: z.array(WorkflowStepGraphStepSchema),
  edges: z.array(WorkflowStepGraphEdgeSchema),
});
```

**Microbots adaptation:** Add a `status` field on the step (CodeWords keeps it on `CustomNodeData`, not the schema — they flip status via the live-run hook). For us, persisting status in the schema is simpler since we only have one run-state stream.

---

## 3. Library + layout (verbatim)

**Source:** `/Users/jordantran/Agemo/agemo/sites/apps/codewords-ui/src/features/chat/components/graph/lib/getLayoutedElements.ts:1-46`

```ts
import { type Edge, type Node, Position } from "reactflow";
import dagre from "dagre";

export const getLayoutedElements = (
  nodes: Node[],
  edges: Edge[],
  direction = "TB",
): { nodes: Node[]; edges: Edge[] } => {
  if (nodes.length === 0) return { nodes: [], edges };

  const nodesLookup = new Map<string, Node>(nodes.map((n) => [n.id, n]));
  const isHorizontal = direction === "LR";
  const defaultNodeWidth = 220;
  const defaultNodeHeight = 65;

  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: direction, ranksep: 48, nodesep: 48, edgesep: 10 });

  nodes.forEach((node) => {
    g.setNode(node.id, {
      width: node.width ?? defaultNodeWidth,
      height: node.height ?? defaultNodeHeight,
    });
  });
  edges.forEach((edge) => g.setEdge(edge.source, edge.target));

  dagre.layout(g);
  // ... post-processing centers nodes within their rank
};
```

**Required deps:** `reactflow ^11`, `dagre ^0.8`, `@types/dagre`. (Bundle ~80 kB gzipped; acceptable.)

---

## 4. Microbots store + window patterns to mirror

### 4.1 Window registry pattern

**Source:** `web/components/stage/window-registry.ts:35-60` (existing entry for `chat`)

```ts
chat: {
  title: "chat",
  windowType: "context",
  pinnable: true,
  defaultMount: "right-half",
  summary: (state) => {
    const n = state.chatMessages.length;
    if (n === 0) return truncate(`chat · no history yet`);
    const last = state.chatMessages[n - 1];
    const role = last.role === "user" ? "you" : "agent";
    return truncate(`chat · ${n} msgs · last: ${role} · ${last.text.slice(0, 40)}`);
  },
},
```

**Action for builder:** the `workflows` entry already exists; just confirm `summary()` reflects whether a graph is loaded (e.g. `"workflows · graph: 5 steps · running"`).

### 4.2 Window-tool pattern

**Source:** `web/lib/agent/window-tools/workflows.ts:25-46` (existing pattern)

```ts
export function workflowsWindowTools(ctx: AgentToolCtx) {
  const ensureWorkflowsWindow = (): AgentEvent[] =>
    ctx.snapshot.windows.some((w) => w.kind === "workflows")
      ? []
      : [{ type: "ui.room", room: "workflows" as WindowKind }];

  const dispatch = (toolName: string, args: Record<string, unknown>): string => {
    const events: AgentEvent[] = [
      ...ensureWorkflowsWindow(),
      { type: "ui.tool", room: "workflows" as WindowKind, tool: toolName, args },
    ];
    ctx.emit({ type: "agent.tool.start", name: `workflows_${toolName}`, args });
    for (const e of events) ctx.emit(e);
    const result = applyToolToSnapshot(ctx.snapshot, `workflows_${toolName}`, args);
    ctx.snapshot = result.snapshot;
    ctx.emit({ type: "agent.tool.done", name: `workflows_${toolName}`, ok: result.ok ?? true });
    return result.message;
  };
  // ... new tools call dispatch("update_step_graph", { steps, edges })
}
```

### 4.3 Chat-mode invariant

**Source:** `web/lib/store.ts:625-643`

```ts
if (s.uiMode === "chat") {
  const stale = s.windows.filter((w) => w.kind !== kind);
  if (stale.length > 0) {
    // close all windows that are not the requested kind
    set({ windows: s.windows.filter((w) => w.kind === kind), ... });
  }
}
```

**Take-away:** in chat mode, opening a workflow window automatically closes any other window. Builder doesn't need to do anything special.

### 4.4 Embedded room renderer

**Source:** `web/components/chat/EmbeddedRoom.tsx` (177 lines) — renders the focused `chatRoom` kind on the right pane using the same window component used in Stage Manager. **Do not duplicate;** the existing `WorkflowsWindow` will be rendered there once it has the graph tab.

---

## 5. Mocking patterns for tests

### 5.1 Playwright route.fulfill (from p4)

CodeWords-style mocking lives in p4: `web/tests/e2e/composio.spec.ts`. Pattern:
```ts
await page.route('**/api/kg/workflows', (route) => {
  route.fulfill({ status: 200, body: JSON.stringify([
    { slug: 'demo', name: 'Demo', description: '...', tags: [], skill_chain: [...] }
  ])});
});
```

### 5.2 Mocking the harness MCP

Harness goes through `web/lib/agent/harness-mcp.ts` (server-side SSE client). For e2e, mock at the agent-route layer (`/api/chat` / `/api/agent`) instead of trying to mock SSE. Inject the desired tool-call sequence into the streamed response.

### 5.3 Vitest harness for window tools

Existing precedent: `web/lib/agent/__tests__/`. Look there for the pattern of constructing a fake `AgentToolCtx` (snapshot + emit recorder) and asserting on emitted events.

---

## 6. Quick microbots vs CodeWords mapping

| CodeWords concept | Microbots equivalent |
|---|---|
| `ChatStore.getChatThread()` | `useAgentStore` (Zustand) |
| `getLatestGraphFromThread(messages)` | New `workflowGraph` slice in store |
| `Update_Workflow_Step_Graph` tool | `workflows_update_step_graph` (new) |
| `View_Workflow_Step_Graph` tool | `workflows_view_step_graph` (new) |
| `useGraphBasedLiveWorkflowRun` hook | Phase 4: stub or stdout-sentinel parser |
| `nodeTypes` registry (4 types) | One node component, switches on `data.type` |
| `Edge.tsx` (zigzag) | Plain `BezierEdge` from reactflow defaults |
| `@workspace/ui` design system | Tailwind 4 + microbots tokens (`text-ink-*`, `border-rule`, `bg-paper-*`) |

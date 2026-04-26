# p5 — Workflow Graph Builder + Chat-Central UI: SPEC

**Branch:** `feat/workflow-graph-builder`
**Worktree:** `/Users/jordantran/Agemo/microbots/.worktrees/workflow-graph-builder`
**Architect run:** Phase 0 — discovery + spec only. No code edits.

---

## 1. Executive summary

Microbots already has the 70% scaffolding for this work: a `workflows` `WindowKind` with a list/editor (`WorkflowsWindow.tsx`), 12 agent window-tools wired to `/api/kg/workflows`, a chat-central layout (`ChatLayout.tsx`, `EmbeddedRoom.tsx`) with a 35vw chat / flex right pane, and a harness MCP (`agent/harness/mcp/server.py`) that exposes `run_code`, `save_workflow`, `run_workflow`, `list_workflows` against Render Workflows — already plumbed into the chat agent via `web/lib/agent/tools.ts:234`. **What's missing is the n8n-style visual layer** (boxes-and-edges with status). CodeWords' canvas uses `reactflow` + `dagre` with a `{steps[], edges[]}` schema and a separate live-run hook driving `NodeStatus` per node. We can mirror that: introduce `reactflow` + `dagre` deps, a new `WorkflowGraphView` component that renders inside the existing `WorkflowsWindow` (toggle list ↔ graph), and a `workflows_update_step_graph` agent tool. Chat-central is a no-op UX shift — it already exists; we just default to it. **End-to-end deploy is feasible** because `run_code`/`save_workflow` already hit Render Workflows; "deploy" in this scope = save + run, not a separate Render service. Real Render Web Service deployment is a stretch goal.

---

## 2. Verified facts about microbots today

### Workflows surface
- **Window kind exists:** `web/lib/store.ts:32` declares `"workflows"`; `MIN_SIZES.workflows = { w: 560, h: 460 }` (line 114).
- **Component exists:** `web/components/windows/WorkflowsWindow.tsx` (382 lines) — two-pane list+editor backed by `getWorkflows`/`upsertWorkflow` from `web/lib/kg-client.ts`. **No graph visualization today.** The skill chain renders as a numbered `<ol>` (`WorkflowsWindow.tsx:194-211`).
- **Agent tools exist:** `web/lib/agent/window-tools/workflows.ts` (556 lines) — 12 tools: `list_all`, `select`, `new`, `edit`, `save`, `cancel_edit`, `search`, `filter_by_tag`, `sort_alphabetically`, `read_skill_chain`, `run`, `delete`, `duplicate`. All emit `ui.tool` events with `room: "workflows"`.
- **Backend contract:** `app/routes/api_kg.py:77` `GET /kg/workflows`, `app/routes/api_kg.py:195` `POST /kg/workflows`. Schema: `Workflow = { slug, name, description, trigger?, outcome?, frequency?, tags[], skill_chain: [{skill_slug, step_order}] }` (`web/lib/kg-client.ts:120-130`). **No node positions, no edges** — just an ordered linear chain. The graph contract has to come from somewhere else (agent-emitted, see §4).

### Graph primitives
- **Existing graph component is the KG, not workflows:** `web/components/graph/GraphCanvas.tsx` (375 lines) uses `react-force-graph-2d` for force-directed nodes (`web/package.json` line: `"react-force-graph-2d": "^1.27.0"`). **This is force-layout, not a structured DAG.** It's the wrong primitive for n8n-style step graphs. Reusing it would force us to fight d3 for fixed positions; cheaper to add `reactflow`.
- **Types:** `web/components/graph/types.ts:3-14` — `GraphNode { id, label, layer, integration?, confidence?, x?, y?, vx?, vy? }`. Layer-coloured force graph; not extensible to status badges + ports.

### Chat-central
- **`UiMode = "windowed" | "chat"`** (`web/lib/store.ts:227`). Toggle: `toggleUiMode` (line 429). Chat mode collapses to single window of `chatRoom` kind.
- **`ChatLayout.tsx` already implements split view:** left chat panel `~35vw md:w-[max(360px,35vw)]`; right `<EmbeddedRoom />` flex (`web/components/chat/ChatLayout.tsx:48-58`).
- **`EmbeddedRoom`** renders the focused `chatRoom` kind using the same window component as Stage Manager. Mounts a window of that kind at frame 0 if missing (`ChatLayout.tsx:30-44`).
- **Chat-mode invariant:** exactly one window exists at a time (`web/lib/store.ts:625-643`); duplicates of other kinds get auto-closed. **This is exactly the constraint we want for the workflow graph view.**
- **`uiMode: "windowed"` is the default** (`web/lib/store.ts:427`) — flipping the default to `"chat"` is one line.

### Harness / deploy
- **Harness MCP server has 11 tools** (`agent/harness/mcp/server.py` docstring + `@mcp.tool()` decorators on lines 105, 162, 235, 280, 317, 355, 381, 462, 524, 556, 594):
  1. `run_code` — Python on Render Workflows (`WORKFLOWS_TASK = microbots/run_user_code`, line 66)
  2. `find_examples` — template substring search
  3. `save_workflow` — writes `agent/harness/mcp/saved/<slug>.py`, returns `https://example.com/workflows/<slug>` (mock URL; the real "deployment" is Render Workflows execution)
  4. `view_workflow` — read back saved source
  5. `run_workflow` — load saved + execute via `run_code`
  6. `list_workflows` — list saved with summaries
  7. `search_memory` — KG memory probe
  8. `inspect_traces` — Logfire SQL
  9. `find_recent_failures` — canned aggregation
  10. `find_doc_failure_attribution` — canned join
  11. `ask_user` — client-resolved
- **Frontend wiring:** `web/lib/agent/tools.ts:234` (`run_code`), `:274` (`save_workflow`), `:342` (`run_workflow`), `:373` (`list_workflows`) — already invoke `callHarnessTool(...)` via `web/lib/agent/harness-mcp.ts` (SSE client to `HARNESS_MCP_URL`). **End-to-end works today** when the env vars are set.
- **Bug found, do not fix in p5:** `web/lib/agent/tools.ts:223-228` emits `{ type: "ui.tool.open", kind: "save_workflow" as WindowKind }` but `"save_workflow"` is **not** a member of `WindowKind` (removed in v2 of the schema, see comment at `web/lib/store.ts:14-16`). The cast silences TS but the event is dead — no window mounts. This is pre-existing; flag as out-of-scope or fix as part of phase 3.

---

## 3. Verified facts about CodeWords' graph viz (reference)

Path in CodeWords: `agemo/sites/apps/codewords-ui/src/features/chat/components/graph/`.

### Library: `reactflow` + `dagre`
- `Graph.tsx:5-15` imports `ReactFlow, Background, ConnectionLineType, ReactFlowProvider, useEdgesState, useNodesState, useReactFlow, type Edge, type Node`.
- `lib/getLayoutedElements.ts:1-2` imports `dagre`. Default node size `220 × 65`, `ranksep: 48, nodesep: 48, edgesep: 10`. Direction `TB` (top-bottom) by default.
- Custom edge: `Edge.tsx` — wiggly bezier (`ZigzagWigglyEdge`, lines 5-50). Decorative, not load-bearing.

### Node component: `Nodes.tsx`
- Each node is a `<Handle type="target" position={Position.Top} />` + `<GraphNode .../>` body + `<Handle type="source" position={Position.Bottom} />` (lines 36-67).
- `CustomNodeData` (lines 12-29):
  ```ts
  interface CustomNodeData {
    id: string; label: string; description?: string;
    integration?: string | null; problem?: string | null;
    icon?: ComponentType<SVGProps<SVGSVGElement>> | string;
    status?: "active" | "success" | "error" | "idle";
    type: "run-manually" | "run-on-trigger" | "run-on-schedule" | "standard";
    iconName?: string;
    category?: "processing" | "pipedream" | "composio" | "native" | "api" | "others";
  }
  ```
- Node-type registry (`Nodes.tsx`): four node-type components map to `nodeTypes` for ReactFlow.

### Schema: `tools.ts:541-619` (`utils/tools.ts`)
```ts
WorkflowStepGraphStepSchema = z.object({
  id: z.string(),  // unique node id
  label: z.string(),  // short
  description: z.string().optional(),  // ≤10 words
  integration: z.string().optional(),  // pipedream/composio slug
  category: z.enum(["processing","pipedream","composio","native","api","others"]),
  type: z.enum(["run-manually","run-on-trigger","run-on-schedule","standard"]),
  icon: z.string().optional(),  // standard nodes only
});
WorkflowStepGraphEdgeSchema = z.object({
  source: z.string(), target: z.string(), label: z.string().optional(),
});
WorkflowStepGraphSchema = z.object({
  steps: z.array(WorkflowStepGraphStepSchema),
  edges: z.array(WorkflowStepGraphEdgeSchema),
});
```

### Two agent tools (`tools.ts:660-685`)
- `Update_Workflow_Step_Graph` — input is the full `WorkflowStepGraphSchema`; rewrites the graph for the current chat. Description says "use early in the conversation, keep up to date".
- `View_Workflow_Step_Graph` — no input; reads `getLatestGraphFromThread(thread.messages)`. Graph state lives **in chat tool-call history**, not in a separate store.

### Live run + status flips: `hooks/useGraphBasedLiveWorkflowRun/`
- A separate hook subscribes to run events and flips per-node `status` from `idle → active → success/error`. The graph is the same component; only the data prop changes.

---

## 4. Chat-central proposal — Option A (modify chat-mode default)

**Choice:** Make `uiMode = "chat"` the **default** (`web/lib/store.ts:427`), and ensure `chatRoom` defaults to `"workflows"` when the agent is building a workflow. Don't introduce a new `UiMode` value.

**Rationale:**
- The split-view scaffolding already exists (`ChatLayout.tsx`). Building a third mode duplicates code.
- Chat-mode's "exactly one window" invariant matches the demo intent: chat on left, workflow graph on right.
- The agent already drives `chatRoom` via `ui.room` events. Adding a "auto-focus workflows when an `Update_Workflow_Step_Graph` tool fires" rule routes the user to the right pane without UX surgery.
- The pane width is `max(360px, 35vw)` — a workflow graph at 60–65vw is plenty for n8n-style cards.

**Scope of UX shift:**
1. Default `uiMode: "chat"` (one-line change).
2. Add a short rule in the orchestrator: when `ui.tool.open` lands with `room: "workflows"`, also set `chatRoom: "workflows"`. This already happens implicitly via `setRoom` in `openWindow` — verify in phase 1.
3. Keep the dock's `chat ↔ windowed` toggle so power users can swap. No regression for existing rooms.

**Out:** Don't add a new layout preset (`stack-right`/`focus`/`split`/`grid`). The split is hard-coded in `ChatLayout.tsx` and that's fine.

---

## 5. End-to-end deploy verdict

**Verdict: Feasible today, with one definitional shift.**

"Deploy" in this scope means: chat agent emits Python (or a step graph that compiles to Python) → calls `save_workflow(name, code)` → file lands at `agent/harness/mcp/saved/<slug>.py` → user invokes via `run_workflow(name)` which loads and runs the code on Render Workflows. **That is the deploy story** for the hackathon. The `https://example.com/workflows/<slug>` URL `save_workflow` returns is a placeholder — the actual artifact is the file + the Render task run.

**What works today (verified by reading source):**
- Chat agent → `run_code` tool → harness SSE client → FastMCP server → Render Workflows `start_task → get_task_run` polling → `{result, stdout, stderr, error}` returns to UI window. Cold start ~3-7s.
- `save_workflow` → file written, returns mock URL.
- `run_workflow` → `_slugify(name) → read file → run_code(code, args)`.

**What does NOT exist today:**
- A "Render Web Service" deploy path (deploying a long-running HTTP service). The `runtime/` directory referenced in the AGENTS doc — does NOT exist in this worktree (verified: `ls runtime/` errors). Render Web Service deployment is **out of scope**.
- A "publish workflow as scheduled job" path. `frequency: "daily"` exists in the workflow schema but no scheduler hook.
- The graph schema (`steps[], edges[]`) → Python code compiler. CodeWords doesn't have this either; the agent generates code freely. Same for us.

**Recommended posture:** stop calling it "deploy". Use "save + run". The chat narrative is: "I built your workflow, saved it as `<slug>`, here's the result of one run." That is feasible and demoable.

---

## 6. Phased build plan

Six phases, audit→build→test→verify pattern from p4. Each phase: scope, file targets, test bar, verification gate.

### Phase 1 — Audit (owner: `wf-auditor`)
**Output:** `agent/scratchpad/p5-workflow-graph/notes/AUDIT.md`.
- Boot worktree (`cd web && pnpm install || npm install && npm run dev` — confirm which package manager; the worktree top-level is mixed).
- Drive Playwright: open app → toggle to chat mode → ensure `WorkflowsWindow` mounts on the right pane → screenshot baseline (`notes/screenshots/01-baseline.png`).
- Read the agent's current `tools.ts` end-to-end. Confirm:
  - `run_code` / `save_workflow` / `run_workflow` actually call the harness (env-dependent — document HARNESS_MCP_URL in `.env.example`).
  - The `kind: "save_workflow"` dead-event bug (§2 last bullet) — flag, don't fix.
- Inspect `WorkflowsWindow` payload shape — confirm what `ui.tool.open` events the existing 12 workflow tools currently emit, so phase 3 can extend without breaking.
- **Anti-rabbit-hole:** Read no more than 15 source files in audit; defer architectural redesign.

### Phase 2 — Build graph component (owner: `wf-builder`)
**Output:** working n8n-style graph rendered inside `WorkflowsWindow` behind a "Graph" tab.

Files (all NEW unless noted):
```
web/package.json                           EDIT  + reactflow ^11, dagre ^0.8, @types/dagre
web/components/graph/workflow/types.ts                NEW
web/components/graph/workflow/WorkflowGraphView.tsx   NEW  (reactflow + dagre layout)
web/components/graph/workflow/WorkflowNode.tsx        NEW  (one node component, status-aware)
web/components/graph/workflow/WorkflowEdge.tsx        NEW  (simple bezier, no zigzag)
web/components/graph/workflow/getLayoutedElements.ts  NEW  (port of CodeWords' dagre helper)
web/components/windows/WorkflowsWindow.tsx            EDIT (add view-mode toggle: list ↔ graph)
web/lib/store.ts                                      EDIT (add `workflowGraph` slice — see §4)
```

Schema lives in `web/components/graph/workflow/types.ts`:
```ts
type WorkflowStepNode = { id, label, description?, integration?, category, type, status, icon? };
type WorkflowStepEdge = { source, target, label? };
type WorkflowStepGraph = { steps: WorkflowStepNode[]; edges: WorkflowStepEdge[] };
```
**State location decision:** Put graph state in `useAgentStore` as a `workflowGraph: WorkflowStepGraph | null` slice keyed by selected workflow slug. Persisted only in-memory (mirrors CodeWords' "lives in chat-thread state" — we use the store as the equivalent).

**Test bar:**
- TypeScript compiles.
- Storybook entry (`WorkflowGraphView.stories.tsx`) renders 3 hand-crafted graphs (linear, branching, error-state).
- Vitest snapshot of layout output.

### Phase 3 — Wire agent tools (owner: `wf-builder`, same agent, same phase if small)
**Output:** agent can call `workflows_update_step_graph` and the graph re-renders.

Files:
```
web/lib/agent/window-tools/workflows.ts   EDIT  (+2 tools below)
web/lib/agent/server-snapshot.ts          EDIT  (handle the new tools in applyToolToSnapshot)
web/lib/agent/tools.ts                    EDIT  (fix the dead "save_workflow" kind cast → emit run_code window envelope into Workflows window OR remove the cast and explicitly route; defer to Phase 4)
```

New tools (mirror CodeWords names for portability):
- `workflows_update_step_graph(steps, edges, slug?)` — replaces the in-memory graph; persists to store. If `slug` matches the selected workflow, also updates the badge.
- `workflows_view_step_graph(slug?)` — returns the current graph (round-trip for the agent).
- `workflows_set_node_status(node_id, status)` — flips a single node's status. Used during live runs.

**Test bar:** unit tests on `applyToolToSnapshot` for the three new tools.

### Phase 4 — End-to-end deploy + live run (owner: `wf-builder`)
**Output:** chat → "build me a workflow that scrapes X and emails Y" → graph appears → `save_workflow` writes the Python → `run_workflow` runs it → graph nodes flip status as the run progresses.

Critical caveat: **the harness MCP doesn't emit per-step status events today.** Three options:
1. **Stub:** flip all nodes to `success` after `run_workflow` returns success. (Honest, hackathon-grade.)
2. **Inject `print("STEP:1:active")` markers:** the agent generates code with sentinel prints, the frontend parses stdout in `run_workflow`'s result and animates.
3. **Logfire poll:** during `run_workflow`, poll `inspect_traces` for `retrieved_doc` / `failure_mode` events and flip nodes accordingly.

**Recommendation:** Phase 4 ships option 1 (stub). Option 2 is a Phase 4.5 if time permits. Option 3 is post-hackathon.

**Test bar:** Playwright e2e (mocked harness backend): user types → graph renders → save returns → run returns → all nodes flip green.

### Phase 5 — Tests (owner: `wf-tester`, parallel with verifier where possible)
- **Vitest unit:**
  - `web/tests/unit/workflow-graph-view.test.tsx` — render the graph with a fixed input, assert N nodes + M edges.
  - `web/tests/unit/workflow-graph-layout.test.ts` — `getLayoutedElements` produces deterministic positions for a known input.
  - `web/tests/unit/workflows-step-graph-tools.test.ts` — `workflows_update_step_graph` updates the snapshot correctly.
- **Playwright e2e:** `web/tests/e2e/workflow-graph.spec.ts`
  1. Empty state → toggle Graph tab → "no graph yet" placeholder.
  2. Mock agent response with an `Update_Workflow_Step_Graph` tool call → graph renders → screenshot.
  3. Mock `run_code`/`run_workflow` happy path → all nodes green → screenshot.
  4. Mock `run_workflow` error → at least one node red.
- **Smoke:** `web/tests/workflow-graph-smoke.mjs` produces 4 screenshots under `web/tests/workflow-graph-shots/`.

### Phase 6 — Verify (owner: `wf-verifier`)
Same gate as p4: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm playwright test`. Drive a real-browser walkthrough with `playwright-cli`. Adversarial review: a11y on graph nodes, focus management when graph tab opens, no `console.log` left behind, no `any` casts in new code. Push branch, do not merge. Output `notes/VERIFY.md`.

---

## 7. Test plan

| Layer | Tool | Files | Bar |
|---|---|---|---|
| Layout pure-fn | vitest | `workflow-graph-layout.test.ts` | dagre output deterministic |
| Component render | vitest + RTL | `workflow-graph-view.test.tsx` | N nodes/M edges, status badge by class |
| Agent tool | vitest | `workflows-step-graph-tools.test.ts` | snapshot mutation correct |
| E2E | playwright (mocked) | `workflow-graph.spec.ts` (4 scenarios) | green |
| Screenshot regression | playwright `.mjs` | `workflow-graph-smoke.mjs` | 4 baseline shots |
| Live walkthrough | playwright-cli | manual in `wf-verifier` | one demo path runs <15s |

---

## 8. Definition of Done

- [ ] `AUDIT.md` exists, reviewed.
- [ ] `reactflow` + `dagre` installed; `pnpm install` clean.
- [ ] `WorkflowGraphView` renders inside `WorkflowsWindow` behind a tab.
- [ ] `workflows_update_step_graph` / `workflows_view_step_graph` / `workflows_set_node_status` tools wired and snapshot-tested.
- [ ] Default `uiMode = "chat"` in store.
- [ ] End-to-end demo: chat → graph appears → save → run → nodes flip green. Recorded as smoke screenshots.
- [ ] All 4 e2e scenarios green; vitest green; typecheck + lint clean.
- [ ] `VERIFY.md` boxes ticked.
- [ ] Branch pushed, not merged.
- [ ] No `// TODO` left in new files. The pre-existing `kind: "save_workflow"` cast bug is documented in `notes/AUDIT.md` as known and out-of-scope (or fixed if quick).

---

## 9. Open questions (could not resolve without code change or runtime probe)

1. **`pnpm` vs `npm`:** worktree has both `package.json` and `uv.lock`; `web/` likely uses one or the other. Auditor confirms in phase 1 by reading `web/package.json` `packageManager` field or running both.
2. **`chatRoom` default:** today `chatRoom: "chat"` (`web/lib/store.ts:479`). Should we change it to `"workflows"` as the default landing for the demo, or keep `"chat"` and rely on the agent to call `ui.room` early? Phase 1 should confirm with Jordan; safe default = leave `"chat"` and have the agent route on first relevant tool call.
3. **Per-step status during run:** option 1 (stub flip-all-after) vs option 2 (sentinel prints). Phase 4 picks based on time-to-implement. Document the choice in the build commit message.
4. **`workflowGraph` persistence:** in-memory only, or persist to KG via a new endpoint? Recommend in-memory for hackathon; flag as a follow-up for production.
5. **Runtime mismatch:** the AGENTS-level INTENT mentions a `runtime/` dir; it doesn't exist in this worktree. The Python harness MCP IS the runtime. Auditor should confirm Jordan's mental model matches before phase 2 starts.
6. **Existing `react-force-graph-2d` reuse:** confirmed not feasible — force layout fights structured DAG. Adding `reactflow` is the right call. Bundle-size impact: ~80kb gzipped; acceptable.

---

## 10. Out of scope

- Render Web Service deployment (no `runtime/` dir, no need today).
- KG schema changes to `Workflow` (skill_chain stays linear; the visual graph is a separate, in-memory enrichment).
- Replacing `react-force-graph-2d` for the KG window — separate concern.
- A workflow scheduler hook (the `frequency` field stays metadata).
- Composio integration nodes — separate p4 branch.
- A custom edge-routing algorithm. `dagre` defaults are fine.
- Drag-to-edit graph editing — too time-expensive; the agent emits the full graph.
- Multi-user collaboration / live cursors.
- Render Workflows scheduling beyond what `run_workflow` does today.
- Chrome extension surface.

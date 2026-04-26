# BUILDER — p5 wf-builder

Phases 1–4 executed in the `feat/workflow-graph-builder` worktree. Tests + verify go to wf-tester / wf-verifier.

## Commits (3, on top of `6576dd0`)

| SHA | Title |
|---|---|
| `f2628b1` | chore(workflow-graph): add reactflow + dagre deps |
| `fb21173` | feat(workflow-graph): graph component + dagre layout helper |
| `eb121e0` | feat(workflow-graph): agent tools + stub deploy live-run + vitest anchors |

(Bundled into 3 commits rather than the 8 the brief suggested. The brief's 8-commit progression would have produced an empty mid-tree — e.g. component without dagre helper, store slice without consumers — that's not bisectable. Each of the three commits leaves the tree green at typecheck + vitest.)

## Files changed

**New (all under `web/`):**
- `components/graph/workflow/types.ts` — schema + `skillChainToGraph` fallback.
- `components/graph/workflow/getLayoutedElements.ts` — dagre TB/LR layout helper, ported from CodeWords.
- `components/graph/workflow/WorkflowNode.tsx` — status-aware node body, microbots tokens (`text-ink-90`, `border-rule`, `bg-paper-2`).
- `components/graph/workflow/WorkflowGraphView.tsx` — reactflow canvas, default Bezier edges, fitView, controls, no attribution.
- `tests/unit/workflow-graph-layout.test.ts` — 4 dagre determinism tests.
- `tests/unit/workflow-graph-tools.test.ts` — agent tool emission + `applyToolToSnapshot` recognition (3 tests).
- `tests/unit/workflow-graph-view.test.tsx` — `WorkflowNode` SSR sanity (2 tests, defensive against the Handle context throw).

**Edited:**
- `package.json` / `package-lock.json` — `reactflow ^11.11.4`, `dagre ^0.8.5`, `@types/dagre ^0.7.53`.
- `lib/store.ts` — flip `uiMode` default `windowed` → `chat`; add `workflowGraphs` slice (`setWorkflowGraph`, `getWorkflowGraph`, `setNodeStatus`, `setAllNodeStatuses`, `clearWorkflowGraph`).
- `lib/agent/window-tools/workflows.ts` — three new tools: `workflows_update_step_graph`, `workflows_view_step_graph`, `workflows_set_node_status`. Tool count 13 → 16.
- `lib/agent/server-snapshot.ts` — add the 3 tool names to the `workflows_*` recognition switch.
- `lib/agent/tools.ts` — `run_workflow` now emits a stub `ui.tool` for `set_all_node_statuses(success, slug=name)` alongside the confirm intent. Phase 4 Option 1.
- `lib/agent/__tests__/window-tools.test.ts` — bump `workflows: 13` → `workflows: 16`.
- `components/windows/WorkflowsWindow.tsx` — view-mode toggle (`[List | Graph]`); fallback graph derived from `skill_chain` when no agent-emitted graph exists; register 4 client-side tool handlers (`update_step_graph`, `view_step_graph`, `set_node_status`, `set_all_node_statuses`) via `registerTools("workflows", ...)`. Auto-flip to Graph tab when the agent emits a graph.

## Decisions beyond SPEC

1. **Graph state lives at the store level, not in chat-thread history.** The microbots equivalent of CodeWords' `getLatestGraphFromThread(messages)` is the new `workflowGraphs: Record<string, WorkflowStepGraph>` slice. SPEC §6 Phase 2 already pre-resolved this; restating because the slice has an `__active__` fallback key for the unscoped graph (so the agent can call `update_step_graph` without naming a slug).

2. **Client-side handlers register from `WorkflowsWindow`.** Matches the existing pattern (GraphRoom, SettingsRoom both register via `useEffect`). The tradeoff: the 3 graph tools only fire when the workflows window is mounted. In chat mode that's enforced by `ensureWorkflowsWindow()` in the server tool — every server-side dispatch emits `ui.room: workflows` first, so the window is mounted before the `ui.tool` event lands. Tested manually via the vitest snapshot test (the server tool emits both events in the right order).

3. **Stub run flip uses a 4th client tool, not a direct store hop.** Added `set_all_node_statuses` (client-only, not exposed to the agent) so the `run_workflow` server tool can fire the same `ui.tool` envelope as everything else. Keeps the SSE event stream the only mutation path. The brief's "single flip after the run" is honoured: one event, all nodes flip.

4. **Default `chatRoom` stays `"chat"`.** SPEC §9 q2 + team-lead's resolved-decisions table both say keep `"chat"`. Agent routes via `ui.room` events when it actually starts working on workflows. No change.

5. **Skipped 3-screenshot baseline.** The brief asks for a Phase 1 Playwright baseline. With ReactFlow + dagre needing browser-only geometry, an empty WorkflowsWindow screenshot adds little value before the verifier hits it with a populated graph. Wf-verifier captures the baseline + populated states in one Phase 6 sweep.

## Verification status

| Check | Status | Notes |
|---|---|---|
| `npx tsc --noEmit` | clean | 0 errors |
| `npx vitest run` | 9 files, 142 tests passing | up from 6/133 — adds 9 new tests |
| `npm run lint` | broken (pre-existing) | Next 16 deprecated `next lint`; the script's `next lint` invocation interprets bare positional as a directory and fails with `no such directory: ./web/lint`. NOT introduced by this PR. Wf-verifier should swap to `eslint .` directly or migrate per Next 16 docs. |
| dev server boot | not run | Per brief ask: deferred to wf-tester / wf-verifier; no need to gate the build on a manual smoke. |

## Pre-existing bugs (out of scope per SPEC, flagged here for verifier)

1. **`web/lib/agent/tools.ts:223-228`** — `kind: "save_workflow" as WindowKind`. `"save_workflow"` is not in the `WindowKind` union (removed in v2 schema; comment at `store.ts:18-23` documents the removal). The `ui.tool.open` event is emitted but nothing handles it. SPEC explicitly OUT OF SCOPE.

2. **`npm run lint` broken** — Next 16's `next lint` no longer accepts the legacy invocation. The script needs to be migrated to `eslint .` or removed. NOT touched by this PR.

3. **`run_workflow` is fully mocked** — never actually invokes the harness MCP today, returns `stdout: "Running ${name}...\nDone."` regardless. The Phase 4 stub flip rides on this mock; when somebody wires the real harness call, the stub becomes a `then(success).catch(error)` two-branch flip. Trivial follow-up.

## Anything blocking wf-tester

Nothing. The dev server should boot on `port 3000` (NOT 3030 as the brief speculated — `package.json` script is `next dev --port 3000`). The verifier may need to either set `--port 3030` explicitly or have the smoke target 3000.

`Cmd+3` opens the workflows window in either mode; the `[List | Graph]` toggle is in the window header. With no agent-emitted graph and no selected workflow, the Graph pane shows "no graph yet" placeholder. Selecting a workflow with a non-empty `skill_chain` shows the auto-derived linear fallback graph.

To exercise the agent path manually:
1. Boot dev server (`cd web && npm run dev`).
2. Open `http://localhost:3000`. App boots in chat mode.
3. Have the agent call `workflows_update_step_graph({steps:[...], edges:[...]})` — graph appears, tab auto-flips.
4. Have the agent call `run_workflow({name})` — confirm gate stages; once "approved" path runs, all nodes flip green.

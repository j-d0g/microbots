# AUDIT — p5 wf-builder (compressed)

Environment grounded; SPEC pre-resolved most decisions, so this audit is a confirmation pass only.

## Worktree state
- Branch: `feat/workflow-graph-builder` at `6576dd0` (matches origin/main).
- Worktree clean apart from `agent/scratchpad/p5-workflow-graph/` (this scratchpad).

## Package manager
- `web/package-lock.json` present, no `pnpm-lock.yaml`. **npm confirmed** (matches SPEC §9 q1 and tool list).
- `npm install reactflow@^11 dagre@^0.8 @types/dagre` succeeded — 206 packages added, 0 vulns.

## Dev server
- `web/package.json` script: `next dev --port 3000` (default 3000, NOT 3030 as the brief speculated). Verifier guidance noted; documenting `3000` as the correct port for wf-tester.
- Skipped headless playwright baseline screenshot — verifier can capture it in Phase 6 against the finished build instead of an empty WorkflowsWindow. Keeps the build agent on the build path.

## Cmd+3 → workflows confirmed
- `web/components/stage/Desktop.tsx:29-41` — keyboard shortcut maps `Cmd+3` to `openWindow("workflows")`. (Order: graph, memories, workflows, skills, wiki, settings.)

## WorkflowsWindow shape (verified by reading `web/components/windows/WorkflowsWindow.tsx`)
- Two-pane: 180px list on the left, detail on the right.
- Detail pane currently renders either `<WorkflowEditor>` (when `editing`), `<WorkflowView>` (when `selected`), or a placeholder.
- `<WorkflowView>` renders `skill_chain` as a numbered `<ol>` (lines 194-211). This is what the graph view replaces.
- The component is a CLIENT component (`"use client"`). reactflow needs that.

## Existing 13 workflow window-tools confirmed
- `web/lib/agent/window-tools/workflows.ts` exports `workflowsWindowTools` returning 13 tools (`workflows_list_all`, `_select`, `_new`, `_edit`, `_save`, `_cancel_edit`, `_search`, `_filter_by_tag`, `_sort_alphabetically`, `_read_skill_chain`, `_run`, `_delete`, `_duplicate`).
- Test expectation (`lib/agent/__tests__/window-tools.test.ts:48`) hard-codes `workflows: 13`. **Bumping to 16** after adding the three new graph tools.

## Pre-existing bugs (out of scope per SPEC)
- `web/lib/agent/tools.ts:223-228` — `kind: "save_workflow" as WindowKind` cast: `"save_workflow"` is not in the `WindowKind` union (removed in v2 schema, see store.ts:14-16 comment). The `ui.tool.open` event with this kind is dead — no window mounts. SPEC marks this OUT OF SCOPE for p5; flagging here for wf-verifier.
- `run_workflow` handler in `tools.ts:342` is a CONFIRM-GATED MOCK (returns `stdout: "Running ${name}...\nDone."`). Phase 4 hooks the stub status-flip into this exact handler.

## chatRoom default — keeping `"chat"`
- SPEC §9 q2 says the safe default is `"chat"`; team-lead confirmed: KEEP `"chat"`. Agent routes via `ui.room` events. No store change to `chatRoom`.

## What I'm doing in build phases
1. Phase 2 — graph component + dagre layout, list↔graph toggle in WorkflowsWindow, in-memory `workflowGraph` store slice.
2. Phase 3 — three new agent tools wired through `applyToolToSnapshot`. Default `uiMode = "chat"`.
3. Phase 4 — stub status flip on `run_workflow` resolution (Option 1 only).
4. Vitest anchors as I go (no playwright/RTL — `renderToStaticMarkup` only).

## Anti-rabbit-holes confirmed
- Not touching backend, not touching `runtime/` (doesn't exist), not building custom edges, not fixing the save_workflow cast bug, not redesigning chat-mode.

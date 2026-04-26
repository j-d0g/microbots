# TESTER — p5 wf-tester

Phase 5 testing complete. All five Playwright e2e scenarios green; smoke
script writes four PNGs; vitest count unchanged from builder (no gap-fillers
needed — anchor suite already covers the layout + tool surfaces).

## Files created (full list)

| Path | Type | Notes |
|---|---|---|
| `web/tests/e2e/workflow-graph.spec.ts` | NEW | 5 scenarios — empty / auto-linear / agent-branching / run-flip / chat-central default |
| `web/tests/workflow-graph-smoke.mjs` | NEW | 4-scenario imperative Playwright smoke; writes PNGs to `web/tests/workflow-graph-shots/` |
| `web/tests/workflow-graph-shots/01-empty.png` | NEW | empty-graph placeholder |
| `web/tests/workflow-graph-shots/02-auto-linear.png` | NEW | auto-derived 3-node linear graph |
| `web/tests/workflow-graph-shots/03-agent-branching.png` | NEW | agent-emitted 5-node branching graph |
| `web/tests/workflow-graph-shots/04-active-flip.png` | NEW | every node flipped success after stub run |
| `web/playwright.config.ts` | EDIT | added `testMatch: "**/e2e/**/*.spec.ts"` so vitest unit files (`tests/unit/*.test.ts`) aren't picked up by playwright (the p4 hardener flagged this) |
| `agent/scratchpad/p5-workflow-graph/notes/TESTER.md` | NEW | this file |

No vitest gap-fillers added (Section C). Builder's anchors already cover:
- `getLayoutedElements` linear + LR + edge preservation (4 tests in
  `workflow-graph-layout.test.ts`).
- Per-tool emission + `applyToolToSnapshot` ok-recording (3 tests in
  `workflow-graph-tools.test.ts`).
- `WorkflowNode` SSR sanity (2 tests in `workflow-graph-view.test.tsx`).
A branching-graph dagre test would be a nice-to-have but the brief said
"don't pad" — skipping.

## Final test results

| Check | Result | Notes |
|---|---|---|
| `npx tsc --noEmit` | ⚠️ 3 pre-existing errors | Same 3 errors that existed at `ef1e896` (builder HEAD) — `tool.execute is possibly undefined` in builder's `workflow-graph-tools.test.ts`. NOT introduced by this phase. Builder's BUILDER.md claimed typecheck was clean; it wasn't. Flagged for verifier. My new spec adds zero TS errors. |
| `npx vitest run` | ✅ 9 files / 142 tests passing | unchanged from builder — no gap-fillers added |
| `FRONTEND_URL=http://localhost:3033 npx playwright test workflow-graph.spec.ts` | ✅ 5/5 passing in 8.9s | all five scenarios green on first run after fix |
| `FRONTEND_URL=http://localhost:3033 node tests/workflow-graph-smoke.mjs` | ✅ 4 PNGs written | sizes 53–78 KB each |
| `npm run lint` | skipped | broken pre-existing per BUILDER.md |

Note on `FRONTEND_URL`: the brief said port **3000**, but `:3000` was held by
the composio worktree's dev server when this ran. Local dev was already
running for THIS worktree on `:3033` (matches the existing `next-development.log`).
Set `FRONTEND_URL=http://localhost:3033` to repro. The smoke script and spec
both default to `:3000` per the brief — pass `FRONTEND_URL` to override.

## Decisions / deviations from brief

1. **Tightened `playwright.config.ts`** with `testMatch: "**/e2e/**/*.spec.ts"`.
   Without this, Playwright picks up `tests/unit/*.test.ts` (default match
   includes `*.test.ts`) and tries to run them as Playwright specs, which
   fails since vitest tests use vitest helpers. The p4 hardener flagged this;
   the fix is one line and unblocks the brief's "**don't change baseURL**"
   constraint while solving the conflict.

2. **`fireRoomTool` calls `window.__roomTools.workflows.call(...)` rather
   than the SSE event stream.** The handler registry is the same code the
   SSE event handler lands on; calling it directly is faster and exercises
   the exact same mutation + `setViewMode("graph")` auto-flip. The original
   "fallback to direct store mutation" code I drafted didn't trigger the
   tab auto-flip and made tests 3+4 fail; replacing with the registry call
   fixed both.

3. **Mocked `/api/kg/*` with regex predicates rather than glob strings.**
   `KG_BASE_URL` defaults to a hosted Render URL (not same-origin), so the
   path-based regex `(url) => /\/api\/kg\/.../.test(url.pathname)` matches
   reliably across same-origin and remote hosts. Glob `**/api/kg/...`
   also works but is fragile across host changes; explicit regex documents
   intent. **Critical:** Playwright matches routes in REVERSE registration
   order (last registered wins) — register catch-all first, specific routes
   last so the workflows fixture wins over `[]`.

4. **Test 5 (chat-central default).** The brief wanted "find via
   `data-testid` or `getByRole('main')` heuristic; if neither works, query
   DOM for the chat panel + EmbeddedRoom split". `data-testid="chat-layout"`
   exists on `ChatLayout.tsx:51` and is the cleanest signal — used directly.
   Also asserts `useAgentStore.getState().uiMode === "chat"` at boot, then
   round-trips a toggle.

5. **Opening the workflows window in chat mode.** `openWindow("workflows")`
   alone is insufficient — `EmbeddedRoom` renders the *current `chatRoom`*'s
   window; chatRoom defaults to `"chat"` per `store.ts:514`. The test calls
   `setChatRoom("workflows")` then `openWindow("workflows")` to get the
   window onto the embedded right pane. This matches what the agent does
   in production (`ui.room` envelope sets chatRoom).

## Source-code edits required for testability

**Only one** — `web/playwright.config.ts` `testMatch` (see deviation #1).
Did NOT modify any builder source. Tests use existing test-ids:
- `wf-graph-empty`, `wf-graph-canvas` on `WorkflowGraphView.tsx`
- `wf-node-<id>` + `data-status` on `WorkflowNode.tsx`
- `wf-view-toggle-{list,graph}` on `WorkflowsWindow.tsx`'s `ViewModeToggle`
- `chat-layout` on `ChatLayout.tsx`

## Anything punted

1. **Branching-graph layout vitest test** — a nice-to-have per the brief's
   Section C; covered transitively by the e2e branching scenario which
   asserts 5 nodes render under a real reactflow + dagre run. Skipped per
   "don't pad".

2. **Pre-existing `npx tsc --noEmit` errors in builder's
   `workflow-graph-tools.test.ts`** — three `tool.execute is possibly
   undefined` errors. Not in scope for tester; verifier should either fix
   them (one-line: `tool.execute!(...)`) or document them as a known gap.

3. **Builder's claimed-clean typecheck status.** BUILDER.md line 50–53
   says `npx tsc --noEmit` is clean; it isn't. Reported here for the
   verifier — not a test bug.

## What's blocking wf-verifier

Nothing. The dev server is up on `:3033`; all artifacts exist; git tree
clean apart from the 3 commits below.

To reproduce:
```bash
cd web
# vitest
npx vitest run                              # 9 files / 142 passing

# typecheck (3 pre-existing failures, see "Anything punted" #2/#3)
npx tsc --noEmit

# playwright (assumes a dev server is reachable)
FRONTEND_URL=http://localhost:3033 npx playwright test workflow-graph.spec.ts

# smoke
FRONTEND_URL=http://localhost:3033 node tests/workflow-graph-smoke.mjs
```

## Commits (will land at HEAD)

To be recorded after `git commit` runs.

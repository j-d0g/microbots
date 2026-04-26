# p5 — Workflow Graph Builder + Chat-Central UI

**Branch:** `feat/workflow-graph-builder`
**Worktree:** `/Users/jordantran/Agemo/microbots/.worktrees/workflow-graph-builder`
**Owner:** team-lead (Jordan)

## What Jordan asked for (verbatim)

> "Implement the CodeWords graph nodes (n8n-style) in the workflow builder they have. It should be in their repository, please visualise the same thing and make the chat central! Work on this and iterate using playwright-cli, e2e integration tests etc. to validate and verify that the workflow builder visualisation works, and that the workflow builder itself works well too (coding agent, tool-calls, deploy all works)!"

## Plain-language goals

1. **Visualisation:** an n8n-style workflow graph (rectangular nodes connected by bezier curves) inside microbots, modelled on what CodeWords ships in `agemo/sites/apps/codewords-ui/src/features/canvas/` (or wherever the workflow visual lives — needs verification).
2. **Chat-central UX:** the chat is the primary surface; the workflow graph renders alongside as a single secondary canvas. Either replace the windowed-mode default, or make this the natural layout when a workflow build is in flight.
3. **End-to-end workflow build works:** from a chat prompt → agent generates code → graph reflects each node's status → deploy step lands a service that can be invoked. The "deploy" target should match microbots' existing infra (Render Workflows or Render Web Service per `agent/harness/mcp/`).
4. **Verified live, not just unit-mocked.** Same playwright-cli + e2e bar as p4: real-browser walk-through, screenshots, regression-sweep on surrounding rooms.

## Existing surfaces to investigate (architect's job)

In microbots:
- `web/lib/store.ts` already declares `WindowKind: "workflows"` — what does that render today?
- `web/lib/agent/window-tools/workflows.ts` — agent tools for workflows window
- `react-force-graph-2d` is already a dep (used for KG)
- `web/components/graph/` — existing graph rendering primitives
- `agent/harness/mcp/` — does it have a `deploy_service` / `run_workflow` MCP tool?
- `runtime/` — workflow definition + schedule runner

In CodeWords (reference, do not modify):
- `agemo/sites/apps/codewords-ui/src/features/canvas/` — likely the workflow graph viz
- Tools `Update_Workflow_Step_Graph` / `View_Workflow_Step_Graph` are frontend-resolved
- Whatever component renders the graph nodes — n8n-style boxes with input/output ports

## Open scoping questions for the architect to answer in SPEC

1. **What does "workflow graph" mean here, schema-wise?**
   - Is it a list of `{id, type, inputs, outputs, status}` nodes + edges?
   - Is it the CodeWords step-graph schema (verify in their code)?
   - Or microbots' own future-spec — do `agent/scratchpad/`, `runtime/`, KG schema mention one?
2. **What does "chat-central" mean concretely?**
   - A new UI mode (`uiMode: "chat" | "windowed" | "workflow"`)?
   - Or modify chat-mode to mount the workflow-graph component in its single-room slot?
   - Or a layout preset that pins chat + workflow_graph side-by-side?
3. **Where does the workflow definition live?**
   - The KG (`/api/kg/workflows`)? — already exists.
   - A new local-only structure?
   - Something agent-emitted?
4. **Does deploy actually work today?**
   - The harness MCP has X tools — list them; check if any of them deploy.
   - If yes: hook into them. If no: scope it as documented-as-mock for now (stretch goal).
5. **What's the "coding agent, tool-calls, deploy all works" path?**
   - Walk the existing chat → agent → MCP-tool → backend chain.
   - Identify the gap that prevents an end-to-end build today.

## Phases (approximate, for the architect to refine)

- **Phase 0:** Architect explores + writes SPEC.md (tight scope; phases 1-4 follow audit→build→test→verify pattern from p4).
- **Phase 1:** Build the graph component + wire it into a new or existing room.
- **Phase 2:** Make chat central (UX shift — one of the options above).
- **Phase 3:** Wire agent tools so the chat agent can update graph nodes.
- **Phase 4:** End-to-end deploy flow if the deploy tooling exists; else stub-and-document.
- **Phase 5:** Tests (vitest + playwright e2e + smoke screenshots).
- **Phase 6:** Verify (live walkthrough + adversarial review).

## Out of scope (likely — architect to confirm)

- Backend changes other than reading existing `/api/kg/workflows`.
- KG schema changes.
- Deploying to real Render Workflows infra (architect to scope; may stub).
- Replacing the existing windowed/chat mode primitives wholesale.
- Anything Composio-related (separate p4 branch).

## Companion to read

- All p4 artifacts: `/Users/jordantran/Agemo/microbots/.worktrees/composio-integrations-feat/agent/scratchpad/p4-composio-integrations/notes/{AUDIT,BUILDER,TESTER,VERIFY}.md` — for the team's working pattern.
- `microbots/agent/AGENTS.md` — repo conventions.

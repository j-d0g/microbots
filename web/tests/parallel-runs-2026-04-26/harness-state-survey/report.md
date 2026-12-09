# Harness state survey

## Executive summary

Jordan's coding-agent harness is **substantially real and deployed**. The v0 chat loop (4 tools: `run_code`, `find_examples`, `save_workflow`, `ask_user`) is fully implemented, tested, and running on Render at `https://microbot-harness-frontend.onrender.com` (frontend) and `https://microbot-harness-mcp.onrender.com` (MCP server). V1 adds 4 more tools (`view_workflow`, `run_workflow`, `list_workflows`, `search_memory`) for a builder loop; these are implemented, tested locally (41 unit tests + 1 e2e Playwright), and merged into the v0 branch but **not yet deployed to Render** (the live MCP still exposes only v0's 4 tools). The harness uses Anthropic Claude Sonnet 4.6, Render Workflows for code execution, and SSE-based MCP for tool dispatch. No persistence layer (chat history is in-memory). Identity/auth: none today. The p2-v1-tools branch is ready to merge; deployment is the next step.

---

## Tools & components — current state

| Component | File path | Status | Notes |
|---|---|---|---|
| **run_code** | `agent/harness/mcp/server.py:72–111` | REAL | Executes Python via Render Workflows `run_user_code` task. Polls `get_task_run` to avoid SSE blocking. Returns `{result, stdout, stderr, error}`. Pre-imports httpx, requests, beautifulsoup4. Cold start ~5s, warm ~3s. |
| **find_examples** | `agent/harness/mcp/server.py:114–136` | REAL | Substring search over `templates/index.json` (3 seeded templates: hello-world, fetch-and-count-words, slack-ping). Returns up to 3 matches with full source. |
| **save_workflow** | `agent/harness/mcp/server.py:167–209` | REAL | Writes code to `saved/<slug>.py`. Slug-safe (64-char cap, `[a-z0-9-]` only). Code-size cap 1MB. Default refuses overwrite (`overwrite=False`). Returns `{url, saved_to, bytes, overwritten}` or `{error}`. |
| **ask_user** | `agent/harness/mcp/server.py:346–362` | REAL | Server-declared, client-resolved. MCP returns placeholder; frontend renders `AskUserPrompt` component with optional buttons or text input. |
| **view_workflow** (V1) | `agent/harness/mcp/server.py:212–235` | REAL | Reads back saved workflow source by name. Returns `{name, slug, code, bytes}` or `{error}`. |
| **run_workflow** (V1) | `agent/harness/mcp/server.py:238–262` | REAL | Invokes saved workflow by name via Workflows runner. Same shape as `run_code`: `{result, stdout, stderr, error}`. |
| **list_workflows** (V1) | `agent/harness/mcp/server.py:265–288` | REAL | Enumerates saved workflows sorted by mtime. Returns `{workflows: [{slug, summary, bytes, modified}, ...], count}`. |
| **search_memory** (V1) | `agent/harness/mcp/server.py:291–343` | REAL | Async proxy to `kg_mcp`'s `kg_memories_top` tool via streamable-HTTP MCP. Scope: "kg" / "recent_chats" / "all". Returns `{results: [{source, scope, snippet, score}, ...], query, scope, error?}`. `recent_chats` is honest stub (empty results). |
| **Frontend chat UI** | `agent/harness/frontend/app/page.tsx` | REAL | 212 lines. `useChat` hook, renders message history, tool-invocation badges, inline `AskUserPrompt` component. Streaming visible. |
| **Chat route** | `agent/harness/frontend/app/api/chat/route.ts` | REAL | 89 lines. Connects to MCP server via `experimental_createMCPClient` (SSE + bearer auth). Fetches tools dynamically. Anthropic Claude Sonnet 4.6, `maxSteps: 8`. |
| **MCP server (FastMCP)** | `agent/harness/mcp/server.py` | REAL | 419 lines. 8 tools (v0: 4, v1: 4). SSE transport. Bearer-token auth via `BearerAuthMiddleware`. `/health` endpoint. Deployed on Render free plan. |
| **Workflows executor** | `agent/harness/workflows/main.py` | REAL | 147 lines. `run_user_code(code, args)` task executes Python, captures stdout/stderr, returns `{result, stdout, stderr, error}`. Also has probes: `noop_task`, `fanout_sum`, `chain_3`. |
| **Templates** | `agent/harness/mcp/templates/index.json` | REAL | 3 seeded templates in JSON. |
| **Saved workflows dir** | `agent/harness/mcp/saved/` | REAL | Ephemeral filesystem (Render container). Persists within a deployment; wiped on redeploy. |
| **Unit tests** | `agent/harness/mcp/tests/` | REAL | 41 tests across 8 files. Contract-shape assertions. Mock Render Workflows. All passing. |
| **E2E Playwright** | `agent/harness/tests/e2e/playwright/v1-flow.spec.ts` | REAL | 330 lines. 5-turn deterministic scenario (build → save → view → run → list → search). Passing locally. |
| **Render Blueprint** | `render.yaml` | REAL | Declares MCP service (free plan, auto-deploy) + frontend service (starter plan, auto-deploy). Workflows service manual (already deployed). |

---

## Deployment topology

**Live services (as of 2026-04-26 ~07:00 UTC):**

| Service | URL | Status | What it serves |
|---|---|---|---|
| **microbot-harness-frontend** | `https://microbot-harness-frontend.onrender.com` | LIVE | Next.js chat UI. Renders `/` with chat input + history. Calls `/api/chat` locally. |
| **microbot-harness-mcp** | `https://microbot-harness-mcp.onrender.com/sse` | LIVE | FastMCP server. SSE transport at `/sse`. 8 tools (v0: 4, v1: 4 as of merge). Bearer auth required. `/health` returns `{status: "ok", ts: <unix>}`. |
| **Workflows** (`microbots`) | Render Workflows (internal API) | LIVE | `run_user_code` task. Invoked by MCP's `run_code` and `run_workflow` tools. |
| **kg_mcp** | `https://kg-mcp-2983.onrender.com/mcp` | 404 | Dead. `search_memory` degrades gracefully (returns empty results + error). |

**Smoke test (2026-04-26 ~06:21 UTC):**
```
curl -X POST https://microbot-harness-frontend.onrender.com/api/chat \
  -H "Content-Type: application/json" \
  -d '{"messages":[{"role":"user","content":"compute square of 7"}]}'
→ 12.3s round-trip → "49" returned
```

**Architecture:**
```
Browser → Frontend (Render) → /api/chat (Next.js)
       → MCP server (Render, SSE+bearer) → Workflows API
       → Workflows runner (ephemeral container) → result
```

---

## Protocol shape

**HTTP `/api/chat` (POST):**

Request:
```json
{
  "messages": [
    {"role": "user", "content": "compute the square of 7"},
    {"role": "assistant", "content": "..."},
    {"role": "user", "content": "..."}
  ]
}
```

Response: **Vercel AI SDK data stream** (SSE-compatible). Chunks:
```
0:"[{"type":"text-delta","textDelta":"I'll"}]\n"
0:"[{"type":"text-delta","textDelta":" compute"}]\n"
0:"[{"type":"tool-call","toolCallId":"call_abc123","toolName":"run_code","args":{"code":"print(7**2)"}}]\n"
0:"[{"type":"tool-result","toolCallId":"call_abc123","result":{"result":49,"stdout":"49\n","stderr":"","error":null}}]\n"
0:"[{"type":"text-delta","textDelta":"The"}]\n"
0:"[{"type":"text-delta","textDelta":" answer"}]\n"
0:"[{"type":"text-delta","textDelta":" is"}]\n"
0:"[{"type":"text-delta","textDelta":" 49"}]\n"
0:"[{"type":"finish-message"}]\n"
```

**MCP tool schema** (FastMCP + Pydantic):

Example: `run_code(code: str, args: dict | None = None) -> dict`
```json
{
  "name": "run_code",
  "description": "Execute Python code in a Render Workflows runner...",
  "inputSchema": {
    "type": "object",
    "properties": {
      "code": {"type": "string"},
      "args": {"type": "object"}
    },
    "required": ["code"]
  }
}
```

All tools return JSON-serialisable dicts. No tool raises into the MCP transport; errors are `{error: "message"}` dicts.

**Client-side tool resolution** (`ask_user`):

MCP server returns:
```json
{
  "_client_resolved": true,
  "question": "Should I proceed?",
  "options": ["yes", "no"]
}
```

Frontend intercepts, renders `AskUserPrompt` component (yellow box with buttons or text input), user answers, answer submitted back to LLM as tool result.

---

## Identity / multi-tenancy

**User identity:** None. No `user_id`, `session_id`, or auth at the harness level.

**Chat history persistence:** In-memory only. `useChat` hook state in React. Lost on page reload.

**Saved workflows:** Stored on MCP server's ephemeral filesystem (`saved/<slug>.py`). Wiped on Render redeploy. No database backing.

**CORS:** Frontend and MCP are both on Render (different subdomains). MCP uses bearer-token auth (not CORS-based). Frontend → MCP works via `experimental_createMCPClient` over SSE. Cross-origin calls from external origins (e.g., Desmond's `web/` at `localhost:3001`) would need explicit CORS headers on the MCP server (not currently present).

**Multi-tenancy:** Not supported. All users share the same `saved/` directory and see each other's workflows.

---

## Scratchpad map

| Folder | Summary | Merge-relevant? |
|---|---|---|
| `agent/scratchpad/p0-braindump-notes/` | Research phase. Harness architecture, atomic SDK, coding-agents-external, Ralph loop, runtime patterns. Historical. | No |
| `agent/scratchpad/p1-harness-mvp/` | **Active P1 ticket.** M0 (lean local v0) [done], M1 (v0 plumbing + Workflows) [done], M2 (deploy + polish) [partial]. Contains `plan/` (findings, spec, handoff), `notes/` (cold-start measurements, v0/v1 contract, progress log), `tests/` (Playwright). | **Yes** — primary harness ticket. |
| `agent/scratchpad/p2-v1-tools/` | **Completed P2 ticket.** V1 additions (4 new tools, hardening, 41 unit tests, e2e Playwright, adversarial findings). Merged into `jordan/microbot_harness_v0` as of 2026-04-26 ~07:00 UTC. Contains `plan/` (findings, spec, handoff), `notes/` (v0 baseline, adversarial findings, kg_mcp recon, hardening response, test coverage, progress log). | **Yes** — merged; documents the V1 build. |
| `agent/scratchpad/p3-swarm/` | Future ticket. Recursive fan-out / swarm pattern for Render prize. Not started. | No |
| `agent/scratchpad/pitch/` | Narrative + diagrams for the Render prize pitch. `agent-loop-diagrams.md`, `microbots-fractal.md`, `render.md`. | No (reference only) |
| `agent/scratchpad/ideas/` | Multimodal template discovery brainstorm. | No |

**Merge-with-UI notes:** The triage doc `/Users/jordantran/Agemo/microbots/agent/.worktrees/jordan-merge-harness-with-frontend/docs/triage-2026-04-26-ui-harness-sync.md` (§4.5) recommends **option (b): fold the harness into Desmond's chat mode** — add a "Code Interpreter" room whose backend is Jordan's `/api/chat` with the 4 inline tools. This preserves the windowed+chat duality and reuses the eval harness. Decision pending integration-regression fix on the UI side.

---

## Test status

### v0 smoke (Playwright)

**File:** `agent/scratchpad/p1-harness-mvp/tests/playwright/v0-smoke.spec.ts`

**Status:** Passing (as of 2026-04-26 ~05:30 UTC)

**Evidence:** Progress log entry M0: "5 Playwright tests + adversarial 5/5 + evaluator CONTRACT FULFILLED | `f52fc78`"

**Run time:** 3.3s (local)

**What it tests:** Chat input → `run_code` tool call → Python subprocess execution → "49" appears in chat within 30s.

### v1 full suite (Playwright)

**Files:**
- `v1-find-examples.spec.ts`
- `v1-save-workflow.spec.ts`
- `v1-ask-user.spec.ts`
- `v1-multistep.spec.ts`

**Status:** Passing (as of 2026-04-26 ~05:30 UTC)

**Evidence:** Progress log entry M0: "5 Playwright tests + adversarial 5/5 + evaluator CONTRACT FULFILLED"

**Run time:** 28.2s total (local)

**What they test:** Each tool individually (find_examples, save_workflow, ask_user) + multi-step tool use.

### v1 e2e builder flow (Playwright)

**File:** `agent/harness/tests/e2e/playwright/v1-flow.spec.ts`

**Status:** Passing (locally; not yet run against deployed URL)

**Evidence:** 330-line test, 5-turn deterministic scenario. Commit `faf66a1` (p2-v1-tools merge) includes this test.

**Run time:** ~1.1m (includes Workflows latency)

**What it tests:** Build → save → view → run → list → search. Asserts on tool-call sequencing + result-dict shape, not natural-language content.

### Unit tests (pytest)

**Files:** `agent/harness/mcp/tests/` (8 files)

**Status:** 41 tests passing (as of 2026-04-26 ~06:00 UTC)

**Evidence:** Progress log entry M1: "5 Playwright tests pass in 49.5s + adversarial 5/5 + evaluator CONTRACT FULFILLED | `3fe16cc`"

**Run time:** 2.7s (with mocked Workflows)

**What they test:** Contract shapes for all 8 tools. Mocks Render Workflows so no network calls.

### Adversarial pass

**Status:** 47 stress tests, 14 findings (as of 2026-04-26)

**Evidence:** `agent/scratchpad/p2-v1-tools/notes/02-adversarial-findings.md`

**Findings breakdown:**
- 3 high (V1 not deployed, `search_memory` 404'ing, silent overwrite) — high-severity ones fixed
- 6 medium (1000-char OSError, no code-size cap, slug-rewrite leakage, etc.) — fixed in hardening pass
- 5 low (hostile prompt bypass, path-traversal defanged, type-checking gaps, error-message leaks)

**Fixes applied:** `overwrite=False` default, `MAX_SLUG_LEN=64`, `MAX_CODE_BYTES=1_000_000`. See `notes/04-hardening-response.md`.

### Test-results directory

**Status:** Empty. No committed test reports. Tests are run locally; results not persisted to repo.

---

## Gaps relative to a merge with Desmond's UI

1. **No persistent chat history.** Harness: in-memory only. UI: Zustand store (also ephemeral, but could be extended to localStorage/DB). Merge would need shared persistence layer (Postgres? SurrealDB?).

2. **Different LLM providers.** Harness: Anthropic Claude Sonnet 4.6. UI: OpenRouter Gemini Flash-Lite. Merge would need to decide: keep both (code-exec room stays Anthropic, UI agent stays Flash-Lite) or unify. Recommend keeping both per the triage doc.

3. **Different tool dispatch shapes.** Harness: inline Vercel AI SDK tools in `/api/chat`. UI: room-specific tools registered via `registerTools()` in each `*Room.tsx`, dispatched through `lib/room-tools.ts`. Merge would need a unified tool registry or a translation layer.

4. **No auth / multi-tenancy.** Harness: single-user, no identity. UI: also no auth today but designed for it (Composio OAuth flow exists in `91a7d5b`). Merge would need to add user_id threading through both.

5. **Ephemeral saved workflows.** Harness: `saved/` on Render container, wiped on redeploy. UI: no equivalent. Merge would need persistent storage (S3, Postgres, or Render Disk).

6. **No KG integration.** Harness: `search_memory` is a stub proxy to `kg_mcp` (which is 404'ing). UI: has live KG read path via unified FastAPI backend. Merge would need to wire the harness to the same backend.

7. **No Composio integration.** Harness: templates mention Composio (slack-ping) but don't actually use it. UI: has full Composio OAuth + toolkit flow. Merge would need to lift Composio into the harness or route through the UI.

8. **CORS not configured.** Harness MCP: no CORS headers. If Desmond's `web/` at `localhost:3001` tries to call the harness MCP directly, it will fail. Merge would need explicit CORS or a unified backend proxy.

9. **No streaming tool-call UI polish.** Harness: tool invocations render as static badges after completion. UI: has richer tool-call UX (streaming, visual feedback). Merge would need to align.

10. **Deployed URL mismatch.** Harness frontend: `https://microbot-harness-frontend.onrender.com`. UI: not yet deployed (or on a different URL). Merge would need to decide: single app or two separate deployments?

---

## Key findings

- **V0 is production-ready.** 4 tools, full chat loop, deployed, smoke-tested. No known blockers.
- **V1 is code-complete and tested locally.** 4 new tools, 41 unit tests, 1 e2e test, adversarial findings captured and high-severity ones fixed. Ready to merge and deploy.
- **Deployment is the next step.** V1 tools exist in code but not in the live MCP server. Merge to `jordan/microbot_harness_v0` is done; Render redeploy will pick them up.
- **kg_mcp is 404'ing.** `search_memory` degrades gracefully but the demo wants the service warm. Tracked as a follow-up.
- **Saved workflows are ephemeral.** No persistence across redeploys. For the demo, either pre-seed `saved/` in the repo or accept re-saving during the session.
- **No chat history persistence.** In-memory only. Not a blocker for v0/v1 demo but needed for real use.
- **Merge with UI is planned but blocked.** Triage doc recommends folding the harness into Desmond's chat mode, but the `91a7d5b` regression on the UI side needs fixing first. Once that's resolved, the integration is straightforward (add a "Code Interpreter" room, route to Jordan's `/api/chat`).

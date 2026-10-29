# microbots v2 — agent guide

One Next.js app, one process, TypeScript. The contract is `DESIGN.md` — read it first.

## Where things live

| path | what |
|---|---|
| `workflows/microbot.ts` | the single durable workflow that runs any microbot; steps defined inline |
| `lib/store/` | `types.ts` data model, `json-file.ts` atomic JSON store, `instance.ts` singleton, `seed.ts`, `fixture.ts`, `rank.ts` (Today ordering) |
| `lib/due.ts` | which microbots a tick should start |
| `lib/microbots/` | `prompt.ts`, `hooks.ts` (`askHook`), `tools/*` — `ask_user` is workflow-level (no `"use step"`); the rest are step fns |
| `lib/shepherd/` | `agent.ts` (ToolLoopAgent), `prompt.ts` (base + live state summary), `tools.ts` (all `tool()` defs in one module) |
| `lib/sandbox/` | `Sandbox` interface; `local.ts` (child_process); `index.ts` `getSandbox(def)` picks by `SANDBOX_PROVIDER` |
| `lib/voice/speaker.ts` | client-side TTS queue with `hush()` barge-in |
| `app/api/` | state, events (SSE), tick, answer, tts, shepherd (+history), microbots/[id](+run), tasks/[id], cards/[id], runs/[id] |
| `components/` | header, today, stage, microbot-board, task-board, feed, run-drawer, shepherd-dock, ui.tsx |
| `tests/` | vitest: store, rank, due, sandbox, seed, shepherd tools with a fake store |

## Conventions

- Named exports, direct imports, no barrel files.
- No comments unless the reason something is unusual (e.g. why `ask_user` has no `"use step"`).
- No emojis; UI copy lowercase sentence-case. Dark theme only; one accent `--color-accent` (indigo).
- Secrets come from the environment — never hardcode; `.env.example` lists names only.
- Tools for the Shepherd take dependencies through a `ShepherdContext` (`store`, `startMicrobot`) so tests can inject fakes.
- `"use step"` functions run inside the workflow context — call them from workflows or tool `execute`s, never from plain request code.
- Microbot tools that touch the store or filesystem are steps; hook creation/`await` is workflow-level.
- Tests cover observable behaviour (store caps, rank order, due selection, sandbox output, tool effects on a fake store), not internals.
- `data/`, `.workflow-data/`, `app/.well-known/` (generated), `.env*` are gitignored.

## Verification commands

```bash
pnpm check-types && pnpm lint && pnpm test
curl -X POST localhost:3000/api/microbots/hello/run
curl localhost:3000/api/state | jq .
npx workflow inspect runs          # durable runs in the local World
node scripts/screenshot.mjs        # 1440×900 screenshots into docs/screens/
```

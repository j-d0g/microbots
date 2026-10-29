# microbots v2 — design

## One line

A Mission Control for your agents. You talk to one **Shepherd** (voice or text). It watches a fleet of
**microbots** — agents on a schedule, built as durable workflows — bubbles up what needs you, and shows
the state of play on one calm screen.

## Why a rebuild, and what we keep

v1 (April 2026 hackathon) and the later Render re-attempt taught us:

| Worked in v1 — keep | Failed — drop |
|---|---|
| "The agent drives the canvas" (evals: 99% tool correctness, 5/5 layout aesthetic) | A 32k-line window manager with orchestrator → layout-agent + content-agent sub-agents (p95 latency 14 s) |
| Calm MUJI aesthetic and its principles (negative space, never full-screen, lowercase copy, no emojis) | Three silos (SurrealDB graph, Python harness, Next.js UI) stitched together on demo day |
| "Every microbot is just an agent on a schedule" — collapse chat and workflows | Sponsor-driven stack: SurrealDB + Composio + Logfire + Render + Devin + Mubit + ElevenLabs |
| The card-deck morning brief (what needs you, ranked) | Horizontal "for non-technical builders" framing; fake personas (Maya Chen, Inkwell) |
| Mock mode so the UI can be iterated without LLM calls | Rebuilding Cody as a Python MCP server on Render — ignored the real stack *and* microbots' identity |

Design rules that follow:

1. **One app, one process, one language.** A single Next.js app. No separate backend, no graph DB.
2. **Generative content, fixed layout.** The Shepherd fills slots (cards, boards, the brief). It never
   arranges windows.
3. **One agent on the UI path.** One `ToolLoopAgent` per Shepherd turn, no sub-agent fan-out. Microbots do
   their work off the UI path, inside durable workflows.
4. **Cody-2 primitives only.** `ai` (`ToolLoopAgent`, `useChat`), `workflow` SDK (`"use workflow"` /
   `"use step"`, hooks, World), `@ai-sdk/workflow` (`WorkflowAgent`), a sandbox interface with a local
   provider, models through the Vercel AI Gateway. Same versions the agemo monorepo pins.
5. **Real data from day one.** Jordan's own world: `gh`, `git`, the agemo repo. No personas.
6. **Voice is a pointer, the stage is the content** (voice-mode lessons). The spoken reply is 1–3 plain
   sentences; anything longer goes on a card.
7. **Microbots are data, not code.** A microbot is a JSON row (mission + schedule + tool allowlist). One
   generic workflow runs any of them. Code-defined microbots (Cody-style graph + codegen) are the
   extension, not the POC.

## Architecture

```
Browser — one page (Next.js app router)
┌───────────────────────────────────────────────────────────────────────────────┐
│ header: microbots · fleet chips (3 bots · 1 running · 2 need you) · speaker · hush │
│ TODAY (ranked attention)  │ MICROBOTS board: idle · running · needs you · paused │ FEED │
│ STAGE cards (shepherd)    │ TASKS board: inbox · doing · waiting on you · done    │ live │
│ SHEPHERD dock: transcript · input (type or dictate) · mic · send                    │
└──────┬───────────────────────────────┬────────────────────────────────────────┘
       │ useChat → POST /api/shepherd   │ EventSource GET /api/events (store.watch → state)
       ▼                                ▼
  lib/shepherd  ToolLoopAgent (ai)      lib/store  JSON file (data/state.json) + change emitter
  tools: list/inspect/run/set/propose_microbot, create/update_task, recent_events, show
       │ start(runMicrobot, [id, instruction])
       ▼
  workflows/microbot.ts  "use workflow"  (Vercel Workflow SDK; local World in .workflow-data/)
    load def (step) → WorkflowAgent(mission, allowed tools) → finalize (step)
    microbot tools: run_command (sandbox) · web_fetch · create_task · report · ask_user (hook)
       │
  lib/sandbox  Sandbox interface; local provider (child_process); vercel provider = extension
  POST /api/tick (start due microbots)   POST /api/answer (resume hook)   GET /api/runs/:id (World steps)
  POST /api/tts (OpenAI TTS)             POST /api/cards/:id (accept/dismiss)
```

## Data model (`lib/store/types.ts`)

```ts
type Schedule = { every: "15m" | "1h" | "6h" | "1d" | "manual" };
type MicrobotTool = "run_command" | "web_fetch" | "create_task" | "report" | "ask_user";

type Microbot = {
  id: string;                 // slug, e.g. "pr-shepherd"
  name: string;
  mission: string;            // the system prompt: what it watches and does
  schedule: Schedule;
  tools: MicrobotTool[];
  cwd?: string;               // working dir for run_command (local sandbox)
  status: "idle" | "paused";
  lastRunAt?: string; nextRunAt?: string; runCount: number;
  createdAt: string; createdBy: "seed" | "shepherd" | "user";
};

type Run = {
  id: string;                 // the Workflow SDK runId
  microbotId: string; instruction?: string;
  status: "running" | "waiting" | "done" | "failed";
  startedAt: string; finishedAt?: string; summary?: string; error?: string;
};

type Task = {
  id: string; title: string; detail?: string;
  status: "inbox" | "doing" | "waiting" | "done";
  priority: "low" | "medium" | "high";
  microbotId?: string; runId?: string;
  ask?: { token: string; question: string; options: string[] };   // set when status === "waiting"
  createdAt: string; updatedAt: string;
};

type EventKind =
  | "run.started" | "run.finished" | "run.failed" | "report"
  | "task.created" | "task.updated" | "ask.opened" | "ask.answered"
  | "microbot.created" | "microbot.updated" | "card.created";

type Event = {
  id: string; at: string; kind: EventKind;
  priority: "low" | "medium" | "high";
  title: string;              // one line for the feed
  say?: string;               // one spoken sentence; the client speaks high-priority ones
  detail?: string;            // markdown, expandable in the feed
  microbotId?: string; runId?: string; taskId?: string;
};

type Card =
  | { id; at; kind: "markdown"; title: string; body: string }
  | { id; at; kind: "table"; title: string; columns: string[]; rows: string[][] }
  | { id; at; kind: "proposal"; title: string; why: string; microbot: Omit<Microbot, "status"|"runCount"|"createdAt"|"createdBy">; status: "open"|"accepted"|"dismissed" };

type State = { microbots: Microbot[]; runs: Run[]; tasks: Task[]; events: Event[]; cards: Card[]; shepherd: UIMessage[] };
```

`Store` interface: `get(): State`, `update(fn: (s: State) => void): Promise<State>` (serialised through a
promise chain; one process), `watch(cb: (s: State) => void): () => void`. Implementation `JsonFileStore`
writes `data/state.json` atomically (write temp, rename). Caps: events 500, runs 200. The store module
exports a singleton `store` (created on first import, seeds applied when the file is missing).

## The microbot workflow (`workflows/microbot.ts`)

```ts
export async function runMicrobot(microbotId: string, instruction?: string) {
  "use workflow";
  const { workflowRunId } = getWorkflowMetadata();             // verify the field name in node_modules/workflow/docs
  const def = await loadMicrobot(microbotId);                   // "use step"
  await recordRunStarted(def, workflowRunId, instruction);      // "use step" → Run + event run.started
  const agent = new WorkflowAgent({
    model: MICROBOT_MODEL,
    system: microbotSystemPrompt(def),
    tools: pickTools(def, { runId: workflowRunId }),            // only def.tools; each tool is a "use step" fn,
  });                                                           // except ask_user (workflow-level hook)
  try {
    const result = await agent.generate({ messages: [{ role: "user", content: instruction ?? "Run your mission now." }] });
    await recordRunFinished(workflowRunId, lastText(result));   // "use step" → Run.done + event run.finished
  } catch (e) {
    await recordRunFailed(workflowRunId, String(e));            // "use step" → Run.failed + event run.failed
    throw e;
  }
}
```

Prefer `agent.generate` (no stream consumer in the POC). If `WorkflowAgent` has no `generate`, use
`stream` with `writable: getWritable()` and read `result.messages`. The sidekick verifies against
`node_modules/@ai-sdk/workflow/dist/index.d.ts`.

Microbot tools (`lib/microbots/tools/*.ts`, each a module; all but `ask_user` are `"use step"` functions):

| Tool | Input | Effect |
|---|---|---|
| `run_command` | `{ command, timeoutSec? }` | `getSandbox(def).runCommand(...)` in `def.cwd` ?? `data/sandbox/<id>/`; returns `{ exitCode, stdout, stderr }` capped at 20k chars |
| `web_fetch` | `{ url }` | `fetch` → text, HTML stripped to text, capped 20k |
| `create_task` | `{ title, detail?, priority }` | Task(inbox) + event task.created |
| `report` | `{ title, say, detail?, priority }` | Event(report). This is how a microbot talks to the human. `say` must be one plain spoken sentence |
| `ask_user` | `{ question, options: string[] }` | workflow-level: `askHook.create({ token: toolCallId })`; a step first writes Task(waiting, ask:{token,...}) + event ask.opened and sets Run.status waiting; then `await hook` → returns `{ answer }`; a step marks the task done + event ask.answered and Run.status running |

`askHook = defineHook({ schema: z.object({ answer: z.string() }) })` in `lib/microbots/hooks.ts`.
`POST /api/answer { token, answer }` → `askHook.resume(token, { answer })`.

Microbot system prompt (`lib/microbots/prompt.ts`): you are `<name>`, a microbot owned by Jordan; your
mission (def.mission); the current time; the rules — finish with exactly one `report`; `say` is one
sentence a colleague would say out loud; `priority` high only when Jordan should act today; create a
task for each concrete thing that needs him; never run destructive commands (no `rm -rf`, no `git push
--force`, no writes outside your working directory); if a command fails, say so in the report.

## The Shepherd (`lib/shepherd/`)

`agent.ts`: `new ToolLoopAgent({ model: SHEPHERD_MODEL, instructions, tools: shepherdTools, stopWhen:
stepCountIs(12) })`, with the live state summary injected per call the way Cody-2's `prepareCall` injects
`projectItems` (`createCody2Agent` in `sites/packages/agent/src/cody2/agent.ts`). Route
`app/api/shepherd/route.ts`: read `{ messages }`, call the agent, return the UI message stream response
(the sidekick verifies the exact `ai` v7 helper — Cody-2's README names `createAgentUIStreamResponse`;
chat-service uses `agent.stream` + `createUIMessageStreamResponse`). `onFinish` saves the transcript to
`state.shepherd`. `GET /api/shepherd/history` returns it so a reload keeps the conversation.

Tools (`lib/shepherd/tools/*.ts`, module-level `tool()` with zod `inputSchema`, registered in `tools.ts`;
dependencies through a small `ShepherdContext { store, world, startMicrobot }` passed like Cody-2's
`toolsContext`):

| Tool | Does |
|---|---|
| `list_microbots` | defs + derived status + last run summary |
| `inspect_microbot { id }` | def, last 5 runs, and for the latest run the steps from `world.steps.list` (names via `parseStepName`) |
| `run_microbot { id, instruction? }` | `start(runMicrobot, [id, instruction])`; records the Run; returns runId |
| `set_microbot { id, status?, schedule?, mission? }` | edit a microbot (pause/resume, reschedule, re-brief) + event microbot.updated |
| `propose_microbot { name, mission, schedule, tools, why }` | Card(proposal, open). The user accepts on the stage; the Shepherd never creates a microbot directly |
| `create_task { title, detail?, priority }` / `update_task { id, status?, title? }` | tasks + events |
| `recent_events { limit?, sinceMinutes? }` | the feed |
| `show { kind: "markdown" \| "table", title, body? , columns?, rows? }` | Card on the stage |

Shepherd prompt (`prompt.ts`), adapted from `~/.claude/voice-mode/RULES.md` and the shepherd skill:

- You are the Shepherd of Jordan's microbots. Lead with the answer. Protect his attention.
- **Your reply text is spoken aloud** and shown as a transcript. Write for the ear: 1–3 plain
  sentences, no markdown, no paths or URLs or hashes, round the numbers, say "two things: first…"
  not "1.". Anything longer — lists, tables, logs, code — goes on the stage with `show`.
- Decisions go to him as a yes/no question, one at a time, last.
- Act freely: read anything, run or pause a microbot, create or update tasks, show cards. Ask first:
  creating a microbot (use `propose_microbot`), anything outward-facing or destructive.
- Done is verified at the source: use `inspect_microbot` and `recent_events` before claiming state.
- Per call the prompt ends with the live summary: each microbot (id, status, schedule, last run
  summary), open tasks, last 10 events, open cards.

## Scheduling

`POST /api/tick`: for every microbot with `status === "idle"`, `schedule.every !== "manual"`, no run
in `running|waiting`, and (`nextRunAt` missing or `<= now`): `start(runMicrobot, [id])`, set
`nextRunAt = now + every`. Returns `{ started: string[] }`. In dev the page calls it every 60 s while
open (the fleet is alive while Mission Control is open — same model as the voice-mode stage page);
production wires a Vercel Cron to the same route. The header has a "run due now" button.

## Live state

`GET /api/events`: an SSE `ReadableStream`; on connect sends `{ type: "state", state }` (without
`shepherd`), then the same on every `store.watch` change (debounced 100 ms). Client hook
`useMissionState()` wraps `EventSource` and exposes `state`. The client speaks (when the speaker is on,
once per event id): `report` events with priority high, and `ask.opened` events.

## Voice

`POST /api/tts { text }` → OpenAI TTS (`OPENAI_API_KEY` is in the environment; the sidekick checks the
current model id, `gpt-4o-mini-tts` or `tts-1`, voice `alloy`-class) → `audio/mpeg`. Client
`lib/voice/speaker.ts`: a queue that plays one clip at a time, `hush()` clears it, and sending a
message to the Shepherd hushes (barge-in). The dock speaks each finished assistant reply when the
speaker is on. Mic: `webkitSpeechRecognition` push-to-talk when the browser has it; otherwise Jordan
dictates with Wispr Flow into the box — the input must be a plain textarea that works with dictation.

## Sandbox (`lib/sandbox/`)

```ts
interface Sandbox {
  runCommand(command: string, opts?: { cwd?: string; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>;
  readFile(path: string): Promise<string>;
  writeFile(path: string, content: string): Promise<void>;
}
```

`local.ts`: `child_process.spawn("sh", ["-lc", command])`, cwd `def.cwd ?? data/sandbox/<id>/` (created
on first use), 60 s default timeout, output capped. `index.ts`: `getSandbox(def)` chooses by
`SANDBOX_PROVIDER` (`local` default; `vercel` throws "not implemented — add @vercel/sandbox provider
here"). The interface mirrors Cody-2's provider-neutral `SandboxAPI` so the Vercel provider is a
one-file addition.

## Seeds (`lib/store/seed.ts`, applied when `data/state.json` is missing)

| id | every | tools | cwd | mission (summary) |
|---|---|---|---|---|
| `hello` | manual | report, ask_user | — | Ask Jordan whether to greet in English or French (ask_user), then report a one-line greeting in that language, priority low. The 30-second smoke test. |
| `pr-shepherd` | 1h | run_command, create_task, report, ask_user | `~/Agemo/agemo` | `gh pr list --author @me --state open --json number,title,url,isDraft,reviewDecision,statusCheckRollup`; for each PR check unresolved review threads (`gh api graphql` on `reviewThreads(first:50){nodes{isResolved}}`) and failing checks; one task per PR that needs Jordan (high if checks failing or changes requested); one report: how many PRs, how many need him. Priority high only if something needs him today. |
| `standup` | 6h | run_command, report | `~/Agemo/agemo` | What Jordan shipped in the last 24 h: `git log --author="$(git config user.name)" --since=24.hours --oneline` and `gh pr list --author @me --state merged --search "merged:>=$(date -v-1d +%F)"`; report 2–3 sentences, priority low. |

Mission texts are written out in full in `seed.ts` (the table is the summary).

## UI (`app/page.tsx` + `components/`)

Twelve-column grid on desktop; stacked on narrow screens.

- **Header**: wordmark `microbots`, fleet chips (`3 bots · 1 running · 2 need you`), speaker toggle,
  hush, "run due now".
- **Today** (cols 1–4, top): ranked attention items, max 7: tasks `waiting` (asks) first, then
  `inbox` high, then `report` events with priority high in the last 24 h, then medium. Each item:
  title, one-line why, source microbot, actions (the ask's options → `/api/answer`; "done" for tasks).
- **Stage** (cols 1–4, below Today): cards newest first. Proposal cards: accept / dismiss. Markdown
  cards: `react-markdown` (no raw HTML). Table cards: plain table.
- **Microbots board** (cols 5–9, top): columns idle · running · needs you · paused. Derived: running =
  a run in `running`; needs you = a run in `waiting` or an open task from it with priority high;
  paused = status paused or latest run failed. Card: name, mission first sentence, last run (relative
  time + summary), next run, run count, "run now" (→ `POST /api/microbots/:id/run`), pause/resume.
- **Tasks board** (cols 5–9, bottom): inbox · doing · waiting on you · done. Card: title, priority
  tint, source microbot, buttons to move status (`PATCH /api/tasks/:id`). No drag-and-drop in the POC.
- **Feed** (cols 10–12): events newest first, kind chip, relative time, click to expand `detail`; run
  events have "steps" → drawer from `GET /api/runs/:id` (steps with short name, status, duration — the
  World is the observability store).
- **Shepherd dock** (bottom, full width): last assistant reply large, tool-activity chips ("looked at
  pr-shepherd", "showed a table"), expandable full transcript, textarea (Enter sends, Shift+Enter
  newline), mic, send, "thinking" state.

Aesthetic: dark default, one accent (indigo `#6d7cff`-class), soft fills, hairline borders at 8–10%
white, rounded 12 px, generous spacing, lowercase sentence-case copy, no emojis, system font stack +
mono for ids and commands. Tailwind v4 tokens in `app/globals.css`. Light theme is a follow-up, not the
POC.

`NEXT_PUBLIC_MOCK=1`: the page renders from a fixture state (`lib/store/fixture.ts`) and the dock echoes
— so the UI can be iterated without keys or workflows.

## Repo layout

```
microbots-v2/
  DESIGN.md  README.md  AGENTS.md  .env.example  package.json  next.config.ts  tsconfig.json  vitest.config.ts
  app/  layout.tsx  page.tsx  globals.css
        api/shepherd/route.ts  api/shepherd/history/route.ts  api/events/route.ts  api/state/route.ts
        api/tick/route.ts  api/answer/route.ts  api/tts/route.ts
        api/microbots/[id]/route.ts  api/microbots/[id]/run/route.ts  api/tasks/[id]/route.ts
        api/cards/[id]/route.ts  api/runs/[id]/route.ts
  components/  header.tsx today.tsx stage.tsx microbot-board.tsx task-board.tsx feed.tsx run-drawer.tsx shepherd-dock.tsx
               ui/ (chip, card, button — small, local)
  lib/  store/{types,store,json-file,seed,fixture,rank}.ts
        shepherd/{agent,prompt,tools.ts,tools/*.ts}
        microbots/{prompt,hooks,tools/*.ts}
        sandbox/{types,local,index}.ts
        voice/{speaker.ts,use-mic.ts}
        model.ts   (gateway model ids in one place)
        time.ts    (parse "15m" etc., relative time)
  workflows/microbot.ts
  data/            gitignored (state.json, sandbox/)
  .workflow-data/  gitignored (local World)
  tests/           vitest: store, rank, tick selection, shepherd tools with a fake store, local sandbox, seed validity
  docs/screens/    screenshots from the verification run
```

## Stack and versions (match the agemo monorepo `sites/` catalog)

`next` 16.x, `react` 19, `ai` 7.0.141, `@ai-sdk/react` (matching `ai`), `workflow` 5.1.0 (+ `workflow/next`
`withWorkflow`), `@ai-sdk/workflow` 2.0.65, `zod` 4.x, `tailwindcss` 4, `react-markdown`, `vitest`.
Models through the Vercel AI Gateway (`AI_GATEWAY_API_KEY`): Shepherd on the newest Claude Sonnet,
microbots on the newest Claude Haiku — ids fetched from `https://ai-gateway.vercel.sh/v1/models` at
build time, kept in `lib/model.ts`. OpenAI TTS via `OPENAI_API_KEY`.

## Verification — done means

1. `pnpm check-types`, `pnpm lint`, `pnpm test` green.
2. `pnpm dev`; `/` renders the seeded fleet; `POST /api/microbots/hello/run` → a task appears in
   "waiting on you" and in Today with two options → clicking one resumes the workflow → a `report`
   event lands in the feed and `hello`'s card shows the summary; `npx workflow inspect runs` lists the
   run as completed.
3. `POST /api/microbots/pr-shepherd/run` → finishes with a report and tasks (or an honest failure
   report if `gh` is not authenticated).
4. Shepherd: "what needs me today?" → `list_microbots`/`recent_events` calls → a 1–3 sentence reply;
   "run the standup bot now" → a run starts; "show me the last runs as a table" → a table card.
5. `POST /api/tts` returns `audio/mpeg`; the dock plays the reply when the speaker is on.
6. Screenshots of the page at 1440×900 (seeded, after the hello round trip) in `docs/screens/`.

## Extensions (named, not built)

Vercel Sandbox provider · code-defined microbots (Cody-2 `graph.json` + codegen) · Postgres store ·
Composio tools for microbots · light theme · drag-and-drop boards · Slack delivery of `say` lines ·
a resumable Shepherd stream (Cody-2's `TurnStreams`) · auth.

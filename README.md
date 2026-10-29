# microbots v2

Mission Control for your agents. You talk to one Shepherd (voice or text); it watches a fleet of
microbots — agents on a schedule, built as durable workflows — bubbles up what needs you, and shows
the state of play on one calm screen. See `DESIGN.md` for the contract.

## Run it

```bash
pnpm install
pnpm dev          # http://localhost:3000
```

Environment (`.env.local`, see `.env.example`):

| var | purpose |
|---|---|
| `AI_GATEWAY_API_KEY` | models resolve as `provider/model` through the Vercel AI Gateway |
| `OPENAI_API_KEY` | `/api/tts` |
| `SANDBOX_PROVIDER` | `local` (default); `vercel` is a stub extension point |
| `NEXT_PUBLIC_MOCK=1` | render the page from `lib/store/fixture.ts` — no keys, no workflows |

`pnpm dev` with no keys still renders the seeded fleet; runs will fail honestly in the feed.
With `NEXT_PUBLIC_MOCK=1` the dock echoes instead of calling the Shepherd.

## The three seeds

| id | every | what it does |
|---|---|---|
| `hello` | manual | asks you English or French, greets you — the 30-second smoke test |
| `pr-shepherd` | 1h | `gh`-driven watch of your open PRs; one task per PR that needs you |
| `standup` | 6h | what you shipped in the last 24 h |

## Add a microbot

Two ways:

1. Ask the Shepherd — it calls `propose_microbot`, a card lands on the stage, you accept it.
2. Edit `lib/store/seed.ts` (only applies when `data/state.json` does not exist) or POST nothing —
   a microbot is just a row: mission + schedule + tool allowlist (`run_command`, `web_fetch`,
   `create_task`, `report`, `ask_user`). One generic workflow (`workflows/microbot.ts`) runs any of them.

## Verify

```bash
pnpm check-types && pnpm lint && pnpm test
pnpm dev
curl -X POST localhost:3000/api/microbots/hello/run   # then watch /api/state → answer the ask via POST /api/answer
npx workflow inspect runs                            # the durable run in the local World (.workflow-data/)
npx workflow web                                     # run/step inspector UI
```

State lives in `data/state.json` (gitignored). The local World lives in `.workflow-data/` (gitignored).
Screenshots from the verification run are in `docs/screens/`.

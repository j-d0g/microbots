# README validation — round 2

## Verdict

PASS — `web/README.md` carried me end-to-end through both scenarios with no source-diving and no guessing about microbots-specific concepts; the only friction left is a minor TypeScript-config side-effect of the `NEXT_DIST_DIR=.next-alt` workaround that the README itself recommends.

## Scenario 1 — mock agent

1. [README] Read `web/README.md` top-to-bottom before touching anything.
2. [README] `cd web/` (implied by the README's working directory and the `cp .env.example` path).
3. [README] `cp .env.example .env.local`. Inspected the resulting file: `NEXT_PUBLIC_MOCK_AGENT=true` is the default, so no edits needed for Scenario 1.
4. [README] `npm install` — `up to date, audited 115 packages in 532ms`. (`node_modules/` already populated; no-op.)
5. [README] `npm run dev` →
   ```
   Error: listen EADDRINUSE: address already in use :::3000
   ```
   [ERROR] Anticipated by the README's "Port conflicts" subsection.
6. [README] Killed my own attempt and re-ran with the README's recommended override: `npx next dev --port 3002`. Got the second documented error:
   ```
   ⨯ Another next dev server is already running.
   - Local: http://localhost:3001
   - PID:   33459
   - Dir:   /Users/jordantran/.../web
   ```
   [ERROR] Also explicitly anticipated. README gives two escapes; per task rules I cannot kill the holder, so I went with option 2.
7. [README] `NEXT_DIST_DIR=.next-alt npx next dev --port 3002`.
   ```
   ▲ Next.js 16.2.4 (Turbopack)
   - Local: http://localhost:3002
   ✓ Ready in 238ms
   ```
   Server bound. Got an informational message that Next.js auto-edited my `tsconfig.json` to add `.next-alt/types/**/*.ts` includes.
8. [README] Smoke test, page render:
   ```
   $ curl -s -o /dev/null -w "GET / -> %{http_code}\n" http://localhost:3002
   GET / -> 200
   ```
9. [README] Smoke test, agent route (mock mode):
   ```
   HTTP/1.1 503 Service Unavailable
   x-agent-fallback: local
   {"error":"missing OPENROUTER_API_KEY","fallback":"local"}
   ```
   The README explicitly notes mock-mode short-circuits on the client and the server-side route legitimately 503s when no key is set, so this is the expected reading for Scenario 1.

**Final state for Scenario 1:** server bound on port 3002, `GET /` → 200, agent route correctly reports the local-fallback path while in mock mode.

## Scenario 2 — real agent

1. [README] Followed README §"Mock vs real agent" step 1.3 first: validated the OpenRouter key BEFORE pasting it.
   ```
   $ curl -s -H "Authorization: Bearer $KEY" https://openrouter.ai/api/v1/models | head -c 200
   {"data":[{"id":"openai/gpt-5.5-pro", ...
   ```
   JSON, not 401 — key is good.
   - [INFER, very minor] The task supplied the key path; the README points to `https://openrouter.ai/keys`. As instructed I treated the file's key as "my key" — no README change needed for that.
2. [README] Edited `web/.env.local`:
   - `OPENROUTER_API_KEY=sk-or-v1-...`
   - `NEXT_PUBLIC_MOCK_AGENT=false`
3. [README] Killed the Scenario 1 dev server (`.env.local` is only read on boot — README explicitly says so).
4. [README] Re-ran with the same `NEXT_DIST_DIR=.next-alt npx next dev --port 3002` invocation. `Ready in 244ms`, `Environments: .env.local` confirmed.
5. [README] Smoke test, page render: `GET / -> 200`.
6. [README] Smoke test, agent route — the README's own "Smoke test" subsection gave me the *exact* command and the *exact* header-reading recipe:
   ```
   HTTP/1.1 200 OK
   content-type: text/event-stream
   x-agent-model: google/gemini-2.5-flash-lite
   ```
   No `x-agent-fallback` header. The SSE body streamed back real agent output (`reply.start`, `reply.chunk` events, e.g. `"set"` / `" your user id in settings first."`). That is unambiguously the real OpenRouter path, not mock and not local-fallback.

**Final state for Scenario 2:** server bound on port 3002, `GET /` → 200, agent route 200 with `x-agent-model: google/gemini-2.5-flash-lite` and *no* `x-agent-fallback: local`.

The README's "Smoke test" subsection gave me **everything** I needed to verify real-vs-mock — the curl invocation, the two header names to look at, what each one means, and what to do when the fallback header shows up. Zero source diving required for verification.

## Friction points

### 1. `NEXT_DIST_DIR=.next-alt` mutates tracked tsconfig files
- **WHERE:** README §"Port conflicts and dev-server locks", the `NEXT_DIST_DIR=.next-alt` recipe.
- **WHAT:** Following that recipe successfully starts the second dev server, but as a side-effect Next.js auto-rewrites two tracked files in the working tree:
  - `web/tsconfig.json` — appends `.next-alt/types/**/*.ts` and `.next-alt/dev/types/**/*.ts` to `include`.
  - `web/next-env.d.ts` — *replaces* `import "./.next/dev/types/routes.d.ts"` with `import "./.next-alt/dev/types/routes.d.ts"` (clobbering the original include for whoever's running on `.next`).
  - `web/tsconfig.tsbuildinfo` — incremental build cache also touched.
  After my run, `git status web/` shows three modified files I didn't intend to modify, plus an untracked `.next-alt/` directory.
- **HOW resolved:** Left as-is — they're auto-regenerated artifacts. A teammate restarting their own server on `.next` will reset `next-env.d.ts` back. Worth flagging because a fresh contributor following the README will see surprising `git status` output and may second-guess themselves.
- **SUGGESTED fix:** Add a one-liner under the `NEXT_DIST_DIR=.next-alt` block, e.g.:
  > Heads up: Next.js will append `.next-alt/types/**/*.ts` to `tsconfig.json` and rewrite the `next-env.d.ts` import. Both are auto-managed; revert the diffs before committing, or just leave them — they'll be rewritten back the next time someone runs against the default `.next` dir.

### 2. `npm run dev` script ignores `--port`
- **WHERE:** README §"Run", the `npm run dev` line, vs §"Port conflicts" which says "pass `--port` with any free port".
- **WHAT:** `package.json`'s `dev` script is hardcoded to `next dev --port 3000` (I confirmed by looking at the failure stack — exit message says `next dev --port 3000`). So the natural-feeling `npm run dev -- --port 3002` would either silently pass through or be ignored. The README sidesteps this by switching to `npx next dev --port 3002` in the port-conflict section, but it doesn't explicitly tell you that `npm run dev` won't take a port. A reader who sees "pass `--port`" and tries `npm run dev -- --port 3002` first will be mildly confused.
- **HOW resolved:** I noticed that the README's port-conflict snippet uses `npx next dev` (not `npm run dev`) and just copied that verbatim. So the README *did* steer me right, just implicitly.
- **SUGGESTED fix:** One sentence in the port-conflict section: "Note: use `npx next dev --port …` (not `npm run dev …`) — the npm script hardcodes `--port 3000`."

### 3. Order of escape options under the lock error
- **WHERE:** README §"Parallel dev from the same `web/` dir", the bulleted "Either / Or" list.
- **WHAT:** The README lists `kill <pid>` *first* and `NEXT_DIST_DIR=.next-alt` *second*. In a multi-tenant worktree (or a sandbox like this one where killing other people's servers is forbidden), the second option is actually the safer default. This is a tiny editorial nit.
- **HOW resolved:** I read both, picked the second, no time lost.
- **SUGGESTED fix:** Optional — flip the order, or add a parenthetical "(use this if you don't own the holding process)".

Beyond those three, no friction. The README anticipated every error I hit, used the exact words I needed to ground my next move, and the smoke-test recipe was complete.

## What the README got right

- **Both error modes I hit were named, in order, with their fix.** The `EADDRINUSE` and the `Another next dev server is already running` diagnostics on the README page were word-for-word what Next.js printed. That alone makes the README worth its weight.
- **Mock-vs-real is explicit.** The `.env.example` defaults to mock so a brand-new clone "just works"; switching to real requires a clearly-numbered four-step list including the easy-to-miss "you must restart the dev server" step.
- **The OpenRouter key validation step (`curl ... /api/v1/models | head`) before pasting** is small but excellent — it splits "is my key valid?" from "is my dev server wired?" so the smoke test that follows can only fail for one reason at a time.
- **The smoke-test subsection is self-contained and definitive for real-vs-mock.** Two response headers, with their exact expected values and what each non-match means. I never needed to read `lib/agent-router.ts` or `app/api/agent/orchestrate/route.ts`.
- **`NEXT_DIST_DIR` escape hatch is genuinely useful** — it let me coexist with two pre-existing dev servers that I wasn't allowed to touch, which is exactly the situation the README claims it solves.

## Final state

- **Killed:** the one dev server I started (`NEXT_DIST_DIR=.next-alt npx next dev --port 3002`). Confirmed with `curl http://localhost:3002` → no response.
- **Left running, untouched:** the pre-existing dev servers on 3000 and 3001 (re-confirmed both return 200 after my run).
- **Worktree cleanliness:** `git status web/` shows
  - `M web/next-env.d.ts`
  - `M web/tsconfig.json`
  - `M web/tsconfig.tsbuildinfo`
  - `?? web/.next-alt/`
  - `?? web/.env.local` (gitignored, expected)
  - `?? web/tests/parallel-runs-2026-04-26/README-validation/report-round2.md` (this file)

  All four `M`/`??` items in the first list are direct consequences of following the README's `NEXT_DIST_DIR=.next-alt` recipe verbatim — see Friction Point #1.

## Comparison to round 1 (read AFTER writing everything above)

(Reading round 1's report now.)

Round 1's six numbered friction points, in their original order:

| # | Round 1 friction | Round 2 status | Justification |
|---|------------------|----------------|---------------|
| 1 | **Hard blocker: Next.js 16 dev-lock when a sibling dev server already runs in `web/`** — README didn't mention `.next/dev/lock`, required round-1 contributor to source-dive `node_modules/next/.../setup-dev-bundler.js` and patch `next.config.ts` to add a `NEXT_DIST_DIR` override. | FIXED | The new §"Parallel dev from the same `web/` dir" names the exact "Another next dev server is already running" error, gives both escape hatches (`kill <pid>` *and* `NEXT_DIST_DIR=.next-alt`), and confirms `next.config.ts` already reads `NEXT_DIST_DIR`. I hit the error and was one scroll away from the fix. Zero source-diving needed this round. (Residual: see my Friction #1 — the tsconfig auto-mutation side-effect of `.next-alt` is worth a one-line warning.) |
| 2 | **Port-conflicts example is a single hop, not a recipe** — round 1 only had `--port 3001` and had to extrapolate. | FIXED | README now reads `npx next dev --port 3002   # any free port works; 3001 is also commonly taken`. Generalizes correctly and even nudges away from 3001. |
| 3 | **OpenRouter key acquisition is a one-liner** — round 1 wanted explicit "go to /keys, create, verify before pasting". | FIXED | README now lays out exactly that: sign in at openrouter.ai, open `/keys`, create with default scope, then `curl -H "Authorization: Bearer $KEY" https://openrouter.ai/api/v1/models | head` to verify before pasting. I used the verify step verbatim and it caught a useful split between "is my key good" vs "is my server wired". |
| 4 | **`.env.example` → `.env.local` copy doesn't mention gitignore status** — round 1 wanted a one-liner about secrets. | FIXED | README now says "(`.env.local` is gitignored — treat it as your secrets file.)" — almost verbatim what round 1 suggested. |
| 5 | **"Restart `npm run dev`" assumes a foreground terminal model** — round 1 wanted the stop step named. | FIXED | README now reads: "Stop the running dev server (`Ctrl-C` in the terminal that started it; or `kill <pid>` if you backgrounded it) and run `npm run dev` again — `.env.local` is only read on boot." Covers both the foreground and backgrounded cases. |
| 6 | **Verification step is missing** — round 1 had to be told by the task brief what to curl; the README itself didn't document the `x-agent-model` / `x-agent-fallback` headers. | FIXED | A whole new §"Smoke test" subsection now exists with the page-render curl, the agent-route curl, and explicit interpretations of both response headers (including what `503 + x-agent-fallback: local` means and what to check). This is the strongest single improvement; I never had to leave the README to confirm Scenario 2 was real-not-mock. |

**Net:** all six round-1 friction points read as FIXED. Three new, much smaller friction points surfaced this round (see "Friction points" above); none blocked completion, and only my new Friction #1 (the `.next-alt` tsconfig side-effect) is worth a README edit. The README has materially improved between rounds.

# p4 — Composio Integrations Room: audit → polish → verify

**Branch:** `feat/composio-integrations` (worktree at `.worktrees/composio-integrations-feat/`)
**Owner:** team-lead (Jordan / parent agent)
**Bar for done:** `feat: composio integrations room polish + tests` PR-ready, all tests green, playwright smoke recorded, no leftover work.

## Context (read once, then act)

The user (Jordan) said: *"composio integrations I have no idea how to set up in the app. I just want to set it up with gmail but have options for slack etc. the same way codewords does with the icons and oauth."*

**Initial assumption** (now superseded): port the `IntegrationsRoom` from CodeWords because it's missing.

**Reality on `feat/composio-integrations`** (verified by reading source 2026-04-26):
- Backend Composio API: complete — `app/routes/api_composio.py` (4 endpoints).
- Frontend client: complete — `web/lib/api/backend.ts` exports `getToolkits / connectToolkit / connectToolkitKey / getConnections / BASE_URL / BackendError`.
- OAuth callback: complete — `web/app/oauth/return/page.tsx` (postMessage + popup-close).
- Store: `connections` slice + `setConnections` (line 279/471 of `web/lib/store.ts`); `WindowKind: "integrations" | "integration_detail" | "composio_connect"` declared; `MIN_SIZES` set; `composioOk` health field.
- Window registry: all three kinds entered in `web/components/stage/window-registry.ts`, `StageDesktop.tsx`, `SidelinePanel.tsx`, `ModalStack.tsx`, `web/components/stage/window-labels.ts`.
- Components shipped:
  - `web/components/windows/ComposioConnectWindow.tsx` (431 lines) — list of toolkits, OAuth + API-key flows, polling, status badges. **Uses emoji icons, not brand PNGs.**
  - `web/components/windows/IntegrationsWindow.tsx` (120 lines) — reads `/api/kg/integrations`.
  - `web/components/windows/IntegrationDetailWindow.tsx` (198 lines).
  - `web/components/stage/sideline/IntegrationsSideline.tsx` (100 lines) — sidebar w/ "connect" button → opens `composio_connect`.
- Agent window-tools: `web/lib/agent/window-tools/integrations.ts`, `integration-detail.ts` (already in `index.ts`).

**Therefore:** the work is **not** a build. It's:
1. **Audit** what *actually* happens when Jordan tries to set up Gmail in the live app. Where's the friction? Why doesn't he know how?
2. **Polish** the gaps the audit finds — likely brand icons, discoverability of the connect window, possibly an OAuth-flow bug, possibly missing entry on a fresh canvas.
3. **Test** — vitest unit + a playwright E2E (mocked Composio backend) + screenshot regression.
4. **Verify** — run dev server, drive playwright real interactions, adversarial review.

## Non-goals

- **Don't replace what works.** `ComposioConnectWindow` does the right thing functionally. Surgical changes only.
- **No multi-account / labeled accounts** (CodeWords' `AddAccountModal` pattern). Out of scope unless audit shows it's load-bearing for the demo.
- **No KG integration changes.** `IntegrationsWindow` reads from the KG; we don't touch its data path.
- **No backend changes** unless audit shows a route is broken. `api_composio.py` is presumed correct.
- **No agent prompt / system-prompt edits.** Frontend-only.

## Working environment (every team member must read)

- **Repo root inside worktree:** `/Users/jordantran/Agemo/microbots/.worktrees/composio-integrations-feat`
- **Dev server:** `cd web && npm run dev` → `http://localhost:3000`
- **Tests:**
  - Unit (vitest): `cd web && npm test` — tests at `web/tests/unit/*.test.ts`
  - Playwright config: `web/playwright.config.ts`, `testDir: ./tests`, baseURL `http://localhost:3000`. Existing patterns: `web/tests/*.mjs` for smoke; new `.spec.ts` for full E2E.
  - Run all: `cd web && npm test && npx playwright test`
- **Backend live URL:** `https://app-bf31.onrender.com` (production). For E2E, **mock the backend** (intercept `fetch` to `/api/composio/*`) — do NOT hit prod.
- **Conventions:** Tailwind 4 beta + Zustand + monospace + design tokens (`text-ink-90`, `border-rule`, `bg-paper-2`, etc.) — match `SettingsRoom.tsx`/`ComposioConnectWindow.tsx` style.
- **Commit hygiene:** small commits per logical change. PR-ready by end. Branch = `feat/composio-integrations`.

## Phase 1 — Audit (owner: ci-auditor)

Output: `agent/scratchpad/p4-composio-integrations/notes/AUDIT.md`. Required.

Steps the auditor must execute (and document evidence for each):

1. **Run the dev server in worktree.** `cd web && npm install && npm run dev`. Confirm it boots on :3000. If not, document the failure mode and stop — escalate before continuing.
2. **Open the app in headless playwright** (`npx playwright codegen http://localhost:3000` or a one-off `.mjs` script). Take a fullpage screenshot of the landing state. Save to `notes/screenshots/01-landing.png`.
3. **From the landing state, can a user discover how to connect Gmail?** Document the click path. If the user has to know a hidden command, that's the gap.
4. **Try opening `composio_connect` via every plausible entry point:**
   - Is there a button on the canvas? If not, that's gap #1.
   - Does `IntegrationsSideline` show? When? (it requires the integrations window to be open or pinned).
   - Does the agent's spotlight/CommandBar route to it?
   - Document each path that works and each that doesn't.
5. **Inspect the icons in `ComposioConnectWindow`.** Confirm they are emoji. Compare to CodeWords' `IntegrationCard.tsx` brand-icon pattern (`/integrations/gmail.png` etc.). Decide: replace with brand PNG/SVG or keep emoji?
6. **Walk through the OAuth flow with Composio mocked** (don't hit real Composio):
   - Mock `POST /api/composio/connect` → return `{redirect_url: 'http://localhost:3000/oauth/return?status=success', connection_id: 'ca_test', status: 'INITIATED'}`.
   - Click Connect on Gmail. Does popup open? Does `oauth/return` postMessage land? Does `pollConnections` run? Does the badge flip to ACTIVE?
   - Document each step's behaviour and any defects.
7. **Check the `user_id` empty state.** Without `user_id` set, what does the user see? Is the path to `settings → set user_id → return to integrations` clear?
8. **Run existing tests:** `npm test` and `npx playwright test`. Document pass/fail counts. Don't fix broken pre-existing tests — note them.
9. **Output `AUDIT.md`** with sections:
   - Reproduction environment (commits, branch, dev URL)
   - Discoverability findings (with screenshots)
   - OAuth-flow trace (with timing + screenshots at each step)
   - Icon decision (emoji vs brand assets) with rationale
   - Defect list, ranked by severity (blocks-demo / annoying / cosmetic)
   - List of polish tasks for `ci-builder` (concrete file:line edits)
   - Open questions (anything you couldn't decide)

**Anti-rabbit-hole:** Read no more than the components in the "Reality" section above plus immediate dependencies. Do NOT redesign the architecture. Do NOT touch the backend. **If you find a real bug, document it; do not fix it (that's ci-builder's job).**

## Phase 2 — Polish (owner: ci-builder)

Input: `AUDIT.md` from Phase 1. **Don't start until that file exists and the parent has reviewed it.**

Likely tasks (definitive list comes from audit):

- Add brand-icon assets at `web/public/integrations/{gmail,slack,github,linear,notion,perplexity}.{png|svg}`. Source from CodeWords (`/Users/jordantran/Agemo/agemo/sites/apps/codewords-ui/public/integrations/`) — these are licensed for that codebase; check Composio brand-asset licensing if redistributing matters. For local hackathon use, copying is fine.
- Replace `TOOLKIT_ICONS` emoji map in `ComposioConnectWindow.tsx` and `IntegrationsSideline.tsx` with `<Image>` components pointing to the new PNG/SVG.
- Add a discoverability surface — likely a "Connect integrations" button somewhere visible on the empty canvas, or a card in the spotlight CommandBar. Coordinate with the audit's recommendation.
- Tighten error states the audit flags.
- Match microbots' design tokens (no raw hex; only `--color-ds-*` style tokens).

**Bar:** `npm run typecheck` clean. `npm run lint` clean. No design-system regressions (compare screenshots to baseline).

## Phase 3 — Tests (owner: ci-tester, runs PARALLEL with the verifier where possible)

### Unit tests (vitest, `web/tests/unit/`)

Required new test files:

- `composio-connect-window.test.tsx` — render the component with mocked store, assert icon rendering, OAuth-button states (`not connected` / `connecting` / `active`), API-key form for `perplexityai`. Use React Testing Library if not already present (check `package.json` first; if missing, add `@testing-library/react` + `@testing-library/jest-dom`).
- `composio-flow.test.ts` — pure logic test: given a sequence of `setConnections([...])` calls, the derived `statusMap` and `activeCount` are correct.
- `oauth-callback.test.ts` — the callback page's postMessage logic: spies on `window.postMessage`, asserts payload shape `{kind: "composio-oauth", status: ...}`.

**Run:** `npm test -- composio` should pass green.

### E2E tests (playwright, `web/tests/e2e/composio.spec.ts` — new)

Note: `vitest.config.ts` excludes `tests/e2e/**`, so this directory is reserved for playwright. Playwright `testDir` is `./tests`, but follow the e2e convention.

Required scenarios (with `route.fulfill` mocking the backend):

1. **Empty state:** No `user_id` → opens composio_connect → sees "set a user_id in settings first" copy, no list.
2. **Set `user_id`:** Settings → save → composio_connect populates the list of toolkits.
3. **OAuth happy path:** Click Connect on Gmail → popup opens at the mocked redirect URL → page closes → sideline shows Gmail ACTIVE.
4. **OAuth failure path:** Mock backend returns 502 → user sees error banner with detail message.
5. **API-key path:** Open form for Perplexity → submit empty → required-field error → submit valid → status flips to ACTIVE.

**Run:** `npx playwright test composio.spec.ts` passes green.

### Smoke test (playwright `.mjs`, `web/tests/composio-smoke.mjs` — new)

A short "screenshot a real-looking session" script:
- Boot dev server (or assume already running).
- Navigate, set `user_id=demo_user`, open composio_connect, screenshot.
- Mock-Connect Gmail, screenshot the ACTIVE state.
- Output to `web/tests/composio-shots/{01-empty,02-list,03-connecting,04-active}.png`.

This is the demo-asset set. Used in screenshot regression.

## Phase 4 — Verify (owner: ci-verifier, sequential, last)

The verifier is the **gate** before this branch is considered done.

1. Pull all changes. Run:
   - `cd web && npm install`
   - `npm run typecheck` — must be green.
   - `npm run lint` — must be green.
   - `npm test` — every vitest test passes.
   - `npx playwright test` — every playwright test passes.
2. Run `npm run dev` and **physically** drive the integrations flow with playwright (not codegen — write a verification script that exits non-zero on failure). Report wall-clock time for the OAuth happy path; if >5s, flag as a UX concern.
3. **Adversarial review** — open every modified file and check:
   - Accessibility (`aria-*` on buttons, focus management on popup, keyboard nav)
   - Error boundaries (network failure, malformed responses, expired session)
   - Race conditions (double-clicking Connect, popup closed before postMessage)
   - Tailwind class consistency with rest of repo
   - No `console.log` left behind, no `// TODO`, no `any` casts.
4. **Commit, then push** the branch. Don't merge — leave for human approval.
5. Output: `agent/scratchpad/p4-composio-integrations/notes/VERIFY.md` — green/red checklist + screenshot diffs + perf note + reviewer notes.

## Definition of Done (must all be true)

- [ ] `AUDIT.md` exists and has been reviewed by parent
- [ ] All audit-flagged defects fixed in code
- [ ] Brand icons replace emoji (or audit explicitly justifies keeping emoji)
- [ ] `composio-connect-window.test.tsx` + `composio-flow.test.ts` + `oauth-callback.test.ts` exist and pass
- [ ] `web/tests/e2e/composio.spec.ts` exists with all 5 scenarios passing
- [ ] `composio-smoke.mjs` produces 4 screenshots committed under `web/tests/composio-shots/`
- [ ] `npm run typecheck` clean
- [ ] `npm run lint` clean
- [ ] `npm test` green
- [ ] `npx playwright test` green
- [ ] `VERIFY.md` exists, all boxes checked
- [ ] Branch `feat/composio-integrations` pushed to origin
- [ ] No work left for Jordan or another agent

## Out of scope (explicitly)

- Backend changes
- Multi-account labeling
- Workflow/skill UI tied to integrations
- Voice flow / Stage manager redesign
- Production deploy / env var changes
- Cleaning up unrelated TODOs in the repo

## File map (target end-state of the branch)

```
NEW   web/public/integrations/gmail.png            (or .svg)
NEW   web/public/integrations/slack.png
NEW   web/public/integrations/github.png
NEW   web/public/integrations/linear.png
NEW   web/public/integrations/notion.png
NEW   web/public/integrations/perplexity.png
EDIT  web/components/windows/ComposioConnectWindow.tsx   (icons, ?discoverability)
EDIT  web/components/stage/sideline/IntegrationsSideline.tsx  (icons)
EDIT  ... (other edits per audit findings)
NEW   web/tests/unit/composio-connect-window.test.tsx
NEW   web/tests/unit/composio-flow.test.ts
NEW   web/tests/unit/oauth-callback.test.ts
NEW   web/tests/e2e/composio.spec.ts
NEW   web/tests/composio-smoke.mjs
NEW   web/tests/composio-shots/{01..04}-*.png
NEW   agent/scratchpad/p4-composio-integrations/notes/AUDIT.md
NEW   agent/scratchpad/p4-composio-integrations/notes/VERIFY.md
```

# HARDENING — Composio Integrations Polish (Phase 5, ci-hardener)

**Date:** 2026-04-26
**Branch:** `feat/composio-integrations`
**Worktree:** `/Users/jordantran/Agemo/microbots/.worktrees/composio-integrations-feat`
**HEAD before:** `01c3131`
**HEAD after:** `416a4fe`
**Commits added by ci-hardener:** 1

## 1. New tests added

All in `web/tests/e2e/composio.spec.ts`. No new spec files (per spec).

| # | Scenario | File:line | What it locks down |
|---|---|---|---|
| 1 | renders Connect buttons even when backend omits auth_scheme | `web/tests/e2e/composio.spec.ts:347` | The deployed-backend regression — `{slug,name,auth_config_id}` only. Asserts 5 OAuth Connect buttons render (proving `normalizeToolkit` defaults `auth_scheme→OAUTH2`) and that perplexity is normalized to API_KEY but the API-key form is correctly suppressed when `expected_input_fields` is `[]`. |
| 2 | IntegrationsSideline shows brand icons + status dots when window pinned | `web/tests/e2e/composio.spec.ts:425` | Sideline rendering for `gmail=ACTIVE`, `slack=INITIATED`. Pins an `integrations` window then opens a second window so the stage-manager routes the pinned one to the left sideline (where the sideline component mounts). Asserts brand icons (`/integrations/*`) render at size 14 and the ACTIVE/INITIATED dots show via their `aria-label`. |

**Total e2e scenarios after this phase:** 8 (was 6 in VERIFY.md).

### Sideline-rendering note

`IntegrationsSideline` is mounted by `SidelinePanel` only when a window of kind `integrations` is on the sideline. Per `web/lib/stage-manager.ts:122-125`, the **active** window always goes to centre, even when pinned. Therefore the test (a) opens `integrations`, (b) pins it, (c) opens `settings` to displace it from active. Documented in the test comments.

## 2. Regression sweep results

Driver: `agent/scratchpad/p4-composio-integrations/notes/regression-driver.mjs` (one-off, not committed). Mocks `/api/composio/*`, `/api/health`, `/api/kg/**` so room mounts don't depend on a live backend; tracks per-step `console.error` and `pageerror` events; filters known-pre-existing noise (`skill_slug`, generic `Failed to load resource`, HMR/Fast-Refresh chatter).

Screenshots: `agent/scratchpad/p4-composio-integrations/notes/screenshots/regression-NN-NAME.png` (uncommitted, scratch artifacts).

| # | Hotkey | Room | Mounted | New errors | Verdict |
|---|---|---|---|---|---|
| 1 | Cmd+1 | graph | yes | 0 (filtered the known `skill_slug`) | OK |
| 2 | Cmd+2 | memories | yes | 0 | OK |
| 3 | Cmd+3 | workflows | yes | 0 | OK |
| 4 | Cmd+4 | skills | yes | 0 | OK |
| 5 | Cmd+5 | wiki | yes | 0 | OK |
| 6 | Cmd+6 | settings | yes | 0 | OK |
| 7 | Cmd+7 | composio_connect | yes | 0 | OK |
| 8 | `/` | command_bar | yes (11 buttons) | 0 | OK |

**Verdict:** No NEW regressions caused by the integrations branch. The pre-existing graph `skill_slug` cypher error is **out of scope** per spec — left untouched and noted.

## 3. Final pipeline state (workstream D)

| Check | Command | Result |
|---|---|---|
| Typecheck | `npm run typecheck` | **PASS** — `tsc --noEmit` clean |
| Vitest | `npm test` | **PASS** — 9 files / 156 tests / 1.51s |
| Playwright (composio scoped) | `FRONTEND_URL=http://localhost:3030 npx playwright test composio.spec.ts` | **PASS** — 8/8 in 12.8s |
| Smoke | `FRONTEND_URL=http://localhost:3030 node tests/composio-smoke.mjs` | **PASS** — 4 PNGs in `web/tests/composio-shots/` |
| Lint | `npm run lint` | **PASS** (typecheck + notice; ESLint flat-config still deferred per VERIFY §4) |

**`npx playwright test` (no scope):** the repo's `playwright.config.ts` has `testDir: ./tests`, which globs `tests/unit/*.test.ts` (vitest tests) into the playwright runner and they fail to import vitest. **This is pre-existing**, not caused by this phase — VERIFY.md ran scoped (`composio.spec.ts`) for the same reason. Out of scope to fix; flagged here for follow-up.

## 4. Branch state at end

```
HEAD: 416a4fe test(integrations): e2e for partial-backend payload + sideline state
HEAD~1: 01c3131 fix(integrations): normalize toolkit payload — backend may omit auth_scheme
…
origin/main: 1 commit behind divergence start
```

11 commits ahead of `origin/main` (was 10 before this phase).

Working tree at end of phase:
- `web/next-env.d.ts`, `web/package-lock.json` — auto-generated, left dirty per BUILDER.md and VERIFY §6.
- `agent/scratchpad/p4-composio-integrations/notes/regression-driver.mjs` and `screenshots/regression-*.png` — uncommitted scratch artifacts (per spec recommendation).
- `agent/scratchpad/p4-composio-integrations/notes/screenshots/walkthrough-*.png` — uncommitted (left from verifier's walkthrough; not this phase's work).
- `HARDENING.md` — committed in the same change as commit hygiene.

Branch **not pushed** (per anti-rabbit-hole rule).

## 5. Punts / explicit non-goals

| Punt | Reason |
|---|---|
| Pre-existing graph `skill_slug` cypher error | Out of scope per spec § Anti-rabbit-hole. Pre-existing on `origin/main`. Filed as known-pre-existing in regression driver's `KNOWN_PREEXISTING` allowlist. |
| Pre-existing `playwright.config.ts` testDir = `./tests` collides with vitest unit tests | Pre-existing; VERIFY phase already ran scoped to avoid it. Fixing requires a `testMatch: '**/*.spec.ts'` config change which is config churn outside this phase's bar; logged for follow-up. |
| ESLint flat-config wiring | Already deferred by VERIFY §4 (own ticket). |
| Double-click race on Connect (verifier F4) | Already deferred by VERIFY §3 (backend idempotency mitigates). |

## 6. Verdict

**Branch hardened, ready to push.**

- Two new e2e scenarios close the partial-payload gap and the sideline-state gap exposed by the live walkthrough.
- Regression sweep across all 7 Cmd+N rooms + CommandBar shows zero new errors caused by the integrations branch.
- Full pipeline green: typecheck, vitest (9/156), playwright (8/8), smoke, lint.
- One commit added: `416a4fe`.

## Links / artifacts

- New e2e file: `web/tests/e2e/composio.spec.ts:347` and `:425`
- Regression driver (scratch, not committed): `agent/scratchpad/p4-composio-integrations/notes/regression-driver.mjs`
- Regression screenshots (scratch, not committed): `agent/scratchpad/p4-composio-integrations/notes/screenshots/regression-{01..08}-*.png`
- HEAD commit: `416a4fe`

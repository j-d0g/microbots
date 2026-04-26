# TESTER — Composio Integrations Polish (Phase 3)

**Tester:** ci-tester
**Date:** 2026-04-25
**Branch:** `feat/composio-integrations`
**Worktree:** `/Users/jordantran/Agemo/microbots/.worktrees/composio-integrations-feat`
**HEAD before:** `ec71d52`
**HEAD after:** `8dd2843`

## Files created

Tests:
- `web/tests/unit/composio-icons.test.tsx`
- `web/tests/unit/composio-flow.test.ts`
- `web/tests/unit/composio-oauth-callback.test.ts`
- `web/tests/e2e/composio.spec.ts`
- `web/tests/composio-smoke.mjs`
- `web/tests/composio-shots/01-list.png`
- `web/tests/composio-shots/02-connecting.png`
- `web/tests/composio-shots/03-active.png`
- `web/tests/composio-shots/04-keyform.png`

## Source-code edits required for testability

- **`web/app/oauth/return/page.tsx`** — extracted `notifyOpener(status)` as a
  named export. The `useEffect` that previously inlined the postMessage
  call now calls `notifyOpener(s)`. Page behaviour is unchanged. This
  was the minimum surface needed to unit-test the `composio-oauth`
  postMessage contract without mounting the React component (no jsdom
  is installed in this repo, so `renderToStaticMarkup` is the only DOM
  renderer available, and `useEffect` doesn't fire in static markup).

No other source files were modified.

## Commits (3)

| SHA | Title |
|---|---|
| `b02e26b` | test(integrations): unit tests for ToolkitIcon, flow logic, OAuth callback |
| `d836beb` | test(integrations): e2e composio.spec.ts — 6 scenarios |
| `8dd2843` | test(integrations): smoke screenshots for demo |

## Final test results

### vitest

```
Test Files  8 passed (8)
     Tests  150 passed (150)
  Duration  1.64s
```

Of those, the three new files contribute:
- `composio-icons.test.tsx` — 10 tests
- `composio-flow.test.ts` — 8 tests
- `composio-oauth-callback.test.ts` — 5 tests

Baseline before this work was 5 files / 127 tests; the +23 tests align
with the three new files (10 + 8 + 5).

### playwright

```
Running 6 tests using 1 worker
  6 passed (13.1s)
```

All scenarios from Phase-3 brief A pass:
1. empty user_id → "open settings" CTA (audit D3) ✓
2. populated list → all 6 toolkits with brand /integrations/ images (C1) ✓
3. OAuth happy path with INITIATED→ACTIVE race (audit D2) ✓
4. OAuth failure → error banner visible above KgShell (audit D4) ✓
5. API-key path (Perplexity) — required → submit → ACTIVE ✓
6. CommandBar "connect integrations" suggestion opens window (audit D1) ✓

Run command: `FRONTEND_URL=http://localhost:3030 npx playwright test composio.spec.ts`

### smoke

```
[smoke] shot 01-list.png
[smoke] shot 02-connecting.png
[smoke] shot 03-active.png
[smoke] shot 04-keyform.png
[smoke] ok — 4 screenshots
```

Run command: `FRONTEND_URL=http://localhost:3030 node tests/composio-smoke.mjs`

Output dir: `web/tests/composio-shots/` (4 PNGs, 53–58 KB each).

### typecheck

`npm run typecheck` clean.

## Notes / non-trivial decisions

- **No new test deps added.** `package.json` does not include
  `@testing-library/react` or `jsdom` / `happy-dom`, and the brief said
  not to add deps unless absolutely necessary. The icons test uses
  `react-dom/server`'s `renderToStaticMarkup` to render the component
  to HTML and asserts on the markup. This loses interactive testing
  (no `onError` simulation for the broken-image fallback) but does
  cover both branches of `ICON_SOURCES[slug]` resolution and the
  letter-chip fallback path for unknown slugs. The verifier may want
  to add `@testing-library/react` later for richer interaction tests
  but it is not required for the current acceptance criteria.

- **`next/image` is mocked** in the icons test so the rendered markup
  is a plain `<img>` (Next's component otherwise tries to call into
  the App Router runtime in node env and breaks).

- **E2E uses `centre-composio_connect`** testid, not
  `window-composio_connect`. The brief's REFERENCE.md mentioned
  `WindowFrame` (which renders `data-testid="window-${kind}"`), but
  in `windowed` uiMode the StageDesktop wraps each window in
  `CentreFrame`, which is the testid that actually appears. Verified
  via `web/components/stage/CentreFrame.tsx:116`.

- **E2E spec requires the dev server to run from inside this
  worktree.** When I first ran the spec the dev server on :3000 was
  serving the OLD `microbots/web/` (parent repo, not the worktree)
  and the new "open settings →" empty-state button was missing. After
  starting `npm run dev -- --port 3030` from
  `.worktrees/composio-integrations-feat/web/`, all 6 scenarios
  passed. The spec defaults to `:3030` for this reason; pass
  `FRONTEND_URL=http://localhost:3000` to override if you've set up
  the worktree on :3000. The spec also `test.skip`s with a clear
  message when no server is reachable (matches the existing
  `integration-pipeline.spec.ts` pattern), so it doesn't fail in CI
  contexts where a dev server isn't running.

- **OAuth happy-path race test**: the spec arms a `setTimeout(...,
  1000)` that flips the mocked `connections` endpoint from INITIATED
  to ACTIVE one second AFTER the postMessage lands. Without the
  audit-D2 fix (follow-up polls), the row would stay stuck at
  "connecting…". With the fix, polls keep firing and the row
  transitions to ACTIVE within ~3.5s — the assertion's 6s timeout
  comfortably absorbs that.

- **"active" vs "connected" label**: For OAuth rows the
  `<OAuthButton>` shows "active" when status===ACTIVE; for API-key
  rows there's no OAuthButton, only the badge label, which is
  "connected" per `STATUS_LABELS`. The API-key test asserts
  `/^connected$/i`, the OAuth test asserts `/^active$/i`.

- **`npm run lint` is broken** at the script level (pre-existing,
  flagged in BUILDER.md — Next 16 dropped `next lint`). Not run by
  this phase per anti-rabbit-hole rules; verifier owns it.

## Anything punted

- **No interactive `onError` test for `<ToolkitIcon>`.** The `errored`
  branch would require a DOM with image-load lifecycle, which means
  jsdom + (ideally) @testing-library/react. Not added to keep the
  test surface minimal and follow the no-new-deps rule. The fallback
  for an unknown-slug path is fully covered (which is the same
  branch — `errored || !src`); only the runtime-image-failure entry
  to that branch is not exercised.

- **No `composio-connect-window.test.tsx`** as named in SPEC §3 unit
  tests. The brief's TESTER reframing (top of this prompt) replaced
  it with `composio-flow.test.ts` and `composio-icons.test.tsx`. The
  full-component rendering test would require @testing-library/react
  + jsdom; deferred to a follow-up if the verifier deems it needed.
  Functional coverage of the same store-driven logic is in
  `composio-flow.test.ts`, and the icon path is in
  `composio-icons.test.tsx`.

## Blockers preventing ci-verifier from finalizing

None. All three deliverables (vitest unit, playwright e2e, smoke
screenshots) are green and committed. Branch is 7 commits ahead of
`origin/main`; verifier owns the push.

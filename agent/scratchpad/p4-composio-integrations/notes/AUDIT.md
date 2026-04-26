# AUDIT — Composio Integrations Room (Phase 1)

**Auditor:** ci-auditor
**Date:** 2026-04-25 15:48–15:52 local
**Branch:** `feat/composio-integrations`
**Worktree:** `/Users/jordantran/Agemo/microbots/.worktrees/composio-integrations-feat`
**HEAD:** `49b68929f34c712b737ba38bf48f0c720ae782e7`

---

## TL;DR

The component layer is well-built and functions end-to-end against mocked Composio.
But a fresh user **cannot find** the connect window from the canvas — there is **no entry point** other than (a) opening the `integrations` window first then clicking a tiny "connect" chip in its sideline, or (b) asking the agent. Onboarding never mentions it. `Cmd+1..6` shortcuts list does not include it. Floating dock has no surface for it. The CommandBar's static suggestions don't surface it.

Top three defects:

1. **`composio_connect` is undiscoverable on the empty canvas.** Blocks demo. Fix: add a prominent CTA on the Graph empty-state and/or the FloatingDock; also extend `Cmd+0` (or `Cmd+7`) shortcut and the CommandBar suggestions list. (graph empty-state currently routes to *settings*, not integrations.)
2. **Polling halts before the connection flips ACTIVE in the OAuth happy path.** Annoying. The fast-poll interval in `ComposioConnectWindow.tsx:124-128` only runs while `connectingSlug` is set; the postMessage handler (line 130-141) clears `connectingSlug` *and* fires a single immediate `pollConnections()`. If Composio hasn't yet flipped the connection to `ACTIVE` server-side at the moment of the postMessage (typical race — OAuth callback returns, server still processing), the badge stays at `INITIATED` and there is no further poll until the user manually clicks `refresh` or the slow store-bridge poll kicks in. Reproduced live.
3. **Emoji icons (`🔷 ⚙️ ✉️ 📋 📝 🔍`) clash with the rest of the UI.** Cosmetic but high-impact for a demo. Replace with brand PNG/SVGs from CodeWords (per REFERENCE.md).

## 1. Reproduction environment

- Repo root: `/Users/jordantran/Agemo/microbots/.worktrees/composio-integrations-feat`
- Branch: `feat/composio-integrations`
- HEAD: `49b68929f34c712b737ba38bf48f0c720ae782e7`
- Working tree: clean except `agent/scratchpad/p4-composio-integrations/`
- Node: `v25.8.1`
- npm: `11.11.0`
- `cd web && npm install` → completed clean (29 funding asks, 0 vulns).
- `npm run dev` on port 3000 errored `EADDRINUSE` (port held by another local Next dev). Re-ran on `:3030`:
  ```
  ▲ Next.js 16.2.4 (Turbopack)
  - Local:   http://localhost:3030
  ✓ Ready in 234ms
  ```
  Booted at **15:48:36 local**. Screenshot `screenshots/01-landing.png`.
- `npm test` (vitest): **5 files, 127 tests passed** in 2.08s. Pre-existing baseline is green; nothing new is broken.
- Playwright not run via `playwright test` (no spec yet — that is Phase 3 work). Used `playwright` library directly in two driver scripts under `notes/` to capture evidence.

Driver scripts (kept for reproducibility — outside `web/tests/`):
- `notes/audit-driver.mjs` — broad probe (landing, shortcuts, agent intent).
- `notes/audit-driver-2.mjs` — focused walk: bypass onboarding, open via `window.__store`, OAuth happy path with mocked redirect + simulated postMessage, error/api-key paths.

## 2. Discoverability findings

### What a fresh user sees

After dismissing onboarding (or flag in localStorage):

- **Graph window** (auto-opens with kind `graph`) showing empty state: *"set your user_id in settings to see your knowledge graph."* with a single black `OPEN SETTINGS →` button. (Screenshot `10-canvas-empty.png`.)
- Sideline strip (left edge) shows tiny chips for each window kind, but no labels. None of them is `composio_connect`.
- A bottom dock with the `/` hint to type. No mention of integrations.

There is **no path** that says "connect Gmail" or "integrations" anywhere on the empty canvas.

### Click paths attempted (results)

| Path | Result |
|---|---|
| Click any visible button | Goes to settings, or filter chips for the graph (user/integration/entity/...) — none open the connect window. |
| `Cmd+1..6` keyboard shortcut | Opens `graph / memories / workflows / skills / wiki / settings` (per `Desktop.tsx:29-36`). **No shortcut for `composio_connect` or `integrations`.** Confirmed by code + screenshot `05-after-cmd-shortcuts.png`. |
| `/` CommandBar | Suggestion list is a hard-coded array `["morning", "show me the graph", ...]` (`CommandBar.tsx:18-25`). **No "connect integrations" suggestion.** Free-text "connect integrations" submits to the agent backend, which returned 503 in this run (no agent service running locally). |
| `IntegrationsSideline` connect button | Works — but only renders when the `integrations` window is open or pinned, which itself has no entry-point on the empty canvas. Chicken-and-egg. |
| Agent intent | The agent has the right tools (`open_integrations` in `lib/agent/window-tools/integrations.ts:183-194`, `connect_toolkit` line 235). With a live agent backend this works; without one (typical for hackathon), nothing happens. |

### Conclusion

`composio_connect` is reachable from the **agent**, but invisible from the **UI**. For a "I have no idea how to set up integrations" complaint, that is the entire problem.

## 3. OAuth flow trace (mocked backend)

Setup: routes for `/api/composio/{toolkits,connections,connect,connect-key}` mocked via `page.route`. `window.open` overridden to record the popup URL and synthetically dispatch the `postMessage` from the popup origin (since the real OAuth provider is bypassed).

Sequence captured (timestamps relative to "click Connect"):

| t (ms) | Event |
|---|---|
| 0 | User clicks `Connect` in Gmail row. |
| ~30 | `POST /api/composio/connect` fires. Mock returns `{redirect_url, status: INITIATED}`. |
| ~80 | `window.open(redirect_url)` would open a popup in real life. Override fires `postMessage({kind:"composio-oauth", status:"success"})` ~80ms later. |
| ~150 | `GET /api/composio/connections` — mock at this moment still returns `INITIATED` (server hasn't finished). Store updates to `gmail=INITIATED`. UI shows yellow "connecting…". |
| 150–3500 | **No further polls.** The 3-second interval in `useEffect` (line 124-128) never started, because by the time the effect re-evaluated, `connectingSlug` had already been cleared by the postMessage handler (line 136). |
| 3500 | Even though the mock has been flipped to return `ACTIVE` since t≈100, the UI still shows `connecting…` (screenshot `14-after-active.png`). The user has to click `refresh` manually. |

This race is real. The fix is to either:
- Keep `connectingSlug` set until a successful poll *after* the postMessage observes `ACTIVE` (not just on receipt of the message), OR
- Add a short post-message follow-up poll loop (e.g. 3 retries with 1s spacing) regardless of `connectingSlug` state.

## 4. Icon decision

Recommendation: **replace emoji with brand PNGs** for slack/github/gmail/linear/notion. For perplexity, source from Composio brand assets or use a flat indigo `P` glyph.

Rationale:
- Microbots' design language is "monospace + minimalist hairlines on paper". Multicoloured emoji break that visual register and look like placeholder content (because they are).
- CodeWords already ships the assets at `/Users/jordantran/Agemo/agemo/sites/apps/codewords-ui/public/integrations/{gmail,slack,notion,...}.png`. They are 32×32 and already match a similar minimalist DS.
- Brand recognition matters at OAuth-decision time. A user scanning a list goes faster on logos than on `🔷` (which doesn't even reliably render as Slack on macOS).

Implementation: copy assets to `web/public/integrations/`, import via `next/image`, fall back to a single-letter mono chip on `onError` (CodeWords' `IntegrationCard.tsx` pattern is the reference — see REFERENCE.md). Touch points:
- `web/components/windows/ComposioConnectWindow.tsx:47-54` — replace `TOOLKIT_ICONS` map.
- `web/components/stage/sideline/IntegrationsSideline.tsx:14-21` — same map, second copy.

## 5. Defect list

### Blocks demo

- **D1** *(discoverability)* No surface on the empty canvas leads to `composio_connect`. Fresh user has no path without prior knowledge. **Repro:** boot dev, dismiss onboarding, observe screenshots `10-canvas-empty.png` and `01-landing.png`. **Fix outline:**
  - Edit `web/components/stage/Desktop.tsx:29-36` — extend `rooms` array to include `composio_connect` (or add a dedicated `Cmd+0` binding).
  - Edit `web/components/command/CommandBar.tsx:18-25` — add `"connect integrations"` to `SUGGESTIONS`. Wire the suggestion to `openWindow("composio_connect")` via the same `submitQuery` pipeline OR a direct store call.
  - Optional: add a small "+ connect integrations" CTA to the graph empty state (`web/components/windows/GraphWindow.tsx` or wherever the "set your user_id in settings" panel lives) — once an integration is connected the user has more reason to set their user_id.

### Annoying

- **D2** *(OAuth race)* `ComposioConnectWindow.tsx:124-141` — polling stops the moment the postMessage lands, before the connection has flipped to `ACTIVE`. **Repro:** the audit driver. **Fix outline:** in the postMessage handler at line 130-141, schedule 2-3 follow-up polls at 800ms intervals (or keep `connectingSlug` set until the polled status becomes ACTIVE/EXPIRED/FAILED).
- **D3** *(empty `user_id` UX)* When `userId` is null, the connect window shows a centered "set a user_id in settings to connect integrations" with no button to actually open settings (`ComposioConnectWindow.tsx:235-241`). **Fix:** add an `Open settings →` button that calls `openWindow("settings")` and closes / replaces the current window.
- **D4** *(error visibility)* When `POST /connect` returns 502, the error is stored in component state but only renders inside `KgShell` (line 245), which only mounts when `userId` is set AND `toolkits.length > 0` AND no top-level error blocks render. The error state I captured (`15-error-state.png`) shows the toolkit list still rendered with no banner. The `connectingSlug` is cleared on catch (line 161) but the error toast is never surfaced near the row that failed. **Fix:** render `error` near the row (or as a top banner inside the scroll container), not gated by `KgShell`.

### Cosmetic

- **C1** *(emoji icons)* See section 4.
- **C2** *(double TOOLKIT_ICONS map)* Same emoji-to-slug map duplicated in `ComposioConnectWindow.tsx:47-54` and `IntegrationsSideline.tsx:14-21`. Move to a shared module (e.g. `web/lib/integrations/icons.ts`) so the icon swap is one edit.
- **C3** *(`activeCount` over total)* The header shows `0/6 active` even when `toolkits.length === 0` (e.g. while loading). Minor — KgShell hides the list during load so this rarely flashes, but pre-poll the placeholder reads slightly off.

## 6. Polish task list (ordered) — for ci-builder

Execute in this order. Each step is mechanical given the file:line pointers below.

1. **Copy brand icons.**
   - `cp` from `/Users/jordantran/Agemo/agemo/sites/apps/codewords-ui/public/integrations/{gmail,slack,notion,google-logo}.png` to `web/public/integrations/`.
   - Source `linear.svg` and `perplexity.svg` from the upstream brand sites or Composio's docs (or use a generated 32×32 fallback). For hackathon, an `L` and `P` mono chip is acceptable.
   - For `github`, copy CodeWords' `google-logo.png`-style (or a github mark) — a flat black github-mark SVG is widely available.

2. **Extract icon resolution into a shared module.** New file: `web/lib/integrations/icons.tsx`:
   ```tsx
   export function ToolkitIcon({ slug, size = 32 }: { slug: string; size?: number }) { ... }
   ```
   Returns `<Image>` for slack/github/gmail/linear/notion/perplexity, falls back to a `<FallbackChip name={slug} />` (see CodeWords' `IntegrationCard.tsx`).

3. **Replace emoji in `ComposioConnectWindow.tsx`.**
   - Remove `TOOLKIT_ICONS` map (lines 47-54).
   - Replace `<span className="text-base" aria-hidden>{icon}</span>` (lines 270-272) with `<ToolkitIcon slug={tk.slug} size={20} />`.

4. **Replace emoji in `IntegrationsSideline.tsx`.**
   - Remove `TOOLKIT_ICONS` map (lines 14-21).
   - Replace the `{icon ? <span...>{icon}</span> : <Plug ... />}` block (lines 68-81) with `<ToolkitIcon slug={conn.slug} size={14} />` (always render — fallback handles unknown slugs).

5. **Fix OAuth race (D2).** In `ComposioConnectWindow.tsx:130-141`, replace the postMessage handler body:
   ```tsx
   if (ev.data?.kind === "composio-oauth") {
     // schedule a few follow-up polls before clearing connectingSlug,
     // because Composio may not have flipped to ACTIVE yet.
     let attempts = 0;
     const tick = async () => {
       attempts += 1;
       await pollConnections();
       const fresh = useAgentStore.getState().connections.find(c => c.slug === connectingSlug);
       if (fresh?.status === "ACTIVE" || attempts >= 4) {
         setConnectingSlug(null);
         return;
       }
       window.setTimeout(tick, 800);
     };
     void tick();
   }
   ```
   (Note `connectingSlug` capture: read from a ref or include it in the effect deps.)

6. **Empty-state CTA (D3).** Edit `ComposioConnectWindow.tsx:235-241`. Add below the `<p>`:
   ```tsx
   <button
     type="button"
     onClick={() => useAgentStore.getState().openWindow("settings")}
     className="rounded border border-accent-indigo px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-accent-indigo hover:bg-accent-indigo hover:text-white"
   >
     open settings →
   </button>
   ```

7. **Discoverability (D1).** Two changes:
   - `web/components/stage/Desktop.tsx:29-36` — append `"composio_connect"` to the `rooms` array (becomes `Cmd+7`).
   - `web/components/command/CommandBar.tsx:18-25` — add `"connect integrations"` to `SUGGESTIONS`. Wire the click in `handleSuggestion` (existing) — submitQuery already routes free-text to the agent; for a deterministic UI surface, special-case the string and call `useAgentStore.getState().openWindow("composio_connect")` instead.

8. **Error surfacing (D4).** In `ComposioConnectWindow.tsx`, hoist the `{error && <ErrorBanner />}` rendering above the `KgShell` (at line 244) so it shows regardless of toolkit-list state.

9. **Typecheck + lint + test.** `npm run typecheck && npm run lint && npm test`. Should be clean; the icon module is new and has no existing tests.

## 7. Open questions

- **Q1.** Should the "connect integrations" CommandBar suggestion route through the agent (so the agent can offer follow-up tools) or directly open the window? The latter is more reliable in offline/agent-down scenarios; the former is more "agent-first". Recommend the **direct** open for now — no agent dependency for what should be a one-click action.
- **Q2.** Does `composio_connect` need to be added to the OnboardingOverlay copy? It's referenced nowhere in onboarding (`grep -n composio web/components/onboarding/OnboardingOverlay.tsx` returns nothing). For the demo flow Jordan described (gmail-first), an onboarding step that says "connect your first integration" would be high-leverage. Out of scope for ci-builder's polish pass; flag for a later round.
- **Q3.** Brand-asset licensing — Composio's docs site ships brand assets but I did not verify redistribution terms. CodeWords' assets predate Composio adoption and may not match Composio's brand kit. For hackathon use, copying is fine; for a public demo, double-check.
- **Q4.** Should the OAuth-race fix observe `EXPIRED`/`FAILED` as terminal too? Current shape (`status === ACTIVE || attempts >= 4`) does — it just bails after 4 attempts on any non-ACTIVE state. Acceptable.

## Final summary

- **AUDIT.md path:** `/Users/jordantran/Agemo/microbots/.worktrees/composio-integrations-feat/agent/scratchpad/p4-composio-integrations/notes/AUDIT.md`
- **Screenshots:** 12 PNGs under `notes/screenshots/`. Manifest:
  - `01-landing.png` — onboarding overlay first card
  - `02-commandbar-open.png` — `/` opens spotlight
  - `03-commandbar-typed.png` — "connect integrations" typed
  - `04-commandbar-after-submit.png` — agent fallback (503)
  - `05-after-cmd-shortcuts.png` — Cmd+1..6 walked, no integrations
  - `06-after-agent-open-composio.png` — agent intent did not open it (503)
  - `07-settings-window.png` — settings opens via Cmd+6
  - `10-canvas-empty.png` — bare canvas, only entry is "open settings"
  - `11-composio-connect-with-user.png` — composio_connect, user_id set
  - `12-composio-connect-no-user.png` — composio_connect, empty-state
  - `13-after-connect-click.png` — moments after clicking Connect on Gmail
  - `14-after-active.png` — stuck at "connecting…" despite mock returning ACTIVE (D2)
  - `15-error-state.png` — 502 path; error banner not visible
  - `16-perplexity-api-key-form.png` — API-key form rendered correctly
- **Top 3 defects:** D1 (discoverability — blocks demo), D2 (OAuth race — annoying), C1 (emoji icons — cosmetic).
- **Dev server booted successfully:** yes, on `:3030` (port 3000 held by another process). 234ms boot.
- **Blockers preventing Phase 2:** none. ci-builder can proceed with the ordered task list in section 6.

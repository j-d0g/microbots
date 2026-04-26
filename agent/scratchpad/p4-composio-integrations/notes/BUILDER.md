# BUILDER — Composio Integrations Polish (Phase 2)

**Builder:** ci-builder
**Date:** 2026-04-25
**Branch:** `feat/composio-integrations`
**Worktree:** `/Users/jordantran/Agemo/microbots/.worktrees/composio-integrations-feat`
**Base HEAD before work:** `49b6892`
**HEAD after work:** `ec71d52`

## Commits (4)

| SHA | Title |
|---|---|
| `89b5d8b` | feat(integrations): brand icons + shared ToolkitIcon module |
| `d501616` | feat(integrations): replace emoji icons in IntegrationsSideline |
| `5abca57` | fix(integrations): polish ComposioConnectWindow — icons, OAuth race, error visibility, settings CTA |
| `ec71d52` | feat(integrations): expose composio_connect via Cmd+7 + CommandBar suggestion |

(Note: the audit-suggested 4-commit split bundled the four `ComposioConnectWindow.tsx`
changes — icons, OAuth race, settings CTA, error banner — into one commit because
they all touch the same file and splitting them would have required cherry-picked
hunks of intertwined edits. Each logical change is called out clearly in the commit
message body.)

## Files changed

- **NEW** `web/lib/integrations/icons.tsx` — shared `<ToolkitIcon slug={...} size={N} />` with `next/image` + letter-chip fallback
- **NEW** `web/public/integrations/gmail.png` (copied from CodeWords)
- **NEW** `web/public/integrations/slack.png` (copied from CodeWords)
- **NEW** `web/public/integrations/notion.png` (copied from CodeWords)
- **NEW** `web/public/integrations/github.svg` (generated letter-mark)
- **NEW** `web/public/integrations/linear.svg` (generated letter-mark)
- **NEW** `web/public/integrations/perplexity.svg` (generated letter-mark)
- **EDIT** `web/components/windows/ComposioConnectWindow.tsx`
  - Removed `TOOLKIT_ICONS` emoji map; rendered `<ToolkitIcon slug={tk.slug} size={20} />`
  - Re-poll the OAuth status up to 4 times at 800ms after postMessage before clearing `connectingSlug`; uses a ref to avoid stale closure; cleanup clears pending timeouts
  - Hoisted `{error && <ErrorBanner />}` above the `KgShell` so 502s/network errors show even with empty toolkit list. Passed `error={null}` into KgShell so it doesn't double-render
  - Added `open settings →` button to the no-`userId` empty state, calls `useAgentStore.getState().openWindow("settings")`
- **EDIT** `web/components/stage/sideline/IntegrationsSideline.tsx`
  - Removed `TOOLKIT_ICONS` emoji map; replaced the `<span>{icon}</span>` / `<Plug>` fallback block with `<ToolkitIcon slug={conn.slug} size={14} />` (fallback handled inside the icon component)
- **EDIT** `web/components/stage/Desktop.tsx`
  - Appended `"composio_connect"` to the `rooms` array so `Cmd/Ctrl+7` opens it
- **EDIT** `web/components/command/CommandBar.tsx`
  - Added `"connect integrations"` to `SUGGESTIONS`
  - Added `DIRECT_SUGGESTIONS` map; the suggestion `onClick` checks for a direct handler and bypasses the agent (calls `openWindow("composio_connect")`); closes the spotlight on click

## Icon assets sourced

| slug | source | format |
|---|---|---|
| gmail | CodeWords (`/Users/jordantran/Agemo/agemo/sites/apps/codewords-ui/public/integrations/gmail.png`) | PNG 32×32 |
| slack | CodeWords | PNG 32×32 |
| notion | CodeWords | PNG 32×32 |
| github | generated letter-mark "G" on `#1a1a1a` | SVG 32×32 |
| linear | generated letter-mark "L" on `#5e6ad2` | SVG 32×32 |
| perplexityai / perplexity | generated letter-mark "P" on `#20808d` | SVG 32×32 |

Per the team-lead's instruction (and audit Q3), generated letter-mark SVGs were used
for github/linear/perplexity instead of third-party brand-kit downloads. CodeWords
did not ship those slugs; using a clean letter chip avoids any redistribution
question for the hackathon demo while still beating the emoji visually.

## Verification

| Command | Result |
|---|---|
| `npm run typecheck` | **PASS** — `tsc --noEmit` clean |
| `npm run lint` | **N/A (pre-existing breakage)** — `next lint` was removed in Next 16.2; the package.json script `next lint` errors with "Invalid project directory provided, no such directory: …/web/lint". Not my regression — predates this branch. Did not attempt to wire up a fresh ESLint flat-config (out of scope per anti-rabbit-hole rules). Flagged for ci-tester / verifier. |
| `npm test` (vitest) | **PASS** — 5 files, 127 tests, 1.76s |

## Anything I couldn't do / blockers

- **`npm run lint` is broken at the script level on this branch (pre-existing).** Next 16 dropped `next lint`; the script command now exits non-zero with an "Invalid project directory" error. I did not introduce a flat ESLint config — that's a repo-config change beyond the audit's task list and goes to the verifier or a separate cleanup commit. TypeScript via `tsc --noEmit` is green, and vitest is green; no functional regressions.
- The OAuth-race retry uses `useAgentStore.getState()` to read the freshest connections list rather than wiring it through deps. This avoids re-creating the message listener on every poll and is consistent with how the file already accesses store state in `handleConnect` and the new settings-CTA. The ref + `getState()` combination is safe across `connectingSlug` updates.

## Worktree state

```
On branch feat/composio-integrations
Your branch is ahead of 'origin/main' by 4 commits.

Changes not staged for commit:
  modified:   web/next-env.d.ts          ← pre-existing, not mine
  modified:   web/package-lock.json      ← pre-existing, not mine

Untracked files:
  agent/scratchpad/p4-composio-integrations/   ← intentional scratch
```

Confirmed: no stray files from my work, only the four intended commits + the
unmodified pre-existing diffs.

## Summary

- 4 commits, all small + scoped, ready for ci-tester to layer test files on top.
- All audit Section-6 tasks executed: icons, shared module, emoji-replace ×2,
  OAuth race fix, empty-state CTA, Cmd+7 + CommandBar discoverability, error
  banner hoist.
- Typecheck + vitest green. `npm run lint` is broken at the script level
  (pre-existing Next-16 issue) — flagged for verifier.

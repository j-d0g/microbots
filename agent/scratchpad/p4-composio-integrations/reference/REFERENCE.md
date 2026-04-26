# Reference snippets — Composio Integrations polish

Source paths refer to absolute paths on this machine. Do not commit them as anything other than reference.

## CodeWords' icon-rendering pattern (`IntegrationCard.tsx`)

`/Users/jordantran/Agemo/agemo/sites/apps/codewords-ui/src/features/integrations/components/IntegrationCard.tsx`:

```tsx
const [imageError, setImageError] = useState(false);

const FallbackIcon = ({ name }: { name: string }) => (
  <div className="bg-ds-black-10 text-ds-black-50 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded text-sm font-semibold">
    {name.charAt(0).toUpperCase()}
  </div>
);

// inside render:
{!imageError && icon ? (
  <Image
    src={icon}
    alt={name}
    height={32}
    width={32}
    onError={() => setImageError(true)}
    className="flex-shrink-0 object-contain"
  />
) : (
  <FallbackIcon name={name} />
)}
```

Icon assets to copy from CodeWords:
- `/Users/jordantran/Agemo/agemo/sites/apps/codewords-ui/public/integrations/gmail.png` (32×32)
- `/Users/jordantran/Agemo/agemo/sites/apps/codewords-ui/public/integrations/slack.png`
- `/Users/jordantran/Agemo/agemo/sites/apps/codewords-ui/public/integrations/notion.png`
- `/Users/jordantran/Agemo/agemo/sites/apps/codewords-ui/public/integrations/google-logo.png` (use as github fallback if no github.png)
- *(add `linear.png` and `perplexity.png` from Composio brand assets — search composio.dev/brand or grab a known-good source if not in CodeWords)*

## CodeWords' integration listing config (data shape)

`/Users/jordantran/Agemo/agemo/sites/apps/codewords-ui/src/data/integrations/config.yaml` shows the contract: `{id, name, description, icon, env}`. Microbots already auto-discovers from `/api/composio/toolkits` so we don't need a YAML mirror, but the description copy is good prior art if we want richer cards.

## Microbots existing test patterns to copy

- Unit pattern: `/Users/jordantran/Agemo/microbots/web/tests/unit/backend-client.test.ts` — vitest + node `fetch` mocking. Read first.
- Smoke pattern: `/Users/jordantran/Agemo/microbots/web/tests/backend-api-smoke.mjs` — playwright-equivalent imperative script with `node:test` style assertions.
- Window-tool-wiring test: `/Users/jordantran/Agemo/microbots/web/tests/unit/window-tools-wiring.test.ts` — pattern for asserting agent tools dispatch correctly. Useful if we touch any agent-emit logic.

## Microbots design-token cheat sheet (from `SettingsRoom.tsx`)

- Text colors: `text-ink-90` (primary), `text-ink-60` (secondary), `text-ink-35` (muted)
- Backgrounds: `bg-paper-0` (page), `bg-paper-1/40` (card), `bg-paper-2/30` (hover)
- Borders: `border-rule`, `border-rule/50` (subtle)
- Accent: `text-accent-indigo`, `bg-accent-indigo`
- Confidence/status: `text-confidence-high` (green), `text-confidence-low` (red)
- Mono font + tracking: `font-mono text-[10..12px] uppercase tracking-wider` for labels
- Patterns: `RoomStateOverlay`, `Hairline`, `Chip` (tone="high"|"low"|"neutral")

## Microbots window-registry pattern

`web/components/stage/window-registry.ts` lines 97–104 show the existing `integrations` registration. The `summary` callback is what the agent sees about the window — keep it ≤80 chars, present-tense, factual. Equivalent for `composio_connect` is at line 203–211.

## Backend client surface (already complete — do NOT modify)

`web/lib/api/backend.ts` exports:
- `getToolkits()` → `Toolkit[]` (auto-discovered)
- `connectToolkit(userId, toolkit, callbackUrl)` → `ConnectResponse`
- `connectToolkitKey(userId, toolkit, fieldValues)` → `ConnectResponse`
- `getConnections(userId)` → `Connection[]`
- `BASE_URL`, `BackendError`

Mocking these in tests: spy on `fetch`. The functions all hit `${BASE_URL}/api/composio/*`.

## OAuth callback contract

`web/app/oauth/return/page.tsx` posts:
```
window.opener.postMessage(
  { kind: "composio-oauth", status: "success" | "error" | "failed" | "unknown" },
  window.location.origin
);
```

`ComposioConnectWindow` listens for `kind === "composio-oauth"` and re-polls. Match this contract in mocks.

## Mocking Composio in playwright

```ts
await page.route("**/api/composio/toolkits", (route) =>
  route.fulfill({
    status: 200,
    body: JSON.stringify({ toolkits: [...] }),
    contentType: "application/json",
  }),
);

await page.route("**/api/composio/connect", (route) =>
  route.fulfill({
    status: 200,
    body: JSON.stringify({
      redirect_url: "http://localhost:3000/oauth/return?status=success",
      connection_id: "ca_test_gmail",
      status: "INITIATED",
    }),
  }),
);

await page.route("**/api/composio/connections*", (route) =>
  route.fulfill({
    status: 200,
    body: JSON.stringify({
      user_id: "demo",
      connections: [{ toolkit: "gmail", status: "ACTIVE", id: "ca_test_gmail" }],
    }),
  }),
);
```

## Useful microbots scripts (root `package.json`)

- `npm run dev` — Next dev :3000
- `npm test` — vitest run
- `npm run typecheck` — `tsc --noEmit`
- `npm run lint` — next lint

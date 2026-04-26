/**
 * E2E tests for the Composio Connect window.
 *
 * Uses page.route() to mock /api/composio/* — never hits real Composio
 * or the real backend. Requires the Next dev server to be reachable
 * on the configured FRONTEND URL; falls back to skipping (with a
 * clear message) when it isn't, matching the pattern used in
 * `integration-pipeline.spec.ts`.
 *
 * Covers the six audit-fix scenarios: empty user_id, populated list,
 * OAuth happy-path-with-race, OAuth failure, API-key path, and
 * CommandBar discoverability.
 */
import { test, expect, type Page, type APIRequestContext } from "@playwright/test";

const FRONTEND = process.env.FRONTEND_URL ?? "http://localhost:3030";

const TOOLKITS = {
  toolkits: [
    {
      slug: "slack",
      name: "Slack",
      auth_config_id: "ac_s",
      auth_scheme: "OAUTH2",
      expected_input_fields: [],
    },
    {
      slug: "github",
      name: "GitHub",
      auth_config_id: "ac_g",
      auth_scheme: "OAUTH2",
      expected_input_fields: [],
    },
    {
      slug: "gmail",
      name: "Gmail",
      auth_config_id: "ac_gm",
      auth_scheme: "OAUTH2",
      expected_input_fields: [],
    },
    {
      slug: "linear",
      name: "Linear",
      auth_config_id: "ac_l",
      auth_scheme: "OAUTH2",
      expected_input_fields: [],
    },
    {
      slug: "notion",
      name: "Notion",
      auth_config_id: "ac_n",
      auth_scheme: "OAUTH2",
      expected_input_fields: [],
    },
    {
      slug: "perplexityai",
      name: "Perplexity",
      auth_config_id: "ac_p",
      auth_scheme: "API_KEY",
      expected_input_fields: [
        {
          name: "api_key",
          display_name: "API Key",
          description: "pplx-...",
          type: "string",
          required: true,
        },
      ],
    },
  ],
};

async function isFrontendUp(request: APIRequestContext): Promise<boolean> {
  try {
    const r = await request.get(FRONTEND, { timeout: 3_000 });
    return r.ok();
  } catch {
    return false;
  }
}

/** Mock all /api/composio/* + /api/health + /api/kg/* on a page. */
async function setupMocks(
  page: Page,
  state: {
    connections: { toolkit: string; status: string; id?: string }[];
    connectShouldFail?: boolean;
  },
) {
  await page.route("**/api/composio/toolkits**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(TOOLKITS),
    }),
  );

  await page.route("**/api/composio/connections**", (route) => {
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ user_id: "demo_user", connections: state.connections }),
    });
  });

  await page.route("**/api/composio/connect", (route) => {
    if (state.connectShouldFail) {
      route.fulfill({
        status: 502,
        contentType: "application/json",
        body: JSON.stringify({ detail: "upstream composio bad gateway" }),
      });
      return;
    }
    state.connections = [
      { toolkit: "gmail", status: "INITIATED", id: "ca_test" },
    ];
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        redirect_url: `${FRONTEND}/oauth/return?status=success`,
        connection_id: "ca_test",
        status: "INITIATED",
      }),
    });
  });

  await page.route("**/api/composio/connect-key", (route) => {
    state.connections = [
      { toolkit: "perplexityai", status: "ACTIVE", id: "ca_pp" },
    ];
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        redirect_url: "",
        connection_id: "ca_pp",
        status: "ACTIVE",
      }),
    });
  });

  await page.route("**/api/health", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        status: "ok",
        service: "microbots",
        surreal: { ok: true },
        composio: { ok: true },
      }),
    }),
  );
  await page.route("**/api/kg/**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "[]" }),
  );
}

/** Bypass onboarding via localStorage and reload. */
async function bypassOnboarding(page: Page) {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem("microbots.onboarded.v2", "true");
    } catch {
      /* ignore */
    }
  });
}

/** Open composio_connect via the global store bridge. */
async function openComposioConnect(page: Page, userId: string | null = "demo_user") {
  await page.waitForFunction(() => Boolean((window as any).__store), null, {
    timeout: 5_000,
  });
  await page.evaluate((uid) => {
    const s = (window as any).__store;
    s.getState().setUserId(uid);
    s.getState().openWindow("composio_connect");
  }, userId);
  // Window list/title text takes a tick to render after the action.
  await page.waitForTimeout(300);
}

test.describe("Composio Connect window — E2E", () => {
  test.beforeEach(async ({ request }) => {
    const up = await isFrontendUp(request);
    test.skip(!up, `frontend not reachable at ${FRONTEND} — start "npm run dev" first`);
  });

  test("empty user_id shows settings CTA (audit D3)", async ({ page }) => {
    await bypassOnboarding(page);
    await setupMocks(page, { connections: [] });
    await page.goto(FRONTEND, { waitUntil: "networkidle" });

    await openComposioConnect(page, null);
    const win = page.getByTestId("centre-composio_connect");
    await expect(win).toBeVisible({ timeout: 5_000 });

    // Empty-state copy is the canonical "set a user_id" message
    await expect(
      win.getByText(/set a user_id in settings to connect integrations/i),
    ).toBeVisible();
    // The new "open settings →" button must be visible (audit D3 fix)
    await expect(
      win.getByRole("button", { name: /open settings/i }),
    ).toBeVisible();
  });

  test("populated list — all 6 toolkits with brand icons (audit C1)", async ({ page }) => {
    await bypassOnboarding(page);
    await setupMocks(page, { connections: [] });
    await page.goto(FRONTEND, { waitUntil: "networkidle" });

    await openComposioConnect(page, "demo_user");
    const win = page.getByTestId("centre-composio_connect");
    await expect(win).toBeVisible({ timeout: 5_000 });

    // Wait for list to populate from the toolkits mock
    await expect(win.getByText("Gmail").first()).toBeVisible({ timeout: 5_000 });
    await expect(win.getByText("Slack").first()).toBeVisible();
    await expect(win.getByText("GitHub").first()).toBeVisible();
    await expect(win.getByText("Linear").first()).toBeVisible();
    await expect(win.getByText("Notion").first()).toBeVisible();
    await expect(win.getByText("Perplexity").first()).toBeVisible();

    // At least one /integrations/ image src should be in the rendered DOM —
    // proves the brand-icon swap landed (and not the emoji fallback).
    const integrationImgs = await win.locator('img[src*="/integrations/"]').count();
    expect(integrationImgs).toBeGreaterThan(0);
  });

  test("OAuth happy path with INITIATED→ACTIVE race (audit D2)", async ({ page }) => {
    await bypassOnboarding(page);
    const state: {
      connections: { toolkit: string; status: string; id?: string }[];
      connectShouldFail?: boolean;
    } = { connections: [] };
    await setupMocks(page, state);
    await page.goto(FRONTEND, { waitUntil: "networkidle" });

    // Override window.open so the popup is fake; dispatch postMessage shortly after.
    await page.addInitScript(() => {
      (window as any).__lastPopup = null;
      const origOpen = window.open;
      window.open = (url?: string | URL) => {
        (window as any).__lastPopup = String(url ?? "");
        // Simulate the OAuth callback ~80ms later — by which time the
        // server is still INITIATED (race window). Connections will
        // flip to ACTIVE only on the second poll.
        window.setTimeout(() => {
          window.postMessage(
            { kind: "composio-oauth", status: "success" },
            window.location.origin,
          );
        }, 80);
        return origOpen?.call(window, "about:blank") ?? null;
      };
    });

    await openComposioConnect(page, "demo_user");
    const win = page.getByTestId("centre-composio_connect");
    await expect(win).toBeVisible({ timeout: 5_000 });
    await expect(win.getByText("Gmail").first()).toBeVisible({ timeout: 5_000 });

    // Server-side: keep INITIATED for the first ~1s, then flip to ACTIVE.
    setTimeout(() => {
      state.connections = [{ toolkit: "gmail", status: "ACTIVE", id: "ca_test" }];
    }, 1_000);

    // Click Connect on the Gmail row.
    await win
      .getByRole("button", { name: /^connect$/i })
      .first()
      .click();

    // The fix: even with the postMessage clearing connectingSlug,
    // the follow-up polls keep firing and the badge flips to ACTIVE
    // within ~4s.
    await expect(win.getByText(/^active$/i).first()).toBeVisible({
      timeout: 6_000,
    });
  });

  test("OAuth failure surfaces error banner above KgShell (audit D4)", async ({ page }) => {
    await bypassOnboarding(page);
    await setupMocks(page, {
      connections: [],
      connectShouldFail: true,
    });
    await page.goto(FRONTEND, { waitUntil: "networkidle" });

    await openComposioConnect(page, "demo_user");
    const win = page.getByTestId("centre-composio_connect");
    await expect(win).toBeVisible({ timeout: 5_000 });
    await expect(win.getByText("Gmail").first()).toBeVisible({ timeout: 5_000 });

    await win
      .getByRole("button", { name: /^connect$/i })
      .first()
      .click();

    // Error banner with role=alert must be visible inside the window —
    // that's the D4 fix (banner hoisted above KgShell).
    const banner = win.locator('[role="alert"]');
    await expect(banner).toBeVisible({ timeout: 5_000 });
    await expect(banner).toContainText(/composio|gateway|bad gateway|upstream/i);
  });

  test("API-key path (perplexity) — required-field then success", async ({ page }) => {
    await bypassOnboarding(page);
    await setupMocks(page, { connections: [] });
    await page.goto(FRONTEND, { waitUntil: "networkidle" });

    await openComposioConnect(page, "demo_user");
    const win = page.getByTestId("centre-composio_connect");
    await expect(win).toBeVisible({ timeout: 5_000 });
    await expect(win.getByText("Perplexity").first()).toBeVisible({ timeout: 5_000 });

    // The connect button next to perplexity is the last "connect" button
    // in the list (after the OAuth ones). Click without typing first.
    const apiKeyConnect = win
      .getByRole("button", { name: /^connect$/i })
      .last();
    await apiKeyConnect.click();

    // Required-field error surfaces in the window-scoped banner
    const banner = win.locator('[role="alert"]');
    await expect(banner).toBeVisible({ timeout: 3_000 });
    await expect(banner).toContainText(/required/i);

    // Now fill the api_key field and resubmit
    await win
      .locator('input[type="password"], input[placeholder*="pplx"]')
      .first()
      .fill("pplx-test-key");
    await apiKeyConnect.click();

    // Status flips to ACTIVE — for API-key rows the badge reads "connected"
    // (per STATUS_LABELS), since there's no OAuthButton showing "active".
    await expect(win.getByText(/^connected$/i).first()).toBeVisible({
      timeout: 5_000,
    });
  });

  test("renders Connect buttons even when backend omits auth_scheme", async ({ page }) => {
    // Regression for the live-walkthrough bug: deployed backend returns
    // only {slug, name, auth_config_id} — no auth_scheme, no
    // expected_input_fields. The frontend normalizer in backend.ts
    // (`normalizeToolkit`) must fill these in so the UI keeps working.
    // This e2e closes the gap the unit suite alone covered.
    const partialToolkits = {
      toolkits: [
        { slug: "slack", name: "Slack", auth_config_id: "ac_s" },
        { slug: "github", name: "GitHub", auth_config_id: "ac_g" },
        { slug: "gmail", name: "Gmail", auth_config_id: "ac_gm" },
        { slug: "linear", name: "Linear", auth_config_id: "ac_l" },
        { slug: "notion", name: "Notion", auth_config_id: "ac_n" },
        { slug: "perplexityai", name: "Perplexity", auth_config_id: "ac_p" },
      ],
    };

    await bypassOnboarding(page);
    // Inline mocks — we override the toolkits route with the partial
    // shape rather than going through setupMocks().
    await page.route("**/api/composio/toolkits**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(partialToolkits),
      }),
    );
    await page.route("**/api/composio/connections**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ user_id: "demo_user", connections: [] }),
      }),
    );
    await page.route("**/api/health", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          status: "ok",
          service: "microbots",
          surreal: { ok: true },
          composio: { ok: true },
        }),
      }),
    );
    await page.route("**/api/kg/**", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: "[]" }),
    );

    await page.goto(FRONTEND, { waitUntil: "networkidle" });
    await openComposioConnect(page, "demo_user");
    const win = page.getByTestId("centre-composio_connect");
    await expect(win).toBeVisible({ timeout: 5_000 });

    // All 5 OAuth toolkits must show a Connect button — proves the
    // normalizer defaulted auth_scheme to OAUTH2 for the slugs not in
    // API_KEY_SLUGS.
    await expect(win.getByText("Gmail").first()).toBeVisible({ timeout: 5_000 });
    const connectButtons = win.getByRole("button", { name: /^connect$/i });
    // 5 OAuth Connect buttons. The Perplexity API-key submit button
    // does not render here because `expected_input_fields` is [] in
    // the partial backend payload — the form is gated on
    // `expected_input_fields.length > 0`. That's a separate
    // backend-shape concern (covered by the perplexity scenario above
    // which uses the full TOOLKITS payload).
    await expect(connectButtons).toHaveCount(5, { timeout: 5_000 });

    // Perplexity row must still render (proves it didn't crash on
    // missing fields), and the row's status is "not connected" —
    // i.e. the normalizer pinned it to API_KEY (so no OAuth button)
    // but the API-key form is suppressed for empty fields.
    await expect(win.getByText("Perplexity").first()).toBeVisible();
    const apiKeyHeader = win.getByText(/api key required/i);
    // No API-key form (no expected_input_fields).
    await expect(apiKeyHeader).toHaveCount(0);
  });

  test("IntegrationsSideline shows brand icons + status dots when window pinned", async ({
    page,
  }) => {
    // The IntegrationsSideline only renders when a window of kind
    // `integrations` is on the sideline (pinned or demoted). We open
    // the integrations window then pin it via the store so the
    // sideline body mounts.
    await bypassOnboarding(page);
    await setupMocks(page, {
      connections: [
        { toolkit: "gmail", status: "ACTIVE", id: "ca_gm" },
        { toolkit: "slack", status: "INITIATED", id: "ca_sl" },
      ],
    });
    await page.goto(FRONTEND, { waitUntil: "networkidle" });

    await page.waitForFunction(() => Boolean((window as any).__store), null, {
      timeout: 5_000,
    });
    // Open the integrations window, then pin it so it renders on the
    // sideline (where IntegrationsSideline lives).
    await page.evaluate(() => {
      const s = (window as any).__store;
      s.getState().setUserId("demo_user");
      // Seed connections directly — the sideline reads straight from
      // store and does not fetch on its own (StoreBridge would on
      // user-id change, but our route mocks already cover that path).
      s.getState().setConnections([
        { slug: "gmail", status: "ACTIVE" },
        { slug: "slack", status: "INITIATED" },
      ]);
      // Open integrations and pin it. Then open another window so
      // integrations isn't the active window — the stage-manager
      // routes pinned non-active windows to the left sideline.
      const id = s.getState().openWindow("integrations");
      s.getState().pinWindow(id);
      s.getState().openWindow("settings");
    });
    await page.waitForTimeout(400);

    // The sideline tile is keyed by kind via data-testid.
    const sideline = page.getByTestId("sideline-integrations");
    await expect(sideline).toBeVisible({ timeout: 5_000 });

    // Two list rows — one per connection — show slugs + status dots.
    await expect(sideline.getByText("gmail")).toBeVisible();
    await expect(sideline.getByText("slack")).toBeVisible();

    // aria-label on the dot reflects the status — used by the row
    // semantics. ACTIVE = bg-confidence-high (green), INITIATED =
    // bg-yellow-400 (yellow). We don't assert raw colors (tokens vary
    // between themes); we assert the aria-label which is stable.
    await expect(sideline.locator('[aria-label="ACTIVE"]')).toBeVisible();
    await expect(sideline.locator('[aria-label="INITIATED"]')).toBeVisible();

    // Brand icons render at size 14 — the ToolkitIcon mounts <img>
    // for known slugs. The sideline list is pointer-events-none, but
    // images still render in the DOM.
    const iconImgs = sideline.locator('img[src*="/integrations/"]');
    await expect(iconImgs.first()).toBeVisible({ timeout: 5_000 });
    expect(await iconImgs.count()).toBeGreaterThanOrEqual(2);
  });

  test("CommandBar suggestion 'connect integrations' opens window (audit D1)", async ({ page }) => {
    await bypassOnboarding(page);
    await setupMocks(page, { connections: [] });
    await page.goto(FRONTEND, { waitUntil: "networkidle" });

    // Open spotlight via the store. Pressing "/" works in real life but
    // is timing-fragile in headless; the store action is the same code
    // path the keydown handler invokes.
    await page.waitForFunction(() => Boolean((window as any).__store), null, {
      timeout: 5_000,
    });
    await page.evaluate(() => {
      (window as any).__store.getState().setCommandOpen(true);
    });
    await page.waitForTimeout(400);

    // Click the "connect integrations" suggestion (buttons render as "/ <suggestion>").
    const suggestion = page.getByRole("button", { name: /connect integrations/i });
    await expect(suggestion).toBeVisible({ timeout: 3_000 });
    await suggestion.first().click();
    await page.waitForTimeout(400);

    // composio_connect window should now be in the windows list
    const kinds = await page.evaluate(() => {
      const s = (window as any).__store;
      return s.getState().windows.map((w: { kind: string }) => w.kind);
    });
    expect(kinds).toContain("composio_connect");
  });
});

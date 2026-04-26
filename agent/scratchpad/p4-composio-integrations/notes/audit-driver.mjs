// audit-driver.mjs — Phase 1 audit script.
// Runs against a live `npm run dev` on :3000. Mocks Composio endpoints.
// Writes screenshots into ./screenshots/.

import pw from "/Users/jordantran/Agemo/microbots/.worktrees/composio-integrations-feat/web/node_modules/playwright/index.js";
const { chromium } = pw;
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SHOTS = path.join(HERE, "screenshots");
const BASE = "http://localhost:3030";

const log = (...a) => console.log("[audit]", ...a);

async function shot(page, name) {
  const p = path.join(SHOTS, name);
  await page.screenshot({ path: p, fullPage: true });
  log("shot", name);
}

const TOOLKITS_PAYLOAD = {
  toolkits: [
    {
      slug: "slack",
      name: "Slack",
      auth_config_id: "ac_slack",
      auth_scheme: "OAUTH2",
      expected_input_fields: [],
    },
    {
      slug: "github",
      name: "GitHub",
      auth_config_id: "ac_gh",
      auth_scheme: "OAUTH2",
      expected_input_fields: [],
    },
    {
      slug: "gmail",
      name: "Gmail",
      auth_config_id: "ac_gmail",
      auth_scheme: "OAUTH2",
      expected_input_fields: [],
    },
    {
      slug: "linear",
      name: "Linear",
      auth_config_id: "ac_linear",
      auth_scheme: "OAUTH2",
      expected_input_fields: [],
    },
    {
      slug: "notion",
      name: "Notion",
      auth_config_id: "ac_notion",
      auth_scheme: "OAUTH2",
      expected_input_fields: [],
    },
    {
      slug: "perplexityai",
      name: "Perplexity",
      auth_config_id: "ac_pplx",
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

async function setupMocks(page, { connections = [] } = {}) {
  await page.route("**/api/composio/toolkits", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(TOOLKITS_PAYLOAD),
    }),
  );
  await page.route("**/api/composio/connections*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ user_id: "demo", connections }),
    }),
  );
  await page.route("**/api/composio/connect", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        redirect_url: `${BASE}/oauth/return?status=success`,
        connection_id: "ca_test_gmail",
        status: "INITIATED",
      }),
    }),
  );
  await page.route("**/api/composio/connect-key", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        redirect_url: "",
        connection_id: "ca_test_pplx",
        status: "ACTIVE",
      }),
    }),
  );
  // KG and health — return tolerant defaults so the page doesn't error.
  await page.route("**/api/health", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        status: "ok",
        service: "microbots",
        surreal: { ok: true, table_count: 5 },
        composio: { ok: true, toolkit_count: 6 },
      }),
    }),
  );
  await page.route("**/api/kg/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([]),
    }),
  );
}

async function run() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const page = await ctx.newPage();
  page.on("console", (m) =>
    log("console", m.type(), m.text().slice(0, 200)),
  );
  page.on("pageerror", (e) => log("pageerror", e.message));

  await setupMocks(page);

  log("nav landing");
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  await shot(page, "01-landing.png");

  // ── Discoverability probe: list visible buttons / nav surfaces.
  const btnLabels = await page.$$eval("button", (els) =>
    els
      .map((b) => (b.textContent || "").trim().replace(/\s+/g, " "))
      .filter((t) => t.length > 0 && t.length < 80),
  );
  log("buttons on landing:", JSON.stringify(btnLabels.slice(0, 40)));

  // Sidelines render only when a window is open. Check current sideline list.
  const sidelineText = await page
    .locator("aside, [data-sideline], nav")
    .allInnerTexts()
    .catch(() => []);
  log("aside/nav inner text count:", sidelineText.length);

  // Try opening composio_connect via global injection (proves the
  // window kind exists and the underlying component works) — this
  // is *not* a real entry point a fresh user could find.
  log("opening composio_connect via store");
  const opened = await page.evaluate(() => {
    const w = window;
    // The store is exposed via the Zustand hook; many Zustand setups
    // expose state on a global. If not present, this returns false.
    const tryOpen = () => {
      const store = w.__AGENT_STORE__ || w.useAgentStore;
      if (store && typeof store.getState === "function") {
        store.getState().openWindow("composio_connect");
        return "via __AGENT_STORE__";
      }
      return null;
    };
    return tryOpen();
  });
  log("opened via store:", opened);

  if (!opened) {
    // Fall back to URL parameter or just use the CommandBar.
    log("Trying CommandBar — press '/' then type query");
    await page.keyboard.press("/");
    await page.waitForTimeout(400);
    await shot(page, "02-commandbar-open.png");
    // Try a likely query.
    await page.keyboard.type("connect integrations");
    await page.waitForTimeout(200);
    await shot(page, "03-commandbar-typed.png");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(2500);
    await shot(page, "04-commandbar-after-submit.png");
    await page.keyboard.press("Escape");
  }

  // Probe via direct dock keyboard shortcut (Cmd+1..6) to enumerate
  // what each shortcut opens.
  log("probing Cmd+1..6 shortcuts");
  for (let i = 1; i <= 6; i++) {
    await page.keyboard.press(`Meta+${i}`);
    await page.waitForTimeout(300);
  }
  await shot(page, "05-after-cmd-shortcuts.png");
  // close all
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(80);
  }

  // ── Force-open composio_connect by injecting into the bound store.
  // We do that by reading the page's React-internal Zustand store via
  // a small helper: dispatch a custom event the StoreBridge would
  // accept. If neither is exposed, write a localStorage flag and
  // reload — many apps persist current windows.
  log("attempting force-open via window kind list");
  // Approach: open the FloatingDock's quietMode toggle? No — best is
  // to use playwright's exposeBinding or just navigate to a URL the
  // app exposes. Lacking a hash route, we'll use page.evaluate with
  // a known-store name. If this fails the audit reports it.
  const forceOpen = await page.evaluate(() => {
    // Probe known global hooks
    const candidates = [
      "useAgentStore",
      "__AGENT_STORE__",
      "__ZUSTAND__",
      "__store",
    ];
    const found = candidates.filter(
      (k) => typeof window[k] !== "undefined",
    );
    return found;
  });
  log("global store candidates exposed on window:", JSON.stringify(forceOpen));

  // Use StoreBridge import via local script injection to run inside
  // the bundle. Easier: simulate the user typing the agent intent
  // "open the composio connect window" via CommandBar.
  log("CommandBar: 'open the composio connect window'");
  await page.keyboard.press("/");
  await page.waitForTimeout(300);
  await page.keyboard.type("open composio connect");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(2500);
  await shot(page, "06-after-agent-open-composio.png");

  // ── Empty user_id state
  log("Empty user_id — visit /settings via opening settings window");
  // Try Cmd+6 → settings (per Desktop.tsx mapping)
  await page.keyboard.press("Escape");
  await page.waitForTimeout(150);
  await page.keyboard.press("Meta+6");
  await page.waitForTimeout(800);
  await shot(page, "07-settings-window.png");

  // ── Render composio_connect directly via a tiny React harness
  // we cannot reach without engineering. Best we can do without
  // touching source: use the agent CommandBar to drive it.

  // ── OAuth happy-path: setup mocks already covered above; once
  // composio_connect is open and gmail "connect" is clickable, click it
  // and capture postMessage timing.
  // Check whether the window is now visible.
  const composioVisible = await page
    .locator('text="connect integrations"')
    .first()
    .isVisible()
    .catch(() => false);
  log("composio_connect visible after agent intent:", composioVisible);

  if (composioVisible) {
    await shot(page, "08-composio-window.png");
    // Try to click Connect on Gmail
    const gmailRow = page.locator("text=Gmail").first();
    if (await gmailRow.count()) {
      // Click the sibling 'connect' button inside Gmail's row.
      await page.evaluate(() => {
        const rows = Array.from(document.querySelectorAll("div"));
        const gmailRow = rows.find((r) => r.textContent?.includes("Gmail"));
        if (!gmailRow) return null;
        const btn = gmailRow.querySelector("button");
        if (btn) btn.click();
      });
      await page.waitForTimeout(1500);
      await shot(page, "09-after-connect-click.png");
    }
  }

  await browser.close();
  log("done");
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});

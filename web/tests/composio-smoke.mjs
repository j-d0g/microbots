#!/usr/bin/env node
/**
 * Composio Connect — demo smoke screenshots.
 *
 * Boots a headless chromium, mocks all /api/composio/* endpoints,
 * and walks through the four screenshot states the demo deck needs:
 *
 *   01-list.png        — composio_connect open, empty connections list
 *   02-connecting.png  — Gmail row mid-OAuth, status "INITIATED"
 *   03-active.png      — Gmail row after the race resolves to ACTIVE
 *   04-keyform.png     — Perplexity API-key form expanded
 *
 * Outputs to web/tests/composio-shots/. Exits non-zero on any failure.
 *
 * Usage: assumes a Next dev server is reachable on FRONTEND_URL
 * (defaults to http://localhost:3030 — port 3000 is held by other
 * local dev per the audit). To override:
 *   FRONTEND_URL=http://localhost:3000 node tests/composio-smoke.mjs
 */

import pw from "playwright";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const { chromium } = pw;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SHOTS_DIR = path.join(HERE, "composio-shots");
const FRONTEND = process.env.FRONTEND_URL ?? "http://localhost:3030";

fs.mkdirSync(SHOTS_DIR, { recursive: true });

const log = (...a) => console.log("[smoke]", ...a);
const fail = (msg) => {
  console.error("[smoke] FAIL:", msg);
  process.exit(1);
};

const TOOLKITS = {
  toolkits: [
    { slug: "slack", name: "Slack", auth_config_id: "ac_s", auth_scheme: "OAUTH2", expected_input_fields: [] },
    { slug: "github", name: "GitHub", auth_config_id: "ac_g", auth_scheme: "OAUTH2", expected_input_fields: [] },
    { slug: "gmail", name: "Gmail", auth_config_id: "ac_gm", auth_scheme: "OAUTH2", expected_input_fields: [] },
    { slug: "linear", name: "Linear", auth_config_id: "ac_l", auth_scheme: "OAUTH2", expected_input_fields: [] },
    { slug: "notion", name: "Notion", auth_config_id: "ac_n", auth_scheme: "OAUTH2", expected_input_fields: [] },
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

const state = { connections: [] };

async function setupMocks(page) {
  await page.route("**/api/composio/toolkits**", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(TOOLKITS) }),
  );
  await page.route("**/api/composio/connections**", (r) =>
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ user_id: "demo_user", connections: state.connections }),
    }),
  );
  await page.route("**/api/composio/connect", (r) => {
    state.connections = [{ toolkit: "gmail", status: "INITIATED", id: "ca_test" }];
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        redirect_url: `${FRONTEND}/oauth/return?status=success`,
        connection_id: "ca_test",
        status: "INITIATED",
      }),
    });
  });
  await page.route("**/api/composio/connect-key", (r) =>
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ redirect_url: "", connection_id: "ca_pp", status: "ACTIVE" }),
    }),
  );
  await page.route("**/api/health", (r) =>
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ status: "ok", service: "microbots", surreal: { ok: true }, composio: { ok: true } }),
    }),
  );
  await page.route("**/api/kg/**", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: "[]" }),
  );
}

async function shot(page, name) {
  const out = path.join(SHOTS_DIR, name);
  await page.screenshot({ path: out, fullPage: true });
  log("shot", name);
}

(async () => {
  // Quick reachability probe
  try {
    const probe = await fetch(FRONTEND, { method: "HEAD" });
    if (!probe.ok) fail(`dev server ${FRONTEND} returned ${probe.status}`);
  } catch (e) {
    fail(`dev server not reachable at ${FRONTEND}: ${e.message}`);
  }

  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();

  page.on("pageerror", (e) => log("pageerror:", e.message));

  await setupMocks(page);
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem("microbots.onboarded.v2", "true");
    } catch {
      /* ignore */
    }
  });

  log("nav", FRONTEND);
  await page.goto(FRONTEND, { waitUntil: "networkidle" });
  await page.waitForFunction(() => Boolean(window.__store), null, { timeout: 5_000 });

  // 1. Open composio_connect with userId set, take list shot.
  await page.evaluate(() => {
    window.__store.getState().setUserId("demo_user");
    window.__store.getState().openWindow("composio_connect");
  });
  await page.waitForTimeout(1_200);
  await shot(page, "01-list.png");

  // 2. Click Connect on Gmail (state flips to INITIATED). Override
  //    window.open so the popup is fake; we'll fire postMessage manually
  //    from the test, AFTER taking the connecting shot.
  await page.evaluate(() => {
    window.__lastPopup = null;
    const origOpen = window.open;
    window.open = (url) => {
      window.__lastPopup = String(url ?? "");
      return origOpen?.call(window, "about:blank") ?? null;
    };
  });

  const win = page.locator('[data-testid="centre-composio_connect"]');
  await win
    .getByRole("button", { name: /^connect$/i })
    .first()
    .click();
  await page.waitForTimeout(800);
  await shot(page, "02-connecting.png");

  // 3. Now flip the mock to ACTIVE and dispatch the postMessage so the
  //    follow-up poll sees it; capture the active state.
  state.connections = [{ toolkit: "gmail", status: "ACTIVE", id: "ca_test" }];
  await page.evaluate(() => {
    window.postMessage(
      { kind: "composio-oauth", status: "success" },
      window.location.origin,
    );
  });
  // Give the follow-up polls (3 × 800ms) time to converge
  await page.waitForTimeout(3_500);
  await shot(page, "03-active.png");

  // 4. API-key form expanded — perplexity is API_KEY scheme so its
  //    form is always rendered when status !== ACTIVE. Scroll the row
  //    into view to make sure the form is in frame.
  await win.getByText("Perplexity").first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await shot(page, "04-keyform.png");

  await browser.close();

  // Verify all 4 PNGs landed
  const expected = ["01-list.png", "02-connecting.png", "03-active.png", "04-keyform.png"];
  for (const name of expected) {
    const p = path.join(SHOTS_DIR, name);
    if (!fs.existsSync(p) || fs.statSync(p).size < 1000) {
      fail(`screenshot missing or too small: ${p}`);
    }
  }
  log("ok — 4 screenshots in", SHOTS_DIR);
})().catch((e) => fail(e.stack || e.message));

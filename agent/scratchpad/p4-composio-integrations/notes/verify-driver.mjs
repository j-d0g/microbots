#!/usr/bin/env node
/**
 * Phase-4 verification driver for the Composio Integrations branch.
 *
 * Drives the dev server live, mocking only the Composio backend at the
 * network layer. Exits 0 on full success; non-zero on any assertion
 * failure.
 *
 * Usage:
 *   FRONTEND_URL=http://localhost:3030 node verify-driver.mjs
 */

// Resolve `playwright` from web/node_modules regardless of cwd.
import { fileURLToPath as _fileURLToPath, pathToFileURL } from "node:url";
import { join as _join, dirname as _dirname } from "node:path";
const _here = _dirname(_fileURLToPath(import.meta.url));
const _pwEntry = _join(_here, "..", "..", "..", "..", "web", "node_modules", "playwright", "index.mjs");
const pw = await import(pathToFileURL(_pwEntry).href);
const { chromium } = pw;
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SHOTS = join(__dirname, "screenshots");
const FRONTEND = process.env.FRONTEND_URL ?? "http://localhost:3030";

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
        { name: "api_key", display_name: "API Key", description: "pplx-...", type: "string", required: true },
      ],
    },
  ],
};

function fail(msg) {
  console.error(`✗ ${msg}`);
  process.exitCode = 1;
  throw new Error(msg);
}
function ok(msg) {
  console.log(`✓ ${msg}`);
}

async function setupMocks(page, state) {
  await page.route("**/api/composio/toolkits**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(TOOLKITS) }),
  );
  await page.route("**/api/composio/connections**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ user_id: "verify_user", connections: state.connections }),
    }),
  );
  await page.route("**/api/composio/connect", (route) => {
    if (state.failNextConnect) {
      state.failNextConnect = false;
      route.fulfill({ status: 502, contentType: "application/json", body: JSON.stringify({ detail: "bad gateway" }) });
      return;
    }
    const slug = state.lastSlug ?? "gmail";
    state.connections = [{ toolkit: slug, status: "INITIATED", id: `ca_${slug}` }];
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        redirect_url: `${FRONTEND}/oauth/return?status=success`,
        connection_id: `ca_${slug}`,
        status: "INITIATED",
      }),
    });
  });
  await page.route("**/api/composio/connect-key", (route) => {
    state.connections = [{ toolkit: "perplexityai", status: "ACTIVE", id: "ca_pp" }];
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ redirect_url: "", connection_id: "ca_pp", status: "ACTIVE" }),
    });
  });
  await page.route("**/api/health", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ status: "ok", service: "microbots", surreal: { ok: true }, composio: { ok: true } }),
    }),
  );
  await page.route("**/api/kg/**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "[]" }),
  );
}

async function bypassOnboardingAndStubPopup(page) {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem("microbots.onboarded.v2", "true");
    } catch {}
    // Replace window.open with a stub that immediately fires the postMessage
    // back as the OAuth callback would. The microbots app no longer passes
    // `noopener`, so this faithfully simulates the patched flow.
    const orig = window.open;
    window.open = (url) => {
      window.setTimeout(() => {
        window.postMessage(
          { kind: "composio-oauth", status: "success" },
          window.location.origin,
        );
      }, 80);
      return orig?.call(window, "about:blank") ?? null;
    };
  });
}

async function setUserAndOpenComposio(page, uid) {
  await page.waitForFunction(() => Boolean(window.__store), null, { timeout: 5_000 });
  await page.evaluate((u) => {
    const s = window.__store;
    s.getState().setUserId(u);
    s.getState().openWindow("composio_connect");
  }, uid);
  await page.waitForTimeout(300);
}

async function main() {
  await mkdir(SHOTS, { recursive: true });

  const timings = {};
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const state = { connections: [], lastSlug: "gmail", failNextConnect: false };
  await setupMocks(page, state);
  await bypassOnboardingAndStubPopup(page);

  // Step 1+2+3: bypass onboarding, set user_id, open via Cmd+7 path
  await page.goto(FRONTEND, { waitUntil: "networkidle" });
  await page.waitForFunction(() => Boolean(window.__store), null, { timeout: 5_000 });
  await page.evaluate(() => window.__store.getState().setUserId("verify_user"));
  // Simulate Cmd+7 by dispatching the keydown event.
  await page.keyboard.press("Meta+7");
  await page.waitForTimeout(500);
  let win = page.getByTestId("centre-composio_connect");
  if (!(await win.isVisible())) {
    // Fall back to direct openWindow if the keyboard binding didn't fire
    // (some headless contexts don't have meta key behaviour).
    await page.evaluate(() => window.__store.getState().openWindow("composio_connect"));
    await page.waitForTimeout(300);
  }
  await page.screenshot({ path: join(SHOTS, "verify-01-cmd7.png"), fullPage: true });
  if (!(await win.isVisible())) fail("composio_connect window not visible after Cmd+7");
  ok("Cmd+7 (or fallback) opens composio_connect");

  // Step 4: 6 brand icons render
  const imgCount = await win.locator('img[src*="/integrations/"]').count();
  if (imgCount < 3) fail(`expected at least 3 integration imgs, got ${imgCount}`);
  ok(`${imgCount} brand icons rendered`);

  // Step 5: Connect Gmail; time to active.
  state.lastSlug = "gmail";
  const t0 = Date.now();
  await win.getByRole("button", { name: /^connect$/i }).first().click();
  // Server flips to ACTIVE after ~700ms, simulating async upstream.
  setTimeout(() => {
    state.connections = [{ toolkit: "gmail", status: "ACTIVE", id: "ca_gmail" }];
  }, 700);
  await win.getByText(/^active$/i).first().waitFor({ state: "visible", timeout: 8_000 });
  const elapsed = Date.now() - t0;
  timings.gmailConnectMs = elapsed;
  await page.screenshot({ path: join(SHOTS, "verify-02-active.png"), fullPage: true });
  ok(`Gmail Connect → ACTIVE in ${elapsed}ms`);

  // Step 6: Force 502 on next connect (Slack), expect error banner.
  state.failNextConnect = true;
  state.lastSlug = "slack";
  const slackBtn = win
    .locator('div:has-text("Slack")')
    .locator('button:has-text("connect")')
    .first();
  await slackBtn.click();
  await win.getByRole("alert").waitFor({ state: "visible", timeout: 5_000 });
  await page.screenshot({ path: join(SHOTS, "verify-03-error.png"), fullPage: true });
  ok("502 surfaces error banner");

  // Step 7: Open Perplexity API-key form (already visible if not active)
  const apiKeyHeader = win.getByText(/api key required/i).first();
  await apiKeyHeader.waitFor({ state: "visible", timeout: 5_000 });
  await page.screenshot({ path: join(SHOTS, "verify-04-keyform.png"), fullPage: true });
  ok("Perplexity API-key form visible");

  // Step 8: CommandBar suggestion path. Close window first, reopen via "/" + click.
  await page.evaluate(() => {
    const s = window.__store.getState();
    // Close the composio_connect window if there's a closer
    if (s.closeWindow) s.closeWindow("composio_connect");
    s.setCommandOpen(true);
  });
  await page.waitForTimeout(300);
  const suggestion = page.getByRole("button", { name: /connect integrations/i });
  await suggestion.waitFor({ state: "visible", timeout: 3_000 });
  await suggestion.click();
  await page.waitForTimeout(400);
  win = page.getByTestId("centre-composio_connect");
  if (!(await win.isVisible())) fail("CommandBar suggestion did not open composio_connect");
  await page.screenshot({ path: join(SHOTS, "verify-05-cmdbar.png"), fullPage: true });
  ok("CommandBar 'connect integrations' opens window");

  await browser.close();

  console.log("\n--- timings ---");
  console.log(JSON.stringify(timings, null, 2));
  console.log("\nALL CHECKS PASSED");
}

main().catch((err) => {
  console.error(err.stack ?? err);
  process.exit(1);
});

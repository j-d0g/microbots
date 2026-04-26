// audit-driver-2.mjs — focused walk-through using window.__store.
// Skips onboarding, drives composio_connect, runs OAuth happy-path with mock.

import pw from "/Users/jordantran/Agemo/microbots/.worktrees/composio-integrations-feat/web/node_modules/playwright/index.js";
const { chromium } = pw;
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SHOTS = path.join(HERE, "screenshots");
const BASE = "http://localhost:3030";
const log = (...a) => console.log("[audit]", ...a);
const shot = async (page, name) => {
  await page.screenshot({ path: path.join(SHOTS, name), fullPage: true });
  log("shot", name);
};

const TOOLKITS = {
  toolkits: [
    { slug: "slack", name: "Slack", auth_config_id: "ac_s", auth_scheme: "OAUTH2", expected_input_fields: [] },
    { slug: "github", name: "GitHub", auth_config_id: "ac_g", auth_scheme: "OAUTH2", expected_input_fields: [] },
    { slug: "gmail", name: "Gmail", auth_config_id: "ac_gm", auth_scheme: "OAUTH2", expected_input_fields: [] },
    { slug: "linear", name: "Linear", auth_config_id: "ac_l", auth_scheme: "OAUTH2", expected_input_fields: [] },
    { slug: "notion", name: "Notion", auth_config_id: "ac_n", auth_scheme: "OAUTH2", expected_input_fields: [] },
    { slug: "perplexityai", name: "Perplexity", auth_config_id: "ac_p", auth_scheme: "API_KEY", expected_input_fields: [{ name: "api_key", display_name: "API Key", description: "pplx-...", type: "string", required: true }] },
  ],
};

let connState = []; // mutated to simulate progression
const oauthEvents = []; // timing log

async function setupMocks(page) {
  await page.route("**/api/composio/toolkits", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(TOOLKITS) }));
  await page.route("**/api/composio/connections*", (route) => {
    oauthEvents.push({ t: Date.now(), evt: "GET /connections", state: JSON.stringify(connState.map(c => c.toolkit + "=" + c.status)) });
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ user_id: "demo", connections: connState }) });
  });
  await page.route("**/api/composio/connect", (route) => {
    oauthEvents.push({ t: Date.now(), evt: "POST /connect" });
    connState = [{ toolkit: "gmail", status: "INITIATED", id: "ca_test" }];
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      redirect_url: `${BASE}/oauth/return?status=success`, connection_id: "ca_test", status: "INITIATED",
    }) });
  });
  await page.route("**/api/composio/connect-key", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ redirect_url: "", connection_id: "ca_pp", status: "ACTIVE" }) }));
  await page.route("**/api/health", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ status: "ok", service: "microbots", surreal: { ok: true }, composio: { ok: true } }) }));
  await page.route("**/api/kg/**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "[]" }));
}

async function run() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => log("pageerror", e.message));
  await setupMocks(page);

  log("nav landing");
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(500);

  // Skip onboarding (clicking SKIP) and confirm canvas visible
  await page.evaluate(() => localStorage.setItem("microbots:onboarding-seen", "1"));
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(500);

  // If onboarding still shows, click skip
  const skip = page.locator("button", { hasText: /^skip$/i }).first();
  if (await skip.count()) {
    await skip.click();
    await page.waitForTimeout(400);
  }
  await shot(page, "10-canvas-empty.png");

  // Probe what's visible on the empty canvas — buttons + visible text.
  const canvasText = await page.locator("body").innerText();
  log("canvas text len:", canvasText.length, "first 200:", canvasText.slice(0, 200).replace(/\n/g, " | "));
  const btns = await page.$$eval("button", (els) =>
    els.map((b) => ({
      text: (b.textContent || "").trim().replace(/\s+/g, " ").slice(0, 60),
      visible: !!(b.offsetParent),
    })).filter(x => x.text && x.text.length < 80));
  log("visible buttons on canvas:", JSON.stringify(btns.filter(b => b.visible).map(b => b.text)));

  // Open composio_connect via window.__store (it's a Zustand bound store)
  log("opening composio_connect via window.__store");
  const openResult = await page.evaluate(() => {
    const s = window.__store;
    if (!s) return { ok: false, err: "no __store" };
    try {
      const before = s.getState().windows?.length ?? 0;
      // Set userId so the empty state doesn't dominate the OAuth-flow shot
      s.getState().setUserId("demo_user");
      s.getState().openWindow("composio_connect");
      const after = s.getState().windows?.length ?? 0;
      return { ok: true, before, after, kinds: s.getState().windows?.map(w => w.kind) };
    } catch (e) { return { ok: false, err: String(e) }; }
  });
  log("openWindow result:", JSON.stringify(openResult));
  await page.waitForTimeout(1200);
  await shot(page, "11-composio-connect-with-user.png");

  // Toggle empty user_id by clearing userId — capture empty state.
  await page.evaluate(() => window.__store.getState().setUserId(null));
  await page.waitForTimeout(400);
  await shot(page, "12-composio-connect-no-user.png");
  // Restore user
  await page.evaluate(() => window.__store.getState().setUserId("demo_user"));
  await page.waitForTimeout(800);

  // OAuth happy path: click Connect on Gmail, simulate popup close + postMessage.
  log("OAuth: click Connect on Gmail");
  // Override window.open to capture the popup URL and simulate the postMessage immediately.
  await page.evaluate(() => {
    window.__lastPopupUrl = null;
    const origOpen = window.open;
    window.open = (url) => {
      window.__lastPopupUrl = url;
      // Simulate the /oauth/return page: post the message back to window
      setTimeout(() => {
        window.postMessage({ kind: "composio-oauth", status: "success" }, window.location.origin);
      }, 80);
      return null;
    };
  });

  const tStart = Date.now();
  // Find Gmail's connect button by row text
  const gmailRow = page.locator('div:has-text("Gmail")').filter({ hasText: "Gmail" }).first();
  // The connect button label includes "connect"
  const connectBtn = page
    .locator('button', { hasText: /^connect$/i })
    .filter({ has: page.locator('svg') })
    .nth(2); // gmail is third in the ordered list (slack, github, gmail, ...)
  // More robust: locate the Gmail container and click its connect button.
  await page.evaluate(() => {
    const all = Array.from(document.querySelectorAll("div")).filter((d) =>
      /font-mono.*text-\[12px\]/.test(d.className || ""));
    const gmailLabel = Array.from(document.querySelectorAll("p"))
      .find((p) => p.textContent?.trim() === "Gmail");
    if (!gmailLabel) return null;
    const row = gmailLabel.closest("div.rounded.border");
    if (!row) return null;
    const btn = row.querySelector("button");
    btn?.click();
    return "clicked";
  });
  await page.waitForTimeout(150);
  await shot(page, "13-after-connect-click.png");
  oauthEvents.push({ t: Date.now() - tStart, evt: "post-click +ms" });

  // Now flip mock to ACTIVE so the next poll lands a connected state.
  connState = [{ toolkit: "gmail", status: "ACTIVE", id: "ca_test" }];
  // Wait for polling tick + postMessage handler to refetch.
  await page.waitForTimeout(3500);
  await shot(page, "14-after-active.png");
  oauthEvents.push({ t: Date.now() - tStart, evt: "post-active +ms" });

  // Inspect store
  const finalState = await page.evaluate(() => ({
    connections: window.__store.getState().connections,
    userId: window.__store.getState().userId,
  }));
  log("final store state:", JSON.stringify(finalState));

  // Failure-path probe: route /connect to 502 and click again on Slack
  await page.route("**/api/composio/connect", (route) =>
    route.fulfill({ status: 502, contentType: "application/json", body: JSON.stringify({ detail: "upstream is down" }) }));
  await page.evaluate(() => {
    const slackLabel = Array.from(document.querySelectorAll("p"))
      .find((p) => p.textContent?.trim() === "Slack");
    const row = slackLabel?.closest("div.rounded.border");
    row?.querySelector("button")?.click();
  });
  await page.waitForTimeout(800);
  await shot(page, "15-error-state.png");

  // API-key path — Perplexity
  await page.evaluate(() => {
    const ppl = Array.from(document.querySelectorAll("p"))
      .find((p) => p.textContent?.trim() === "Perplexity");
    if (!ppl) return;
    ppl.scrollIntoView();
  });
  await page.waitForTimeout(300);
  await shot(page, "16-perplexity-api-key-form.png");

  await browser.close();
  log("\nTIMING:");
  oauthEvents.forEach((e) => log(JSON.stringify(e)));
  log("done");
}

run().catch((e) => { console.error(e); process.exit(1); });

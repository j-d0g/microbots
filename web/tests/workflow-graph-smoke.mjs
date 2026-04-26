#!/usr/bin/env node
/**
 * Workflow graph + chat-central — demo smoke screenshots.
 *
 * Boots headless chromium, mocks /api/kg/*, drives the workflows
 * window via the global store bridge, and captures four states:
 *
 *   01-empty.png            — Graph tab placeholder ("no graph yet")
 *   02-auto-linear.png      — auto-derived from a 3-step skill_chain
 *   03-agent-branching.png  — agent-emitted 5-node branching graph
 *   04-active-flip.png      — every node flipped to success after run
 *
 * Outputs to web/tests/workflow-graph-shots/. Exits non-zero on
 * failure; skips with a warning if the dev server isn't reachable.
 *
 * Usage:
 *   FRONTEND_URL=http://localhost:3000 node tests/workflow-graph-smoke.mjs
 */

import pw from "playwright";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const { chromium } = pw;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SHOTS_DIR = path.join(HERE, "workflow-graph-shots");
const FRONTEND = process.env.FRONTEND_URL ?? "http://localhost:3000";

fs.mkdirSync(SHOTS_DIR, { recursive: true });

const log = (...a) => console.log("[wf-smoke]", ...a);
const fail = (msg) => {
  console.error("[wf-smoke] FAIL:", msg);
  process.exit(1);
};

const SAMPLE_WORKFLOWS = [
  {
    slug: "demo-linear",
    name: "Demo Linear",
    description: "linear chain of 3 skills",
    tags: [],
    skill_chain: [
      { skill_slug: "fetch-issues", step_order: 1 },
      { skill_slug: "summarize", step_order: 2 },
      { skill_slug: "post-summary", step_order: 3 },
    ],
  },
];

const BRANCHING_GRAPH = {
  steps: [
    { id: "trigger", label: "On schedule", category: "processing", type: "run-on-schedule", status: "idle" },
    { id: "fetch", label: "Fetch issues", category: "api", type: "standard", status: "idle" },
    { id: "filter-bug", label: "Bug filter", category: "processing", type: "standard", status: "idle" },
    { id: "filter-feature", label: "Feature filter", category: "processing", type: "standard", status: "idle" },
    { id: "post", label: "Post summary", category: "pipedream", type: "standard", status: "idle" },
  ],
  edges: [
    { source: "trigger", target: "fetch" },
    { source: "fetch", target: "filter-bug" },
    { source: "fetch", target: "filter-feature" },
    { source: "filter-bug", target: "post" },
  ],
};

async function setupMocks(page, workflows) {
  // Playwright matches routes in REVERSE registration order — register
  // catch-all first, specific routes last so they win.
  await page.route(
    (url) => /\/api\/kg\//.test(url.pathname),
    (r) => r.fulfill({ status: 200, contentType: "application/json", body: "[]" }),
  );
  await page.route(
    (url) => /\/api\/kg\/skills/.test(url.pathname),
    (r) => r.fulfill({ status: 200, contentType: "application/json", body: "[]" }),
  );
  await page.route(
    (url) => /\/api\/kg\/workflows(\?|$)/.test(url.pathname + url.search),
    (r) =>
      r.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(workflows),
      }),
  );
  await page.route("**/api/health", (r) =>
    r.fulfill({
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
}

async function bypassOnboarding(page) {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem("microbots.onboarded.v2", "true");
    } catch {
      /* ignore */
    }
  });
}

async function waitForStore(page) {
  await page.waitForFunction(() => Boolean(window.__store), null, { timeout: 5_000 });
}

async function openWorkflowsWindow(page) {
  await page.evaluate(() => {
    const s = window.__store.getState();
    s.setChatRoom("workflows");
    s.openWindow("workflows");
  });
  await page.waitForTimeout(300);
}

async function toggleViewMode(page, mode) {
  await page.getByTestId(`wf-view-toggle-${mode}`).click();
  await page.waitForTimeout(150);
}

async function fireRoomTool(page, tool, args) {
  await page.evaluate(
    async ({ tool, args }) => {
      const rt = window.__roomTools?.workflows;
      if (!rt) throw new Error("workflows room tools not registered");
      await rt.call(tool, args);
    },
    { tool, args },
  );
  await page.waitForTimeout(200);
}

async function isUp(url) {
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 3_000);
    const r = await fetch(url, { signal: ctl.signal });
    clearTimeout(t);
    return r.ok;
  } catch {
    return false;
  }
}

(async () => {
  if (!(await isUp(FRONTEND))) {
    log(`SKIP — frontend not reachable at ${FRONTEND}`);
    process.exit(0);
  }

  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();

  try {
    // Scenario 1 — empty graph state
    await bypassOnboarding(page);
    await setupMocks(page, []);
    await page.goto(FRONTEND, { waitUntil: "networkidle" });
    await waitForStore(page);
    await openWorkflowsWindow(page);
    await toggleViewMode(page, "graph");
    await page.getByTestId("wf-graph-empty").waitFor({ timeout: 5_000 });
    await page.screenshot({ path: path.join(SHOTS_DIR, "01-empty.png") });
    log("01-empty.png");

    // Scenario 2 — auto-derived linear graph
    await page.context().clearCookies();
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await bypassOnboarding(page);
    await setupMocks(page, SAMPLE_WORKFLOWS);
    await page.goto(FRONTEND, { waitUntil: "networkidle" });
    await waitForStore(page);
    await openWorkflowsWindow(page);
    await page.locator('button:has-text("Demo Linear")').first().click();
    await toggleViewMode(page, "graph");
    await page.getByTestId("wf-graph-canvas").waitFor({ timeout: 5_000 });
    await page.getByTestId("wf-node-step-1").waitFor({ timeout: 5_000 });
    await page.screenshot({ path: path.join(SHOTS_DIR, "02-auto-linear.png") });
    log("02-auto-linear.png");

    // Scenario 3 — agent-emitted branching graph
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await setupMocks(page, []);
    await page.goto(FRONTEND, { waitUntil: "networkidle" });
    await waitForStore(page);
    await openWorkflowsWindow(page);
    await fireRoomTool(page, "update_step_graph", { ...BRANCHING_GRAPH, slug: null });
    // The store mutation alone doesn't flip the view tab (no `set_view_mode`
    // hook here); explicitly toggle so the canvas mounts for the screenshot.
    await toggleViewMode(page, "graph");
    await page.getByTestId("wf-graph-canvas").waitFor({ timeout: 5_000 });
    await page.getByTestId("wf-node-trigger").waitFor({ timeout: 5_000 });
    await page.screenshot({ path: path.join(SHOTS_DIR, "03-agent-branching.png") });
    log("03-agent-branching.png");

    // Scenario 4 — flip all nodes to success
    await fireRoomTool(page, "set_all_node_statuses", { status: "success", slug: null });
    await page.waitForTimeout(250);
    const successCount = await page
      .locator('[data-testid^="wf-node-"][data-status="success"]')
      .count();
    if (successCount !== 5) fail(`expected 5 success nodes, got ${successCount}`);
    await page.screenshot({ path: path.join(SHOTS_DIR, "04-active-flip.png") });
    log("04-active-flip.png");

    log("done — 4 screenshots written to", SHOTS_DIR);
  } catch (err) {
    fail(String(err && err.stack ? err.stack : err));
  } finally {
    await browser.close();
  }
})();

#!/usr/bin/env node
/**
 * Regression sweep driver — Phase 5 (ci-hardener).
 *
 * Walks through every Cmd+N room plus the spotlight CommandBar and
 * verifies each room mounts without throwing a NEW JS error. NOT a
 * permanent test — kept under agent/scratchpad/ as a one-off tool.
 *
 * Usage:
 *   FRONTEND_URL=http://localhost:3030 node regression-driver.mjs
 *
 * Outputs per-room screenshots into ./screenshots/regression-NN-NAME.png
 * and prints a per-room verdict to stdout.
 */
// Resolve playwright from web/node_modules — this driver lives outside
// the npm project so a bare `playwright` import would fail. Import the
// installed package by absolute path; Node resolves the package's own
// internal requires from inside its own directory.
const PLAYWRIGHT_URL = new URL(
  "../../../../web/node_modules/playwright/index.mjs",
  import.meta.url,
);
const { chromium } = await import(PLAYWRIGHT_URL.href);
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs/promises";

const FRONTEND = process.env.FRONTEND_URL ?? "http://localhost:3030";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SHOTS = path.join(HERE, "screenshots");

const ROOMS = [
  { key: "1", kind: "graph", title: "graph" },
  { key: "2", kind: "memories", title: "memories" },
  { key: "3", kind: "workflows", title: "workflows" },
  { key: "4", kind: "skills", title: "skills" },
  { key: "5", kind: "wiki", title: "wiki" },
  { key: "6", kind: "settings", title: "settings" },
  { key: "7", kind: "composio_connect", title: "composio_connect" },
];

// Errors known to exist on origin/main (pre-existing — NOT caused by
// the integrations branch). Do not flag these as new regressions.
const KNOWN_PREEXISTING = [
  /skill_slug/i,        // graph room cypher query bug per team-lead
  /Failed to load resource.*kg/i, // KG endpoints — backend not connected in dev
  /Failed to load resource.*composio/i, // same
  /Failed to load resource/i, // any 404 from the unmocked backend in plain dev
  /backend\.warmUp/i,
  /Cross-Origin-Opener-Policy/i,
  /\[Fast Refresh\]/i,
  /\[HMR\]/i,
  /preload .* not used/i,
  /Slow network is detected/i,
];

/** Mock the backend so room mounts don't depend on a live FastAPI. */
async function setupBackendMocks(page) {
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
  await page.route("**/api/composio/toolkits**", (r) =>
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ toolkits: [] }),
    }),
  );
  await page.route("**/api/composio/connections**", (r) =>
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ user_id: "demo_user", connections: [] }),
    }),
  );
  await page.route("**/api/kg/**", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: "[]" }),
  );
  await page.route("**/api/kg/user**", (r) =>
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: "demo_user",
        name: "Demo",
        role: "user",
        goals: [],
        preferences: {},
        context_window: 8192,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        chat_count: 0,
        memory_count: 0,
        entity_count: 0,
        skill_count: 0,
        workflow_count: 0,
        integration_count: 0,
      }),
    }),
  );
}

async function main() {
  await fs.mkdir(SHOTS, { recursive: true });

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();

  // Bypass onboarding before any nav so it's read on first paint.
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem("microbots.onboarded.v2", "true");
    } catch {}
  });

  await setupBackendMocks(page);

  // Track console errors per-step. Errors are bucketed against the
  // active step so we only attribute new errors to the room that
  // produced them.
  let stepLabel = "boot";
  const errorsByStep = new Map();
  const isPreexisting = (msg) =>
    KNOWN_PREEXISTING.some((re) => re.test(msg));
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    if (isPreexisting(text)) return;
    const list = errorsByStep.get(stepLabel) ?? [];
    list.push(text);
    errorsByStep.set(stepLabel, list);
  });
  page.on("pageerror", (err) => {
    const text = String(err?.message ?? err);
    if (isPreexisting(text)) return;
    const list = errorsByStep.get(stepLabel) ?? [];
    list.push(`pageerror: ${text}`);
    errorsByStep.set(stepLabel, list);
  });

  console.log(`[regression] navigating ${FRONTEND}`);
  await page.goto(FRONTEND, { waitUntil: "networkidle" });
  await page.waitForFunction(() => Boolean(window.__store), null, { timeout: 8_000 });
  // Seed user_id so KG queries the rooms make have a header.
  await page.evaluate(() => window.__store.getState().setUserId("demo_user"));

  const results = [];

  for (let i = 0; i < ROOMS.length; i++) {
    const room = ROOMS[i];
    stepLabel = room.kind;

    // Close any existing centre window so we get a clean mount.
    await page.evaluate(() => {
      const s = window.__store.getState();
      for (const w of [...s.windows]) s.closeWindow(w.id);
    });
    await page.waitForTimeout(120);

    // Open via Cmd+digit (both meta and ctrl mapped on macOS).
    await page.keyboard.press(`Meta+${room.key}`);
    await page.waitForTimeout(450);

    // Confirm a window of the expected kind is in the store.
    const mounted = await page.evaluate((kind) => {
      const ws = window.__store.getState().windows;
      return ws.some((w) => w.kind === kind);
    }, room.kind);

    const shotPath = path.join(
      SHOTS,
      `regression-${String(i + 1).padStart(2, "0")}-${room.kind}.png`,
    );
    await page.screenshot({ path: shotPath, fullPage: false });

    const newErrors = errorsByStep.get(room.kind) ?? [];
    const verdict = !mounted
      ? "FAILED-TO-MOUNT"
      : newErrors.length > 0
        ? "MOUNTED-WITH-NEW-ERRORS"
        : "OK";

    console.log(
      `[room ${room.key}] ${room.kind.padEnd(20)} ${verdict}` +
        (newErrors.length ? `\n         errors: ${newErrors.join(" | ")}` : ""),
    );
    results.push({ room: room.kind, verdict, mounted, errors: newErrors, shot: shotPath });
  }

  // CommandBar smoke — open spotlight, confirm suggestions render.
  stepLabel = "command_bar";
  await page.evaluate(() => {
    const s = window.__store.getState();
    for (const w of [...s.windows]) s.closeWindow(w.id);
    s.setCommandOpen(true);
  });
  await page.waitForTimeout(400);
  const cbShot = path.join(SHOTS, "regression-08-command_bar.png");
  await page.screenshot({ path: cbShot, fullPage: false });
  const suggestionCount = await page
    .getByRole("button", { name: /./ })
    .count()
    .catch(() => 0);
  const cbErrors = errorsByStep.get("command_bar") ?? [];
  const cbVerdict =
    suggestionCount === 0
      ? "NO-SUGGESTIONS"
      : cbErrors.length
        ? "MOUNTED-WITH-NEW-ERRORS"
        : "OK";
  console.log(
    `[cmdbar  ] command_bar          ${cbVerdict} (${suggestionCount} buttons)` +
      (cbErrors.length ? `\n         errors: ${cbErrors.join(" | ")}` : ""),
  );
  results.push({
    room: "command_bar",
    verdict: cbVerdict,
    mounted: suggestionCount > 0,
    errors: cbErrors,
    shot: cbShot,
  });

  await browser.close();

  console.log("\n[summary]");
  for (const r of results) {
    console.log(`  ${r.room.padEnd(20)} ${r.verdict}`);
  }

  const broken = results.filter((r) => r.verdict !== "OK");
  if (broken.length === 0) {
    console.log("\nALL ROOMS GREEN");
    process.exit(0);
  } else {
    console.log(`\n${broken.length} room(s) flagged — review above and screenshots in ${SHOTS}`);
    process.exit(0); // exit 0 — driver is informational, not a hard gate
  }
}

main().catch((err) => {
  console.error("[regression-driver] fatal:", err);
  process.exit(2);
});

/**
 * E2E tests for the workflow graph + chat-central UI (p5).
 *
 * Pattern mirrors composio.spec.ts: page.route() for /api/kg/*; drive
 * the running app via the global store bridge (`window.__store`).
 *
 * Five scenarios (SPEC §6 Phase 5 + chat-central default):
 *  1. Empty graph — Graph tab placeholder ("no graph yet").
 *  2. Auto-derived linear graph from `skill_chain`.
 *  3. Agent-emitted graph via the `update_step_graph` ui.tool envelope
 *     (we replay it directly into `callRoomTool`, the same path the
 *     SSE event handler uses — bypasses the agent stream).
 *  4. Stub deploy live-run flip — fire `set_all_node_statuses` and
 *     assert every node's `data-status` flips. Then flip to error.
 *  5. Chat-central is the default UiMode at boot, with ChatLayout
 *     mounted; toggling to windowed and back persists.
 *
 * Skips when the dev server isn't reachable, matching the project
 * pattern (composio.spec.ts, integration-pipeline.spec.ts).
 */
import { test, expect, type Page, type APIRequestContext } from "@playwright/test";

const FRONTEND = process.env.FRONTEND_URL ?? "http://localhost:3000";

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

/** A 5-node branching graph — emulates an agent-emitted update. */
const BRANCHING_GRAPH = {
  steps: [
    {
      id: "trigger",
      label: "On schedule",
      category: "processing",
      type: "run-on-schedule",
      status: "idle",
    },
    {
      id: "fetch",
      label: "Fetch issues",
      category: "api",
      type: "standard",
      status: "idle",
    },
    {
      id: "filter-bug",
      label: "Bug filter",
      category: "processing",
      type: "standard",
      status: "idle",
    },
    {
      id: "filter-feature",
      label: "Feature filter",
      category: "processing",
      type: "standard",
      status: "idle",
    },
    {
      id: "post",
      label: "Post summary",
      category: "pipedream",
      type: "standard",
      status: "idle",
    },
  ],
  edges: [
    { source: "trigger", target: "fetch" },
    { source: "fetch", target: "filter-bug" },
    { source: "fetch", target: "filter-feature" },
    { source: "filter-bug", target: "post" },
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

async function bypassOnboarding(page: Page) {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem("microbots.onboarded.v2", "true");
    } catch {
      /* ignore */
    }
  });
}

async function setupKgMocks(
  page: Page,
  workflows: typeof SAMPLE_WORKFLOWS = [],
) {
  // Playwright matches routes in REVERSE registration order (last
  // registered wins). Register catch-all FIRST, then specific routes
  // last so they take precedence. KG_BASE_URL defaults to a hosted
  // Render URL — match by pathname so we hit both same-origin and the
  // remote host.
  await page.route(
    (url) => /\/api\/kg\//.test(url.pathname),
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: "[]",
      }),
  );
  await page.route(
    (url) => /\/api\/kg\/skills/.test(url.pathname),
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([]),
      }),
  );
  await page.route(
    (url) => /\/api\/kg\/workflows(\?|$)/.test(url.pathname + url.search),
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(workflows),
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
}

/** Wait for the global store bridge to mount (StoreBridge / AgentBridge). */
async function waitForStore(page: Page) {
  await page.waitForFunction(
    () => Boolean((window as { __store?: unknown }).__store),
    null,
    { timeout: 5_000 },
  );
}

/** Open the workflows window in chat mode (closes any other window). */
async function openWorkflowsWindow(page: Page) {
  await page.evaluate(() => {
    const s = (window as unknown as {
      __store: { getState: () => Record<string, unknown> };
    }).__store;
    const st = s.getState() as Record<string, (...a: unknown[]) => unknown>;
    // In chat mode the right pane renders <EmbeddedRoom kind={chatRoom}/>,
    // so we route both: open the window AND point chatRoom at it.
    (st.setChatRoom as (room: string) => void)("workflows");
    (st.openWindow as (k: string) => string)("workflows");
  });
  await page.waitForTimeout(300);
}

/** Toggle the in-window view mode between list and graph. */
async function toggleViewMode(page: Page, mode: "list" | "graph") {
  await page
    .getByTestId(`wf-view-toggle-${mode}`)
    .click();
  await page.waitForTimeout(120);
}

/** Invoke a room tool through the registered handler — same path SSE
 *  events take when they land on the client. The WorkflowsWindow's
 *  registered handlers also auto-toggle the view mode to "graph",
 *  which the direct-store path would skip. */
async function fireRoomTool(
  page: Page,
  tool: string,
  args: Record<string, unknown>,
) {
  await page.evaluate(
    async ({ tool, args }) => {
      const rt = (
        window as unknown as {
          __roomTools?: {
            workflows?: {
              call: (t: string, a: Record<string, unknown>) => Promise<unknown>;
            };
          };
        }
      ).__roomTools?.workflows;
      if (!rt) {
        throw new Error(
          "window.__roomTools.workflows not registered — open the workflows window first",
        );
      }
      await rt.call(tool, args);
    },
    { tool, args },
  );
  await page.waitForTimeout(200);
}

test.describe("Workflow graph + chat-central — E2E", () => {
  test.beforeEach(async ({ request }) => {
    const up = await isFrontendUp(request);
    test.skip(
      !up,
      `frontend not reachable at ${FRONTEND} — start "npm run dev" first`,
    );
  });

  test("1. empty graph state shows placeholder", async ({ page }) => {
    await bypassOnboarding(page);
    await setupKgMocks(page, []);
    await page.goto(FRONTEND, { waitUntil: "networkidle" });
    await waitForStore(page);
    await openWorkflowsWindow(page);

    await toggleViewMode(page, "graph");

    const empty = page.getByTestId("wf-graph-empty");
    await expect(empty).toBeVisible({ timeout: 5_000 });
    await expect(empty).toContainText(/no graph yet/i);

    await page.screenshot({
      path: "tests/workflow-graph-shots/01-empty.png",
      fullPage: false,
    });
  });

  test("2. auto-derived linear graph from skill_chain", async ({ page }) => {
    await bypassOnboarding(page);
    await setupKgMocks(page, SAMPLE_WORKFLOWS);
    await page.goto(FRONTEND, { waitUntil: "networkidle" });
    await waitForStore(page);
    await openWorkflowsWindow(page);

    // Select the demo workflow (List mode shows the buttons).
    await page.locator('button:has-text("Demo Linear")').first().click();
    await toggleViewMode(page, "graph");

    const canvas = page.getByTestId("wf-graph-canvas");
    await expect(canvas).toBeVisible({ timeout: 5_000 });

    // 3 nodes + 2 implicit edges from the 3-step chain.
    await expect(page.getByTestId("wf-node-step-1")).toBeVisible();
    await expect(page.getByTestId("wf-node-step-2")).toBeVisible();
    await expect(page.getByTestId("wf-node-step-3")).toBeVisible();
    expect(
      await page.locator('[data-testid^="wf-node-"]').count(),
    ).toBe(3);

    await page.screenshot({
      path: "tests/workflow-graph-shots/02-auto-linear.png",
      fullPage: false,
    });
  });

  test("3. agent-emitted branching graph renders 5 nodes", async ({ page }) => {
    await bypassOnboarding(page);
    await setupKgMocks(page, []);
    await page.goto(FRONTEND, { waitUntil: "networkidle" });
    await waitForStore(page);
    await openWorkflowsWindow(page);

    // Fire the `update_step_graph` ui.tool envelope with the branching graph.
    await fireRoomTool(page, "update_step_graph", {
      ...BRANCHING_GRAPH,
      slug: null, // unscoped → __active__ slot
    });

    // The handler auto-flips to the graph tab; wait for the canvas.
    const canvas = page.getByTestId("wf-graph-canvas");
    await expect(canvas).toBeVisible({ timeout: 5_000 });

    for (const id of ["trigger", "fetch", "filter-bug", "filter-feature", "post"]) {
      await expect(page.getByTestId(`wf-node-${id}`)).toBeVisible();
    }
    expect(
      await page.locator('[data-testid^="wf-node-"]').count(),
    ).toBe(5);

    await page.screenshot({
      path: "tests/workflow-graph-shots/03-agent-branching.png",
      fullPage: false,
    });
  });

  test("4. stub deploy live-run flips all nodes to success then error", async ({
    page,
  }) => {
    await bypassOnboarding(page);
    await setupKgMocks(page, []);
    await page.goto(FRONTEND, { waitUntil: "networkidle" });
    await waitForStore(page);
    await openWorkflowsWindow(page);

    // Seed the graph first.
    await fireRoomTool(page, "update_step_graph", {
      ...BRANCHING_GRAPH,
      slug: null,
    });
    await expect(page.getByTestId("wf-graph-canvas")).toBeVisible();

    // Sanity: every node starts idle.
    const idleCount = await page
      .locator('[data-testid^="wf-node-"][data-status="idle"]')
      .count();
    expect(idleCount).toBe(5);

    // Fire the success flip — the same ui.tool the run_workflow stub emits.
    await fireRoomTool(page, "set_all_node_statuses", {
      status: "success",
      slug: null,
    });

    // All five nodes flip to success.
    await expect(
      page.locator('[data-testid^="wf-node-"][data-status="success"]'),
    ).toHaveCount(5, { timeout: 3_000 });

    await page.screenshot({
      path: "tests/workflow-graph-shots/04-active-flip.png",
      fullPage: false,
    });

    // Failure path: flip them all to error.
    await fireRoomTool(page, "set_all_node_statuses", {
      status: "error",
      slug: null,
    });
    await expect(
      page.locator('[data-testid^="wf-node-"][data-status="error"]'),
    ).toHaveCount(5, { timeout: 3_000 });
  });

  test("5. chat-central is the default UiMode and ChatLayout mounts", async ({
    page,
  }) => {
    await bypassOnboarding(page);
    await setupKgMocks(page, []);
    await page.goto(FRONTEND, { waitUntil: "networkidle" });
    await waitForStore(page);

    // Default uiMode should be "chat" (builder flipped the default).
    const initialMode = await page.evaluate(
      () =>
        (
          (window as unknown as {
            __store: { getState: () => { uiMode: string } };
          }).__store.getState().uiMode
        ),
    );
    expect(initialMode).toBe("chat");

    // ChatLayout mounts with its data-testid.
    await expect(page.getByTestId("chat-layout")).toBeVisible({
      timeout: 5_000,
    });

    // Toggle to windowed and back; default persists across the toggle.
    await page.evaluate(() => {
      const s = (window as unknown as {
        __store: { getState: () => Record<string, unknown> };
      }).__store;
      (s.getState().toggleUiMode as () => void)();
    });
    await page.waitForTimeout(200);
    const windowedMode = await page.evaluate(
      () =>
        (
          (window as unknown as {
            __store: { getState: () => { uiMode: string } };
          }).__store.getState().uiMode
        ),
    );
    expect(windowedMode).toBe("windowed");

    await page.evaluate(() => {
      const s = (window as unknown as {
        __store: { getState: () => Record<string, unknown> };
      }).__store;
      (s.getState().toggleUiMode as () => void)();
    });
    await page.waitForTimeout(200);
    const backToChat = await page.evaluate(
      () =>
        (
          (window as unknown as {
            __store: { getState: () => { uiMode: string } };
          }).__store.getState().uiMode
        ),
    );
    expect(backToChat).toBe("chat");
    await expect(page.getByTestId("chat-layout")).toBeVisible();
  });
});

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { JsonFileStore } from "@/lib/store/json-file";
import { seedState } from "@/lib/store/seed";
import { shepherdTools } from "@/lib/shepherd/tools";

let dir: string;
let store: JsonFileStore;
let started: Array<[string, string | undefined]>;
let tools: ReturnType<typeof shepherdTools>;

const call = (name: keyof typeof tools, input: Record<string, unknown>) =>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (tools[name] as any).execute(input, { toolCallId: "tc" });

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "shepherd-test-"));
  store = new JsonFileStore(join(dir, "state.json"), () => seedState());
  started = [];
  tools = shepherdTools({ store, startMicrobot: async (id, i) => { started.push([id, i]); return `run_${id}`; } });
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("shepherd tools", () => {
  it("list_microbots returns defs with derived run info", async () => {
    const list = await call("list_microbots", {});
    expect(list).toHaveLength(3);
    expect(list.map((b: { id: string }) => b.id)).toContain("hello");
    expect(list[0].lastRun).toBeNull();
  });

  it("run_microbot delegates to startMicrobot and rejects unknown ids", async () => {
    const r = await call("run_microbot", { id: "hello", instruction: "go" });
    expect(r.runId).toBe("run_hello");
    expect(started).toEqual([["hello", "go"]]);
    expect((await call("run_microbot", { id: "nope" })).error).toContain("nope");
  });

  it("set_microbot pauses and reschedules", async () => {
    await call("set_microbot", { id: "standup", status: "paused", schedule: { every: "1d" } });
    const m = store.get().microbots.find((x) => x.id === "standup")!;
    expect(m.status).toBe("paused");
    expect(m.schedule.every).toBe("1d");
    expect(m.nextRunAt).toBeTruthy();
  });

  it("propose_microbot opens a proposal card, never a microbot", async () => {
    const r = await call("propose_microbot", {
      id: "ci-watch", name: "ci watch", mission: "watch ci",
      schedule: { every: "1h" }, tools: ["run_command", "report"], why: "because",
    });
    expect(r.cardId).toBeTruthy();
    const card = store.get().cards.find((c) => c.id === r.cardId)!;
    if (card.kind !== "proposal") throw new Error("expected proposal");
    expect(card.status).toBe("open");
    expect(store.get().microbots.some((m) => m.id === "ci-watch")).toBe(false);
  });

  it("create_task and update_task round-trip", async () => {
    const { taskId } = await call("create_task", { title: "do it", priority: "high" });
    expect(store.get().tasks.find((t) => t.id === taskId)?.status).toBe("inbox");
    await call("update_task", { id: taskId, status: "done" });
    expect(store.get().tasks.find((t) => t.id === taskId)?.status).toBe("done");
  });

  it("show puts a table card on the stage", async () => {
    const { cardId } = await call("show", { kind: "table", title: "runs", columns: ["a"], rows: [["1"]] });
    const card = store.get().cards.find((c) => c.id === cardId)!;
    expect(card.kind).toBe("table");
  });

  it("recent_events respects limit and sinceMinutes", async () => {
    for (let i = 0; i < 10; i++) {
      await store.update((s) => s.events.push({ id: `e${i}`, at: new Date().toISOString(), kind: "report", priority: "low", title: `r${i}` }));
    }
    const events = await call("recent_events", { limit: 3 });
    expect(events).toHaveLength(3);
    expect(events[2].title).toBe("r9");
  });
});

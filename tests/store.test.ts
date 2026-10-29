import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { JsonFileStore } from "@/lib/store/json-file";
import { seedState } from "@/lib/store/seed";
import { uid } from "@/lib/store/store";

let dir: string | undefined;
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = undefined;
});

function makeStore(seed?: boolean) {
  dir = mkdtempSync(join(tmpdir(), "microbots-test-"));
  const path = join(dir, "state.json");
  return { store: new JsonFileStore(path, seed ? () => seedState() : undefined), path };
}

describe("JsonFileStore", () => {
  it("seeds when the file is missing", () => {
    const { store, path } = makeStore(true);
    expect(store.get().microbots.map((m) => m.id)).toEqual(["hello", "pr-shepherd", "standup"]);
    const onDisk = JSON.parse(readFileSync(path, "utf8"));
    expect(onDisk.microbots).toHaveLength(3);
  });

  it("persists updates and notifies watchers", async () => {
    const { store } = makeStore();
    let seen = 0;
    store.watch(() => seen++);
    await store.update((s) => {
      s.tasks.push({ id: uid("task"), title: "t", status: "inbox", priority: "low", createdAt: "", updatedAt: "" });
    });
    expect(store.get().tasks).toHaveLength(1);
    expect(seen).toBe(1);
  });

  it("caps events at 500 and runs at 200", async () => {
    const { store } = makeStore();
    await store.update((s) => {
      for (let i = 0; i < 600; i++) s.events.push({ id: `e${i}`, at: "", kind: "report", priority: "low", title: "x" });
      for (let i = 0; i < 250; i++) s.runs.push({ id: `r${i}`, microbotId: "m", status: "done", startedAt: "" });
    });
    expect(store.get().events).toHaveLength(500);
    expect(store.get().events[0].id).toBe("e100");
    expect(store.get().runs).toHaveLength(200);
  });

  it("serialises concurrent updates", async () => {
    const { store } = makeStore();
    await Promise.all(
      Array.from({ length: 20 }, (_, i) => store.update((s) => {
        s.tasks.push({ id: `t${i}`, title: "t", status: "inbox", priority: "low", createdAt: "", updatedAt: "" });
      })),
    );
    expect(store.get().tasks).toHaveLength(20);
  });
});

import { describe, expect, it } from "vitest";
import { todayItems } from "@/lib/store/rank";
import { emptyState } from "@/lib/store/types";

const now = Date.now();
const iso = (minAgo: number) => new Date(now - minAgo * 60_000).toISOString();

function stateWith(): ReturnType<typeof emptyState> {
  const s = emptyState();
  s.tasks.push(
    { id: "w", title: "q", status: "waiting", priority: "low", ask: { token: "t", question: "pick one", options: ["a", "b"] }, createdAt: iso(5), updatedAt: iso(5) },
    { id: "hi", title: "high inbox", status: "inbox", priority: "high", createdAt: iso(5), updatedAt: iso(5) },
    { id: "lo", title: "low inbox", status: "inbox", priority: "low", createdAt: iso(5), updatedAt: iso(5) },
  );
  s.events.push(
    { id: "r1", at: iso(60), kind: "report", priority: "high", title: "urgent report" },
    { id: "r2", at: iso(60), kind: "report", priority: "low", title: "noise" },
    { id: "r3", at: iso(60 * 30), kind: "report", priority: "high", title: "stale report" },
  );
  return s;
}

describe("todayItems", () => {
  it("orders asks first, then tasks by priority, then reports", () => {
    const items = todayItems(stateWith(), now);
    expect(items[0].kind).toBe("ask");
    expect(items[1].id).toBe("task:hi");
    expect(items.map((i) => i.id)).toContain("report:r1");
  });

  it("excludes low-priority reports and reports older than 24h", () => {
    const ids = todayItems(stateWith(), now).map((i) => i.id);
    expect(ids).not.toContain("report:r2");
    expect(ids).not.toContain("report:r3");
  });
});

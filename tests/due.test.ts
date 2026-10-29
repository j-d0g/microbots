import { describe, expect, it } from "vitest";
import { selectDueMicrobots } from "@/lib/due";
import { emptyState } from "@/lib/store/types";
import { seedState } from "@/lib/store/seed";

const now = Date.now();

describe("selectDueMicrobots", () => {
  it("starts scheduled idle bots with no nextRunAt, skips manual", () => {
    const s = seedState();
    expect(selectDueMicrobots(s, now).sort()).toEqual(["pr-shepherd", "standup"]);
  });

  it("skips paused bots and bots with a live run", () => {
    const s = seedState();
    const standup = s.microbots.find((m) => m.id === "standup")!;
    standup.status = "paused";
    s.runs.push({ id: "r", microbotId: "pr-shepherd", status: "waiting", startedAt: "" });
    expect(selectDueMicrobots(s, now)).toEqual([]);
  });

  it("skips bots whose nextRunAt is in the future", () => {
    const s = seedState();
    for (const m of s.microbots) m.nextRunAt = new Date(now + 60_000).toISOString();
    expect(selectDueMicrobots(s, now)).toEqual([]);
  });
});

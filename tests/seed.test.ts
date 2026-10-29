import { describe, expect, it } from "vitest";
import { seedState } from "@/lib/store/seed";
import type { MicrobotTool } from "@/lib/store/types";

const VALID: MicrobotTool[] = ["run_command", "web_fetch", "create_task", "report", "ask_user"];

describe("seedState", () => {
  it("has unique ids, valid tools, and a report tool on every bot", () => {
    const s = seedState();
    const ids = s.microbots.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const m of s.microbots) {
      expect(m.mission.length).toBeGreaterThan(20);
      for (const t of m.tools) expect(VALID).toContain(t);
      expect(m.tools).toContain("report");
    }
  });
});

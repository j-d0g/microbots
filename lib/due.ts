import type { State } from "@/lib/store/types";

export function selectDueMicrobots(state: State, now = Date.now()): string[] {
  const busy = new Set(state.runs.filter((r) => r.status === "running" || r.status === "waiting").map((r) => r.microbotId));
  return state.microbots
    .filter((m) =>
      m.status === "idle" &&
      m.schedule.every !== "manual" &&
      !busy.has(m.id) &&
      (!m.nextRunAt || new Date(m.nextRunAt).getTime() <= now),
    )
    .map((m) => m.id);
}

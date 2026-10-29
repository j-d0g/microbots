import type { PublicState } from "@/lib/hooks/use-mission-state";
import type { Microbot, Run } from "@/lib/store/types";

export type BotColumn = "running" | "needs you" | "paused" | "idle";

export function lastRun(state: PublicState, microbotId: string): Run | undefined {
  return [...state.runs].reverse().find((r) => r.microbotId === microbotId);
}

export function botColumn(state: PublicState, m: Microbot): BotColumn {
  const runs = state.runs.filter((r) => r.microbotId === m.id);
  if (runs.some((r) => r.status === "running")) return "running";
  const needs =
    runs.some((r) => r.status === "waiting") ||
    state.tasks.some((t) => t.microbotId === m.id && t.status !== "done" && t.priority === "high");
  if (needs) return "needs you";
  const latest = runs.at(-1);
  if (m.status === "paused" || latest?.status === "failed") return "paused";
  return "idle";
}

export function fleetSummary(state: PublicState): string {
  const running = state.runs.filter((r) => r.status === "running").length;
  const waiting = state.runs.filter((r) => r.status === "waiting").length;
  const parts = [`${state.microbots.length} bots`];
  if (running) parts.push(`${running} running`);
  if (waiting) parts.push(`${waiting} need${waiting === 1 ? "s" : ""} you`);
  return parts.join(" · ");
}

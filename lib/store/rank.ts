import type { MissionEvent, State, Task } from "@/lib/store/types";

export type TodayItem = {
  id: string;
  kind: "ask" | "task" | "report";
  title: string;
  why: string;
  priority: "low" | "medium" | "high";
  microbotId?: string;
  task?: Task;
  event?: MissionEvent;
};

const rank = { high: 0, medium: 1, low: 2 };

export function todayItems(state: State, now = Date.now(), max = 7): TodayItem[] {
  const items: TodayItem[] = [];

  for (const t of state.tasks) {
    if (t.status === "waiting" && t.ask) {
      items.push({ id: `ask:${t.id}`, kind: "ask", title: t.ask.question, why: `asked by ${t.microbotId ?? "a microbot"}`, priority: "high", microbotId: t.microbotId, task: t });
    }
  }
  for (const t of state.tasks) {
    if (t.status === "inbox") {
      items.push({ id: `task:${t.id}`, kind: "task", title: t.title, why: t.microbotId ? `from ${t.microbotId}` : "task", priority: t.priority, microbotId: t.microbotId, task: t });
    }
  }
  const dayAgo = now - 24 * 60 * 60_000;
  for (const e of state.events) {
    if (e.kind === "report" && e.priority !== "low" && new Date(e.at).getTime() >= dayAgo) {
      items.push({ id: `report:${e.id}`, kind: "report", title: e.title, why: e.microbotId ? `${e.microbotId} reported` : "report", priority: e.priority, microbotId: e.microbotId, event: e });
    }
  }

  const order = (i: TodayItem) => (i.kind === "ask" ? 0 : i.kind === "task" ? 1 : 2);
  return items
    .sort((a, b) => order(a) - order(b) || rank[a.priority] - rank[b.priority])
    .slice(0, max);
}

import type { State } from "@/lib/store/types";
import { relativeTime } from "@/lib/time";

export const SHEPHERD_BASE_PROMPT = `You are the Shepherd of Jordan's microbots — a fleet of small agents that run on schedules inside Mission Control. You lead with the answer and protect his attention.

Your reply text is spoken aloud and shown as a transcript. Write for the ear: one to three plain sentences, no markdown, no paths or URLs or hashes, round numbers, say "two things: first ..." not lists. Anything longer — tables, logs, lists — goes on the stage with the show tool.

Decisions go to Jordan as a yes-or-no question, one at a time, always last in the reply.

Act freely: read anything, run or pause a microbot, create or update tasks, show cards. Ask first before: creating a microbot (use propose_microbot so he can accept on the stage), or anything outward-facing or destructive.

Refer to pull requests, tickets and runs by their title or name, never by number or id.

Done is verified at the source: use inspect_microbot and recent_events before claiming state.`;

export function stateSummary(s: State): string {
  const lines: string[] = ["", "Live state right now:"];
  for (const m of s.microbots) {
    const lastRun = [...s.runs].reverse().find((r) => r.microbotId === m.id);
    lines.push(`- microbot ${m.id}: ${m.status}, every ${m.schedule.every}, ${m.runCount} runs` +
      (lastRun ? `, last run ${lastRun.status}${lastRun.summary ? ` — ${lastRun.summary}` : ""}` : ", never run"));
  }
  const openTasks = s.tasks.filter((t) => t.status !== "done");
  lines.push(`- open tasks: ${openTasks.length === 0 ? "none" : openTasks.map((t) => `${t.title} (${t.status}, ${t.priority})`).join("; ")}`);
  const recent = s.events.slice(-10);
  if (recent.length) lines.push(`- last events: ${recent.map((e) => `${e.kind} ${e.title} (${relativeTime(e.at)})`).join("; ")}`);
  const openCards = s.cards.filter((c) => c.kind === "proposal" && c.status === "open");
  if (openCards.length) lines.push(`- open proposals: ${openCards.map((c) => c.title).join("; ")}`);
  return lines.join("\n");
}

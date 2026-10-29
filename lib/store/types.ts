import type { UIMessage } from "ai";

export type Schedule = { every: "15m" | "1h" | "6h" | "1d" | "manual" };
export type MicrobotTool = "run_command" | "web_fetch" | "create_task" | "report" | "ask_user";

export type Microbot = {
  id: string;
  name: string;
  mission: string;
  schedule: Schedule;
  tools: MicrobotTool[];
  cwd?: string;
  status: "idle" | "paused";
  lastRunAt?: string;
  nextRunAt?: string;
  runCount: number;
  createdAt: string;
  createdBy: "seed" | "shepherd" | "user";
};

export type Run = {
  id: string;
  microbotId: string;
  instruction?: string;
  status: "running" | "waiting" | "done" | "failed";
  startedAt: string;
  finishedAt?: string;
  summary?: string;
  error?: string;
};

export type Task = {
  id: string;
  title: string;
  detail?: string;
  status: "inbox" | "doing" | "waiting" | "done";
  priority: "low" | "medium" | "high";
  microbotId?: string;
  runId?: string;
  ask?: { token: string; question: string; options: string[] };
  createdAt: string;
  updatedAt: string;
};

export type EventKind =
  | "run.started" | "run.finished" | "run.failed" | "report"
  | "task.created" | "task.updated" | "ask.opened" | "ask.answered"
  | "microbot.created" | "microbot.updated" | "card.created";

export type MissionEvent = {
  id: string;
  at: string;
  kind: EventKind;
  priority: "low" | "medium" | "high";
  title: string;
  say?: string;
  detail?: string;
  microbotId?: string;
  runId?: string;
  taskId?: string;
};

export type Card =
  | { id: string; at: string; kind: "markdown"; title: string; body: string }
  | { id: string; at: string; kind: "table"; title: string; columns: string[]; rows: string[][] }
  | {
      id: string; at: string; kind: "proposal"; title: string; why: string;
      microbot: Omit<Microbot, "status" | "runCount" | "createdAt" | "createdBy">;
      status: "open" | "accepted" | "dismissed";
    };

export type State = {
  microbots: Microbot[];
  runs: Run[];
  tasks: Task[];
  events: MissionEvent[];
  cards: Card[];
  shepherd: UIMessage[];
};

export function emptyState(): State {
  return { microbots: [], runs: [], tasks: [], events: [], cards: [], shepherd: [] };
}

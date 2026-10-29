import type { State } from "@/lib/store/types";

const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

export function fixtureState(): State {
  return {
    shepherd: [],
    microbots: [
      { id: "hello", name: "hello", mission: "Ask Jordan which language to greet in, then greet him.", schedule: { every: "manual" }, tools: ["report", "ask_user"], status: "idle", runCount: 2, lastRunAt: ago(40), createdAt: ago(5000), createdBy: "seed" },
      { id: "pr-shepherd", name: "pr shepherd", mission: "Watch Jordan's open pull requests and surface what needs him.", schedule: { every: "1h" }, tools: ["run_command", "create_task", "report", "ask_user"], cwd: "~/Agemo/agemo", status: "idle", runCount: 9, lastRunAt: ago(25), nextRunAt: new Date(Date.now() + 35 * 60_000).toISOString(), createdAt: ago(5000), createdBy: "seed" },
      { id: "standup", name: "standup", mission: "Summarise what Jordan shipped in the last 24 hours.", schedule: { every: "6h" }, tools: ["run_command", "report"], cwd: "~/Agemo/agemo", status: "paused", runCount: 4, lastRunAt: ago(400), createdAt: ago(5000), createdBy: "seed" },
    ],
    runs: [
      { id: "run_mock1", microbotId: "pr-shepherd", status: "done", startedAt: ago(26), finishedAt: ago(25), summary: "3 open PRs, 1 needs Jordan: review threads unresolved on #12606." },
      { id: "run_mock2", microbotId: "hello", status: "done", startedAt: ago(41), finishedAt: ago(40), summary: "Greeted in English." },
    ],
    tasks: [
      { id: "task_mock1", title: "respond to review on #12606", detail: "nick left two unresolved threads on the store refactor.", status: "inbox", priority: "high", microbotId: "pr-shepherd", runId: "run_mock1", createdAt: ago(25), updatedAt: ago(25) },
      { id: "task_mock2", title: "which language should hello greet in?", status: "waiting", priority: "medium", microbotId: "hello", runId: "run_mock2", ask: { token: "mock-token", question: "english or french?", options: ["english", "french"] }, createdAt: ago(30), updatedAt: ago(30) },
    ],
    events: [
      { id: "ev_mock1", at: ago(25), kind: "report", priority: "high", title: "3 open prs, 1 needs you", say: "one pull request needs your attention today.", detail: "#12606 has unresolved review threads.", microbotId: "pr-shepherd", runId: "run_mock1" },
      { id: "ev_mock2", at: ago(25), kind: "task.created", priority: "medium", title: "task: respond to review on #12606", microbotId: "pr-shepherd", taskId: "task_mock1" },
      { id: "ev_mock3", at: ago(26), kind: "run.finished", priority: "low", title: "pr shepherd finished", microbotId: "pr-shepherd", runId: "run_mock1" },
    ],
    cards: [
      { id: "card_mock1", at: ago(10), kind: "markdown", title: "morning brief", body: "- one pr needs review replies\n- standup bot is paused" },
    ],
  };
}

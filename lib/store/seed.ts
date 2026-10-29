import type { Microbot, State } from "@/lib/store/types";
import { emptyState } from "@/lib/store/types";

const seeds: Array<Omit<Microbot, "status" | "runCount" | "createdAt" | "createdBy" | "nextRunAt">> = [
  {
    id: "hello",
    name: "hello",
    schedule: { every: "manual" },
    tools: ["report", "ask_user"],
    mission: `You are the smoke-test microbot. Use ask_user to ask Jordan whether he wants a greeting in English or French (options: "English", "French"). Then finish with exactly one report: a one-line greeting in the language he picked, priority low. That's the whole mission — keep it under 30 seconds.`,
  },
  {
    id: "pr-shepherd",
    name: "pr shepherd",
    schedule: { every: "1h" },
    tools: ["run_command", "create_task", "report", "ask_user"],
    cwd: "~/Agemo/agemo",
    mission: `Watch Jordan's open pull requests in the agemo repo. Run: gh pr list --author @me --state open --json number,title,url,isDraft,reviewDecision,statusCheckRollup. For each open PR, check unresolved review threads with gh api graphql (reviewThreads(first:50){nodes{isResolved}}) and failing checks from statusCheckRollup. Create one task per PR that needs Jordan — priority high if checks are failing or changes were requested, medium otherwise; include the PR url in the task detail. Then finish with exactly one report: how many open PRs and how many need him. Priority high only if something needs him today. If gh fails or is not authenticated, report the failure honestly, priority low.`,
  },
  {
    id: "standup",
    name: "standup",
    schedule: { every: "6h" },
    tools: ["run_command", "report"],
    cwd: "~/Agemo/agemo",
    mission: `Summarise what Jordan shipped in the last 24 hours. Run: git log --author="$(git config user.name)" --since=24.hours --oneline and gh pr list --author @me --state merged --search "merged:>=$(date -v-1d +%F)". Finish with exactly one report of 2–3 spoken sentences, priority low. If there is nothing, say so plainly.`,
  },
];

export function seedState(now = new Date()): State {
  const s = emptyState();
  s.microbots = seeds.map((b) => ({
    ...b,
    status: "idle",
    runCount: 0,
    createdAt: now.toISOString(),
    createdBy: "seed",
  }));
  return s;
}

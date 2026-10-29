import { tool } from "ai";
import { z } from "zod";
import { getWorld } from "workflow/runtime";
import { parseStepName } from "workflow/observability";
import { start } from "workflow/api";
import type { ShepherdContext } from "@/lib/shepherd/context";
import { nextRunFrom } from "@/lib/time";
import { relativeTime } from "@/lib/time";
import { uid } from "@/lib/store/store";
import { runMicrobot } from "@/workflows/microbot";

export const defaultStartMicrobot = async (id: string, instruction?: string) => {
  const run = await start(runMicrobot, [id, instruction]);
  return run.runId;
};

export function shepherdTools(ctx: ShepherdContext) {
  return {
    list_microbots: tool({
      description: "List all microbots with status, schedule, and last run summary.",
      inputSchema: z.object({}),
      execute: async () => {
        const s = ctx.store.get();
        return s.microbots.map((m) => {
          const lastRun = [...s.runs].reverse().find((r) => r.microbotId === m.id);
          return {
            id: m.id, name: m.name, status: m.status, every: m.schedule.every,
            runCount: m.runCount, nextRunAt: m.nextRunAt,
            lastRun: lastRun ? { status: lastRun.status, at: lastRun.startedAt, summary: lastRun.summary } : null,
          };
        });
      },
    }),

    inspect_microbot: tool({
      description: "Inspect one microbot: its definition, last 5 runs, and step details of the latest run.",
      inputSchema: z.object({ id: z.string() }),
      execute: async ({ id }) => {
        const s = ctx.store.get();
        const def = s.microbots.find((m) => m.id === id);
        if (!def) return { error: `microbot ${id} not found` };
        const runs = s.runs.filter((r) => r.microbotId === id).slice(-5);
        const latest = runs.at(-1);
        let steps: unknown = null;
        if (latest) {
          try {
            const world = await getWorld();
            const list = await world.steps.list({ runId: latest.id, resolveData: "none" });
            steps = list.data.map((st) => ({
              name: parseStepName(st.stepName)?.shortName ?? st.stepName,
              status: st.status,
            }));
          } catch (e) {
            steps = { error: String(e) };
          }
        }
        return { def, runs, latestSteps: steps };
      },
    }),

    run_microbot: tool({
      description: "Start a microbot run now. Returns the run id.",
      inputSchema: z.object({ id: z.string(), instruction: z.string().optional() }),
      execute: async ({ id, instruction }) => {
        const exists = ctx.store.get().microbots.some((m) => m.id === id);
        if (!exists) return { error: `microbot ${id} not found` };
        const runId = await ctx.startMicrobot(id, instruction);
        return { runId };
      },
    }),

    set_microbot: tool({
      description: "Edit a microbot: pause or resume it, change its schedule, or re-brief its mission.",
      inputSchema: z.object({
        id: z.string(),
        status: z.enum(["idle", "paused"]).optional(),
        schedule: z.object({ every: z.enum(["15m", "1h", "6h", "1d", "manual"]) }).optional(),
        mission: z.string().optional(),
      }),
      execute: async ({ id, status, schedule, mission }) => {
        let ok = false;
        await ctx.store.update((s) => {
          const m = s.microbots.find((x) => x.id === id);
          if (!m) return;
          ok = true;
          if (status) m.status = status;
          if (mission) m.mission = mission;
          if (schedule) {
            m.schedule = schedule;
            m.nextRunAt = nextRunFrom(schedule.every);
          }
          s.events.push({ id: uid("ev"), at: new Date().toISOString(), kind: "microbot.updated", priority: "low", title: `${id} updated`, microbotId: id });
        });
        return ok ? { ok } : { error: `microbot ${id} not found` };
      },
    }),

    propose_microbot: tool({
      description: "Propose a new microbot. It appears as a card on the stage; Jordan accepts or dismisses it. Never create a microbot directly.",
      inputSchema: z.object({
        id: z.string().regex(/^[a-z0-9-]+$/),
        name: z.string(),
        mission: z.string(),
        schedule: z.object({ every: z.enum(["15m", "1h", "6h", "1d", "manual"]) }),
        tools: z.array(z.enum(["run_command", "web_fetch", "create_task", "report", "ask_user"])),
        cwd: z.string().optional(),
        why: z.string(),
      }),
      execute: async (input) => {
        const { why, ...microbot } = input;
        const cardId = uid("card");
        await ctx.store.update((s) => {
          s.cards.push({ id: cardId, at: new Date().toISOString(), kind: "proposal", title: `new microbot: ${input.name}`, why, microbot, status: "open" });
          s.events.push({ id: uid("ev"), at: new Date().toISOString(), kind: "card.created", priority: "medium", title: `proposal: ${input.name}` });
        });
        return { cardId };
      },
    }),

    create_task: tool({
      description: "Create a task in the inbox.",
      inputSchema: z.object({
        title: z.string(),
        detail: z.string().optional(),
        priority: z.enum(["low", "medium", "high"]).default("medium"),
      }),
      execute: async ({ title, detail, priority }) => {
        const now = new Date().toISOString();
        const taskId = uid("task");
        await ctx.store.update((s) => {
          s.tasks.push({ id: taskId, title, detail, status: "inbox", priority, createdAt: now, updatedAt: now });
          s.events.push({ id: uid("ev"), at: now, kind: "task.created", priority, title: `task: ${title}`, taskId });
        });
        return { taskId };
      },
    }),

    update_task: tool({
      description: "Update a task's status or title.",
      inputSchema: z.object({
        id: z.string(),
        status: z.enum(["inbox", "doing", "waiting", "done"]).optional(),
        title: z.string().optional(),
      }),
      execute: async ({ id, status, title }) => {
        let ok = false;
        await ctx.store.update((s) => {
          const t = s.tasks.find((x) => x.id === id);
          if (!t) return;
          ok = true;
          if (status) t.status = status;
          if (title) t.title = title;
          t.updatedAt = new Date().toISOString();
          s.events.push({ id: uid("ev"), at: t.updatedAt, kind: "task.updated", priority: "low", title: `task ${t.status}: ${t.title}`, taskId: id });
        });
        return ok ? { ok } : { error: `task ${id} not found` };
      },
    }),

    recent_events: tool({
      description: "Read the event feed: everything the fleet has done lately.",
      inputSchema: z.object({
        limit: z.number().int().positive().max(50).default(20),
        sinceMinutes: z.number().positive().optional(),
      }),
      execute: async ({ limit, sinceMinutes }) => {
        let events = ctx.store.get().events;
        if (sinceMinutes) {
          const cutoff = Date.now() - sinceMinutes * 60_000;
          events = events.filter((e) => new Date(e.at).getTime() >= cutoff);
        }
        return events.slice(-limit).map((e) => ({
          kind: e.kind, title: e.title, at: relativeTime(e.at), priority: e.priority,
          microbotId: e.microbotId, detail: e.detail,
        }));
      },
    }),

    show: tool({
      description: "Put a card on the stage for Jordan: markdown text or a table. Use for anything longer than three sentences.",
      inputSchema: z.object({
        kind: z.enum(["markdown", "table"]),
        title: z.string(),
        body: z.string().optional(),
        columns: z.array(z.string()).optional(),
        rows: z.array(z.array(z.string())).optional(),
      }),
      execute: async (input) => {
        const cardId = uid("card");
        await ctx.store.update((s) => {
          const at = new Date().toISOString();
          if (input.kind === "table") {
            s.cards.push({ id: cardId, at, kind: "table", title: input.title, columns: input.columns ?? [], rows: input.rows ?? [] });
          } else {
            s.cards.push({ id: cardId, at, kind: "markdown", title: input.title, body: input.body ?? "" });
          }
          s.events.push({ id: uid("ev"), at, kind: "card.created", priority: "low", title: `card: ${input.title}` });
        });
        return { cardId };
      },
    }),
  };
}

export type ShepherdTools = ReturnType<typeof shepherdTools>;

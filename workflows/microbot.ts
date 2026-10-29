import { getWorkflowMetadata } from "workflow";
import { WorkflowAgent } from "@ai-sdk/workflow";
import { MICROBOT_MODEL } from "@/lib/model";
import { microbotSystemPrompt } from "@/lib/microbots/prompt";
import { pickTools } from "@/lib/microbots/tools";
import { getStore } from "@/lib/store/instance";
import { uid } from "@/lib/store/store";
import type { Microbot } from "@/lib/store/types";

async function loadMicrobotStep(microbotId: string): Promise<Microbot> {
  "use step";
  const def = getStore().get().microbots.find((m) => m.id === microbotId);
  if (!def) throw new Error(`microbot "${microbotId}" not found`);
  return def;
}

async function recordRunStartedStep(microbotId: string, runId: string, instruction?: string) {
  "use step";
  const now = new Date().toISOString();
  await getStore().update((s) => {
    if (!s.runs.some((r) => r.id === runId)) {
      s.runs.push({ id: runId, microbotId, instruction, status: "running", startedAt: now });
    }
    const m = s.microbots.find((x) => x.id === microbotId);
    if (m) {
      m.lastRunAt = now;
      m.runCount += 1;
    }
    s.events.push({ id: uid("ev"), at: now, kind: "run.started", priority: "low", title: `${microbotId} started`, microbotId, runId });
  });
}

function lastText(result: { messages?: unknown[] }): string {
  const msgs = (result.messages ?? []) as Array<{ role: string; content?: unknown }>;
  const last = [...msgs].reverse().find((m) => m.role === "assistant");
  if (!last) return "";
  const c = last.content;
  if (typeof c === "string") return c;
  if (Array.isArray(c)) {
    return c.map((p) => (typeof p === "object" && p && "text" in p ? String((p as { text: unknown }).text) : "")).join("").trim();
  }
  return "";
}

async function recordRunFinishedStep(microbotId: string, runId: string, summary: string) {
  "use step";
  const now = new Date().toISOString();
  await getStore().update((s) => {
    if (!summary) {
      const report = [...s.events].reverse().find((e) => e.kind === "report" && e.runId === runId);
      summary = report?.say ?? report?.title ?? "";
    }
    const run = s.runs.find((r) => r.id === runId);
    if (run) {
      run.status = "done";
      run.finishedAt = now;
      run.summary = summary.slice(0, 500);
    }
    s.events.push({ id: uid("ev"), at: now, kind: "run.finished", priority: "low", title: `${microbotId} finished`, detail: summary.slice(0, 2000) || undefined, microbotId, runId });
  });
}

async function recordRunFailedStep(microbotId: string, runId: string, error: string) {
  "use step";
  const now = new Date().toISOString();
  await getStore().update((s) => {
    const run = s.runs.find((r) => r.id === runId);
    if (run) {
      run.status = "failed";
      run.finishedAt = now;
      run.error = error.slice(0, 1000);
    }
    s.events.push({ id: uid("ev"), at: now, kind: "run.failed", priority: "medium", title: `${microbotId} failed`, detail: error.slice(0, 2000), microbotId, runId });
  });
}

export async function runMicrobot(microbotId: string, instruction?: string) {
  "use workflow";
  const { workflowRunId } = getWorkflowMetadata();
  const def = await loadMicrobotStep(microbotId);
  await recordRunStartedStep(def.id, workflowRunId, instruction);

  const agent = new WorkflowAgent({
    model: MICROBOT_MODEL,
    instructions: microbotSystemPrompt(def),
    tools: pickTools(def, workflowRunId) as ConstructorParameters<typeof WorkflowAgent>[0]["tools"],
  });

  try {
    const result = await agent.generate({
      messages: [{ role: "user", content: instruction ?? "Run your mission now." }],
    });
    await recordRunFinishedStep(def.id, workflowRunId, lastText(result as { messages?: unknown[] }));
    return { runId: workflowRunId };
  } catch (e) {
    await recordRunFailedStep(def.id, workflowRunId, String(e));
    throw e;
  }
}

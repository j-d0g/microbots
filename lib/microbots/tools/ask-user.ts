import { z } from "zod";
import { askHook } from "@/lib/microbots/hooks";
import { getStore } from "@/lib/store/instance";
import { uid } from "@/lib/store/store";

export const askUserInput = z.object({
  question: z.string(),
  options: z.array(z.string()).min(2),
});

export async function askOpenedStep(
  microbotId: string,
  runId: string,
  token: string,
  input: z.infer<typeof askUserInput>,
) {
  "use step";
  const now = new Date().toISOString();
  const taskId = uid("task");
  await getStore().update((s) => {
    s.tasks.push({
      id: taskId, title: input.question, status: "waiting", priority: "high",
      microbotId, runId, ask: { token, question: input.question, options: input.options },
      createdAt: now, updatedAt: now,
    });
    const run = s.runs.find((r) => r.id === runId);
    if (run) run.status = "waiting";
    s.events.push({ id: uid("ev"), at: now, kind: "ask.opened", priority: "high", title: input.question, say: `${microbotId} needs an answer: ${input.question}`, microbotId, runId, taskId });
  });
  return { taskId };
}

export async function askAnsweredStep(taskId: string, runId: string, answer: string) {
  "use step";
  const now = new Date().toISOString();
  await getStore().update((s) => {
    const task = s.tasks.find((t) => t.id === taskId);
    if (task) {
      task.status = "done";
      task.updatedAt = now;
      task.detail = `${task.detail ?? ""}\nanswer: ${answer}`.trim();
    }
    const run = s.runs.find((r) => r.id === runId);
    if (run && run.status === "waiting") run.status = "running";
    s.events.push({ id: uid("ev"), at: now, kind: "ask.answered", priority: "low", title: `answered: ${answer}`, runId, taskId });
  });
  return { ok: true };
}

// No "use step": hooks are workflow-level primitives; the store writes happen in the steps above.
export function askUserTool(microbotId: string, runId: string) {
  return {
    description: "Ask Jordan a question and wait for his answer. Offer concrete options.",
    inputSchema: askUserInput,
    execute: async (input: z.infer<typeof askUserInput>, opts?: { toolCallId?: string }) => {
      const token = opts?.toolCallId ?? uid("ask");
      const { taskId } = await askOpenedStep(microbotId, runId, token, input);
      const hook = askHook.create({ token });
      const { answer } = await hook;
      await askAnsweredStep(taskId, runId, answer);
      return { answer };
    },
  };
}

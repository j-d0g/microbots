import { z } from "zod";
import { getStore } from "@/lib/store/instance";
import { uid } from "@/lib/store/store";

export const createTaskInput = z.object({
  title: z.string(),
  detail: z.string().optional(),
  priority: z.enum(["low", "medium", "high"]).default("medium"),
});

export async function createTaskStep(
  microbotId: string,
  runId: string,
  input: z.infer<typeof createTaskInput>,
) {
  "use step";
  const now = new Date().toISOString();
  const id = uid("task");
  await getStore().update((s) => {
    s.tasks.push({ id, title: input.title, detail: input.detail, status: "inbox", priority: input.priority, microbotId, runId, createdAt: now, updatedAt: now });
    s.events.push({ id: uid("ev"), at: now, kind: "task.created", priority: input.priority, title: `task: ${input.title}`, microbotId, runId, taskId: id });
  });
  return { taskId: id };
}

export function createTaskTool(microbotId: string, runId: string) {
  return {
    description: "Create a task for Jordan — one per concrete thing that needs him.",
    inputSchema: createTaskInput,
    execute: async (input: z.infer<typeof createTaskInput>) => createTaskStep(microbotId, runId, input),
  };
}

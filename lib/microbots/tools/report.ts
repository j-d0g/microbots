import { z } from "zod";
import { getStore } from "@/lib/store/instance";
import { uid } from "@/lib/store/store";

export const reportInput = z.object({
  title: z.string(),
  say: z.string(),
  detail: z.string().optional(),
  priority: z.enum(["low", "medium", "high"]).default("low"),
});

export async function reportStep(
  microbotId: string,
  runId: string,
  input: z.infer<typeof reportInput>,
) {
  "use step";
  await getStore().update((s) => {
    s.events.push({
      id: uid("ev"), at: new Date().toISOString(), kind: "report",
      priority: input.priority, title: input.title, say: input.say, detail: input.detail,
      microbotId, runId,
    });
  });
  return { ok: true };
}

export function reportTool(microbotId: string, runId: string) {
  return {
    description: "Finish your run with a report to Jordan. say is one plain spoken sentence. Call exactly once, last.",
    inputSchema: reportInput,
    execute: async (input: z.infer<typeof reportInput>) => reportStep(microbotId, runId, input),
  };
}

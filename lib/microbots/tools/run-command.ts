import { z } from "zod";
import { getSandbox } from "@/lib/sandbox";
import type { Microbot } from "@/lib/store/types";

export const runCommandInput = z.object({
  command: z.string(),
  timeoutSec: z.number().int().positive().max(300).optional(),
});

export async function runCommandStep(
  microbotId: string,
  cwd: string | undefined,
  command: string,
  timeoutSec?: number,
) {
  "use step";
  const def: Pick<Microbot, "id" | "cwd"> = { id: microbotId, cwd };
  const sandbox = getSandbox(def);
  return sandbox.runCommand(command, { cwd, timeoutMs: (timeoutSec ?? 60) * 1000 });
}

export function runCommandTool(def: Microbot) {
  return {
    description: "Run a shell command in your working directory. Returns exit code, stdout, stderr.",
    inputSchema: runCommandInput,
    execute: async (input: z.infer<typeof runCommandInput>) =>
      runCommandStep(def.id, def.cwd, input.command, input.timeoutSec),
  };
}

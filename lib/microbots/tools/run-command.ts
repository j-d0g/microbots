import { z } from "zod";
import { getSandbox } from "@/lib/sandbox";
import type { Microbot } from "@/lib/store/types";

export const runCommandInput = z.object({
  command: z.string(),
  timeoutSec: z.number().int().positive().max(300).optional(),
});

const DENY: RegExp[] = [
  /\brm\s+-[a-z]*r[a-z]*f|\brm\s+-r\s/i,
  /git\s+push\s+.*(-f\b|--force)/i,
  /git\s+reset\s+--hard/i,
  /git\s+clean\s+-[a-z]*f/i,
  /\bsudo\b/i,
  /\bmkfs\b/i,
  /\bdd\s+.*\bif=/i,
  /\bshutdown\b/i,
  /\breboot\b/i,
  /kill\s+-9\s+-1/i,
  /chmod\s+-R\s+777\s+\//i,
  />\s*\/dev\/sd/i,
  /:\(\)\s*\{/,
];

export function blockedByPolicy(command: string): string | null {
  const hit = DENY.find((re) => re.test(command));
  return hit ? `blocked by policy: ${hit.source}` : null;
}

export async function runCommandStep(
  microbotId: string,
  cwd: string | undefined,
  command: string,
  timeoutSec?: number,
) {
  "use step";
  const blocked = blockedByPolicy(command);
  if (blocked) return { exitCode: 126, stdout: "", stderr: blocked };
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

import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Microbot } from "@/lib/store/types";
import type { Sandbox } from "@/lib/sandbox/types";
import { LocalSandbox } from "@/lib/sandbox/local";

const g = globalThis as unknown as { __microbotsSandboxes?: Map<string, Sandbox> };

export function getSandbox(def: Pick<Microbot, "id" | "cwd">): Sandbox {
  const provider = process.env.SANDBOX_PROVIDER ?? "local";
  if (provider !== "local") {
    throw new Error(`sandbox provider "${provider}" not implemented — add @vercel/sandbox provider in lib/sandbox/index.ts`);
  }
  g.__microbotsSandboxes ??= new Map();
  let sb = g.__microbotsSandboxes.get(def.id);
  if (!sb) {
    const dir = join(process.cwd(), "data", "sandbox", def.id);
    mkdirSync(dir, { recursive: true });
    sb = new LocalSandbox(dir);
    g.__microbotsSandboxes.set(def.id, sb);
  }
  return sb;
}

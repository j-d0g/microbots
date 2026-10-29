import type { Microbot } from "@/lib/store/types";
import { runCommandTool } from "@/lib/microbots/tools/run-command";
import { webFetchTool } from "@/lib/microbots/tools/web-fetch";
import { createTaskTool } from "@/lib/microbots/tools/create-task";
import { reportTool } from "@/lib/microbots/tools/report";
import { askUserTool } from "@/lib/microbots/tools/ask-user";

export function pickTools(def: Microbot, runId: string) {
  const all = {
    run_command: () => runCommandTool(def),
    web_fetch: () => webFetchTool(),
    create_task: () => createTaskTool(def.id, runId),
    report: () => reportTool(def.id, runId),
    ask_user: () => askUserTool(def.id, runId),
  } as const;
  const tools: Record<string, unknown> = {};
  for (const name of def.tools) tools[name] = all[name]();
  return tools;
}

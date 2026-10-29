import { ToolLoopAgent, stepCountIs } from "ai";
import { SHEPHERD_MODEL } from "@/lib/model";
import { SHEPHERD_BASE_PROMPT, stateSummary } from "@/lib/shepherd/prompt";
import { shepherdTools } from "@/lib/shepherd/tools";
import type { ShepherdContext } from "@/lib/shepherd/context";

export function createShepherdAgent(ctx: ShepherdContext) {
  const instructions = SHEPHERD_BASE_PROMPT + stateSummary(ctx.store.get());
  return new ToolLoopAgent({
    model: SHEPHERD_MODEL,
    instructions,
    tools: shepherdTools(ctx),
    stopWhen: stepCountIs(12),
  });
}

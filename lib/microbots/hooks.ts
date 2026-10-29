import { defineHook } from "workflow";
import { z } from "zod";

export const askHook = defineHook({
  schema: z.object({ answer: z.string() }),
});

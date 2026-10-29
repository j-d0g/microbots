import { createAgentUIStreamResponse } from "ai";
import { createShepherdAgent } from "@/lib/shepherd/agent";
import { defaultStartMicrobot } from "@/lib/shepherd/tools";
import { getStore } from "@/lib/store/instance";

export async function POST(request: Request) {
  const { messages } = (await request.json()) as { messages: unknown[] };
  const store = getStore();
  const agent = createShepherdAgent({ store, startMicrobot: defaultStartMicrobot });

  return createAgentUIStreamResponse({
    agent,
    uiMessages: messages,
    onFinish: async ({ messages: finished }) => {
      await store.update((s) => {
        s.shepherd = finished;
      });
    },
  });
}

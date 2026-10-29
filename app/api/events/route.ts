import { getStore } from "@/lib/store/instance";
import type { State } from "@/lib/store/types";

export const dynamic = "force-dynamic";

function publicState() {
  const state = { ...getStore().get() } as Partial<State>;
  delete state.shepherd;
  return state;
}

export async function GET() {
  const store = getStore();
  let unwatch: (() => void) | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const enc = new TextEncoder();
      const send = () => {
        controller.enqueue(enc.encode(`data: ${JSON.stringify({ type: "state", state: publicState() })}\n\n`));
      };
      send();
      unwatch = store.watch(() => {
        clearTimeout(timer);
        timer = setTimeout(send, 100);
      });
    },
    cancel() {
      clearTimeout(timer);
      unwatch?.();
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
    },
  });
}

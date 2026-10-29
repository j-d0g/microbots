import { start } from "workflow/api";
import { getStore } from "@/lib/store/instance";
import { selectDueMicrobots } from "@/lib/due";
import { nextRunFrom } from "@/lib/time";
import { runMicrobot } from "@/workflows/microbot";

export async function POST() {
  const store = getStore();
  const due = selectDueMicrobots(store.get());
  const started: string[] = [];
  for (const id of due) {
    try {
      await start(runMicrobot, [id]);
      started.push(id);
    } catch {
      // start failure surfaces as a missing run; the next tick retries
    }
    await store.update((s) => {
      const m = s.microbots.find((x) => x.id === id);
      if (m) m.nextRunAt = nextRunFrom(m.schedule.every);
    });
  }
  return Response.json({ started });
}

import { getStore } from "@/lib/store/instance";
import { nextRunFrom } from "@/lib/time";
import { uid } from "@/lib/store/store";
import type { Microbot } from "@/lib/store/types";
import { z } from "zod";

const patchSchema = z.object({
  status: z.enum(["idle", "paused"]).optional(),
  schedule: z.object({ every: z.enum(["15m", "1h", "6h", "1d", "manual"]) }).optional(),
  mission: z.string().optional(),
  name: z.string().optional(),
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const parsed = patchSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "invalid patch" }, { status: 400 });

  let found: Microbot | undefined;
  await getStore().update((s) => {
    const m = s.microbots.find((x) => x.id === id);
    if (!m) return;
    found = m;
    const p = parsed.data;
    if (p.status) m.status = p.status;
    if (p.mission) m.mission = p.mission;
    if (p.name) m.name = p.name;
    if (p.schedule) {
      m.schedule = p.schedule;
      m.nextRunAt = nextRunFrom(p.schedule.every);
    }
    s.events.push({ id: uid("ev"), at: new Date().toISOString(), kind: "microbot.updated", priority: "low", title: `${id} updated`, microbotId: id });
  });
  if (!found) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(found);
}

import { getStore } from "@/lib/store/instance";
import { uid } from "@/lib/store/store";
import type { Task } from "@/lib/store/types";
import { z } from "zod";

const patchSchema = z.object({
  status: z.enum(["inbox", "doing", "waiting", "done"]).optional(),
  title: z.string().optional(),
  priority: z.enum(["low", "medium", "high"]).optional(),
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const parsed = patchSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "invalid patch" }, { status: 400 });

  let found: Task | undefined;
  await getStore().update((s) => {
    const t = s.tasks.find((x) => x.id === id);
    if (!t) return;
    found = t;
    const p = parsed.data;
    if (p.status) t.status = p.status;
    if (p.title) t.title = p.title;
    if (p.priority) t.priority = p.priority;
    t.updatedAt = new Date().toISOString();
    s.events.push({ id: uid("ev"), at: t.updatedAt, kind: "task.updated", priority: "low", title: `task ${t.status}: ${t.title}`, taskId: id, microbotId: t.microbotId });
  });
  if (!found) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(found);
}

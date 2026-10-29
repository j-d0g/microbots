import { getStore } from "@/lib/store/instance";
import { uid } from "@/lib/store/store";
import { nextRunFrom } from "@/lib/time";
import { z } from "zod";

const bodySchema = z.object({ action: z.enum(["accept", "dismiss"]) });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const parsed = bodySchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "action must be accept or dismiss" }, { status: 400 });

  let status: "ok" | "not-found" | "not-proposal" = "not-found";
  await getStore().update((s) => {
    const card = s.cards.find((c) => c.id === id);
    if (!card) return;
    if (card.kind !== "proposal") {
      status = "not-proposal";
      return;
    }
    status = "ok";
    card.status = parsed.data.action === "accept" ? "accepted" : "dismissed";
    const now = new Date().toISOString();
    if (parsed.data.action === "accept") {
      const exists = s.microbots.some((m) => m.id === card.microbot.id);
      if (!exists) {
        s.microbots.push({
          ...card.microbot,
          status: "idle",
          runCount: 0,
          nextRunAt: nextRunFrom(card.microbot.schedule.every),
          createdAt: now,
          createdBy: "shepherd",
        });
        s.events.push({ id: uid("ev"), at: now, kind: "microbot.created", priority: "medium", title: `microbot created: ${card.microbot.id}`, microbotId: card.microbot.id });
      }
    }
  });
  if (status === "not-found") return Response.json({ error: "not found" }, { status: 404 });
  if (status === "not-proposal") return Response.json({ error: "card is not a proposal" }, { status: 400 });
  return Response.json({ ok: true });
}

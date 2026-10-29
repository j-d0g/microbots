import { start } from "workflow/api";
import { getStore } from "@/lib/store/instance";
import { runMicrobot } from "@/workflows/microbot";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const store = getStore();
  const def = store.get().microbots.find((m) => m.id === id);
  if (!def) return Response.json({ error: "microbot not found" }, { status: 404 });

  let instruction: string | undefined;
  try {
    const body = (await request.json()) as { instruction?: string };
    instruction = body.instruction;
  } catch {
    // no body is fine
  }

  const run = await start(runMicrobot, [id, instruction]);
  return Response.json({ runId: run.runId });
}

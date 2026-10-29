import { HookNotFoundError } from "workflow/errors";
import { askHook } from "@/lib/microbots/hooks";

export async function POST(request: Request) {
  const { token, answer } = (await request.json()) as { token?: string; answer?: string };
  if (!token || typeof answer !== "string") {
    return Response.json({ error: "token and answer are required" }, { status: 400 });
  }
  try {
    await askHook.resume(token, { answer });
    return Response.json({ ok: true });
  } catch (e) {
    if (HookNotFoundError.is(e)) return Response.json({ error: "no open ask for that token" }, { status: 404 });
    throw e;
  }
}

import { getStore } from "@/lib/store/instance";

export async function GET() {
  return Response.json({ messages: getStore().get().shepherd });
}

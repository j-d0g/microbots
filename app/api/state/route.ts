import { getStore } from "@/lib/store/instance";

export async function GET() {
  const { shepherd: _shepherd, ...state } = getStore().get();
  return Response.json(state);
}

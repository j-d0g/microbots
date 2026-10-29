import { getStore } from "@/lib/store/instance";
import type { State } from "@/lib/store/types";

export async function GET() {
  const state = { ...getStore().get() } as Partial<State>;
  delete state.shepherd;
  return Response.json(state);
}

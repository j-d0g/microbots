import { join } from "node:path";
import { JsonFileStore } from "@/lib/store/json-file";
import { seedState } from "@/lib/store/seed";
import type { Store } from "@/lib/store/store";

const g = globalThis as unknown as { __microbotsStore?: Store };

export function getStore(): Store {
  if (!g.__microbotsStore) {
    g.__microbotsStore = new JsonFileStore(join(process.cwd(), "data", "state.json"), () => seedState());
  }
  return g.__microbotsStore;
}

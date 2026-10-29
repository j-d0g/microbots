import { getStore } from "@/lib/store/instance";
import type { Store } from "@/lib/store/store";

export type StartMicrobot = (id: string, instruction?: string) => Promise<string>;

export type ShepherdContext = {
  store: Store;
  startMicrobot: StartMicrobot;
};

import type { State } from "@/lib/store/types";

export interface Store {
  get(): State;
  update(fn: (s: State) => void): Promise<State>;
  watch(cb: (s: State) => void): () => void;
}

export const EVENTS_CAP = 500;
export const RUNS_CAP = 200;

let counter = 0;
export function uid(prefix: string): string {
  counter = (counter + 1) % 1000;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

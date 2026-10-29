import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { State } from "@/lib/store/types";
import { emptyState } from "@/lib/store/types";
import type { Store } from "@/lib/store/store";
import { EVENTS_CAP, RUNS_CAP } from "@/lib/store/store";

export class JsonFileStore implements Store {
  private state: State;
  private queue: Promise<State> = Promise.resolve(emptyState());
  private listeners = new Set<(s: State) => void>();

  constructor(private path: string, seed?: () => State) {
    if (existsSync(path)) {
      this.state = { ...emptyState(), ...JSON.parse(readFileSync(path, "utf8")) };
    } else {
      this.state = seed ? seed() : emptyState();
      this.persist();
    }
  }

  get(): State {
    return this.state;
  }

  update(fn: (s: State) => void): Promise<State> {
    const next = this.queue.then(() => {
      fn(this.state);
      this.state.events = this.state.events.slice(-EVENTS_CAP);
      this.state.runs = this.state.runs.slice(-RUNS_CAP);
      this.persist();
      for (const cb of this.listeners) cb(this.state);
      return this.state;
    });
    this.queue = next.catch(() => this.state);
    return next;
  }

  watch(cb: (s: State) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private persist() {
    mkdirSync(dirname(this.path), { recursive: true });
    const tmp = `${this.path}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.state, null, 2));
    renameSync(tmp, this.path);
  }
}

"use client";

import { useState } from "react";
import { Chip, SectionTitle } from "@/components/ui";
import { RunDrawer } from "@/components/run-drawer";
import type { PublicState } from "@/lib/hooks/use-mission-state";
import type { MissionEvent } from "@/lib/store/types";
import { relativeTime } from "@/lib/time";

const tone = (e: MissionEvent) =>
  e.kind === "report" ? "accent" : e.kind === "run.failed" ? "bad" : e.kind.startsWith("ask.") ? "warn" : "dim";

export function Feed({ state }: { state: PublicState }) {
  const [open, setOpen] = useState<string | null>(null);
  const [drawerRun, setDrawerRun] = useState<string | null>(null);
  const events = [...state.events].reverse();

  return (
    <section className="flex min-h-0 flex-col">
      <SectionTitle>feed</SectionTitle>
      <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-1">
        {events.map((e) => (
          <div key={e.id} className="rounded-lg border border-line-soft bg-panel px-2.5 py-2">
            <button className="flex w-full items-center gap-2 text-left" onClick={() => setOpen(open === e.id ? null : e.id)}>
              <Chip tone={tone(e)}>{e.kind}</Chip>
              <span className="min-w-0 flex-1 truncate text-[12px]">{e.title}</span>
              <span className="shrink-0 text-[10px] text-ink-dim">{relativeTime(e.at)}</span>
            </button>
            {open === e.id && (
              <div className="mt-2 border-t border-line-soft pt-2">
                {e.detail && <pre className="mb-2 whitespace-pre-wrap font-sans text-[11px] leading-4 text-ink-dim">{e.detail}</pre>}
                {e.microbotId && <div className="font-mono text-[10px] text-ink-dim">{e.microbotId}</div>}
                {e.runId && (
                  <button onClick={() => setDrawerRun(e.runId!)} className="mt-1 text-[11px] text-accent hover:underline">
                    steps →
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      {drawerRun && <RunDrawer runId={drawerRun} onClose={() => setDrawerRun(null)} />}
    </section>
  );
}

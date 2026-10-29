"use client";

import { Btn, Card, SectionTitle } from "@/components/ui";
import { botColumn, lastRun, type BotColumn } from "@/lib/derive";
import type { PublicState } from "@/lib/hooks/use-mission-state";
import { relativeTime } from "@/lib/time";

const COLUMNS: BotColumn[] = ["running", "needs you", "idle", "paused"];

export function MicrobotBoard({ state }: { state: PublicState }) {
  const run = (id: string) => void fetch(`/api/microbots/${id}/run`, { method: "POST" });
  const setStatus = (id: string, status: "idle" | "paused") =>
    void fetch(`/api/microbots/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status }),
    });

  return (
    <section>
      <SectionTitle>microbots</SectionTitle>
      <div className="grid grid-cols-4 gap-3">
        {COLUMNS.map((col) => (
          <div key={col} className="flex flex-col gap-2">
            <div className="text-[11px] text-ink-dim">{col}</div>
            {state.microbots.filter((m) => botColumn(state, m) === col).map((m) => {
              const run0 = lastRun(state, m.id);
              return (
                <Card key={m.id} className="flex flex-col gap-1.5">
                  <div className="text-[13px] font-medium">{m.name}</div>
                  <div className="text-[12px] leading-4 text-ink-dim">{m.mission.split(".")[0]}.</div>
                  <div className="text-[11px] text-ink-dim">
                    {run0 ? `${run0.status} ${relativeTime(run0.startedAt)}` : "never run"}
                    {run0?.summary ? ` — ${run0.summary}` : ""}
                  </div>
                  <div className="font-mono text-[10px] text-ink-dim">
                    every {m.schedule.every}
                    {m.nextRunAt ? ` · next ${relativeTime(m.nextRunAt)}` : ""} · {m.runCount} runs
                  </div>
                  <div className="mt-1 flex gap-1.5">
                    <Btn onClick={() => run(m.id)}>run now</Btn>
                    {m.status === "paused" ? (
                      <Btn onClick={() => setStatus(m.id, "idle")}>resume</Btn>
                    ) : (
                      <Btn onClick={() => setStatus(m.id, "paused")}>pause</Btn>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}

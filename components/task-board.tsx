"use client";

import { Btn, Card, SectionTitle } from "@/components/ui";
import type { PublicState } from "@/lib/hooks/use-mission-state";
import type { Task } from "@/lib/store/types";

const COLUMNS: Array<{ key: Task["status"]; label: string }> = [
  { key: "inbox", label: "inbox" },
  { key: "doing", label: "doing" },
  { key: "waiting", label: "waiting on you" },
  { key: "done", label: "done" },
];

const NEXT: Record<Task["status"], Task["status"] | null> = {
  inbox: "doing",
  doing: "done",
  waiting: null,
  done: null,
};

export function TaskBoard({ state }: { state: PublicState }) {
  const move = (t: Task, status: Task["status"]) =>
    void fetch(`/api/tasks/${t.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status }),
    });

  const tint = (p: Task["priority"]) =>
    p === "high" ? "border-l-bad" : p === "medium" ? "border-l-warn" : "border-l-line";

  return (
    <section>
      <SectionTitle>tasks</SectionTitle>
      <div className="grid grid-cols-4 gap-3">
        {COLUMNS.map((col) => (
          <div key={col.key} className="flex flex-col gap-2">
            <div className="text-[11px] text-ink-dim">{col.label}</div>
            {state.tasks.filter((t) => t.status === col.key).map((t) => (
              <Card key={t.id} className={`border-l-2 ${tint(t.priority)}`}>
                <div className="text-[12px] leading-4">{t.title}</div>
                {t.microbotId && <div className="mt-0.5 font-mono text-[10px] text-ink-dim">{t.microbotId}</div>}
                {t.ask && col.key === "waiting" && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {t.ask.options.map((o) => (
                      <Btn key={o} tone="accent" onClick={() => {
                        void fetch("/api/answer", {
                          method: "POST",
                          headers: { "content-type": "application/json" },
                          body: JSON.stringify({ token: t.ask!.token, answer: o }),
                        });
                      }}>{o.toLowerCase()}</Btn>
                    ))}
                  </div>
                )}
                {NEXT[t.status] && (
                  <div className="mt-1.5">
                    <Btn onClick={() => move(t, NEXT[t.status]!)}>{NEXT[t.status]}</Btn>
                  </div>
                )}
              </Card>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

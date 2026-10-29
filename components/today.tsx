"use client";

import { useState } from "react";
import { Btn, Card, SectionTitle } from "@/components/ui";
import { todayItems } from "@/lib/store/rank";
import type { PublicState } from "@/lib/hooks/use-mission-state";

export function Today({ state }: { state: PublicState }) {
  const all = todayItems(state as Parameters<typeof todayItems>[0]);
  const [expanded, setExpanded] = useState(false);
  const items = expanded ? all : all.slice(0, 4);

  const answer = (token: string, option: string) => {
    void fetch("/api/answer", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token, answer: option }),
    });
  };
  const done = (taskId: string) => {
    void fetch(`/api/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "done" }),
    });
  };

  return (
    <section>
      <SectionTitle>today</SectionTitle>
      <div className="flex flex-col gap-2">
        {items.length === 0 && (
          <Card className="text-[13px] text-ink-dim">nothing needs you right now.</Card>
        )}
        {items.map((item) => (
          <Card key={item.id} className="flex flex-col gap-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[13px] leading-5">{item.title}</div>
                <div className="text-[11px] text-ink-dim">{item.why}</div>
              </div>
              <span className={`mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full ${item.priority === "high" ? "bg-bad" : item.priority === "medium" ? "bg-warn" : "bg-ink-dim"}`} />
            </div>
            {item.kind === "ask" && item.task?.ask && (
              <div className="flex gap-1.5">
                {item.task.ask.options.map((o) => (
                  <Btn key={o} tone="accent" onClick={() => answer(item.task!.ask!.token, o)}>
                    {o.toLowerCase()}
                  </Btn>
                ))}
              </div>
            )}
            {item.kind === "task" && item.task && (
              <div>
                <Btn onClick={() => done(item.task!.id)}>done</Btn>
              </div>
            )}
          </Card>
        ))}
        {all.length > 4 && (
          <button
            onClick={() => setExpanded(!expanded)}
            className="self-start text-[11px] text-ink-dim hover:text-ink"
          >
            {expanded ? "show less" : `show all (${all.length})`}
          </button>
        )}
      </div>
    </section>
  );
}

"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import { Btn, Card, Chip, SectionTitle } from "@/components/ui";
import type { Card as CardT } from "@/lib/store/types";

export function Stage({ cards }: { cards: CardT[] }) {
  const act = (id: string, action: "accept" | "dismiss") => {
    void fetch(`/api/cards/${id}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action }),
    });
  };

  const [showOlder, setShowOlder] = useState(false);
  const all = [...cards].reverse().filter((c) => c.kind !== "proposal" || c.status === "open");
  const visible = showOlder ? all : all.slice(0, 3);
  const older = all.length - 3;

  return (
    <section>
      <SectionTitle>stage</SectionTitle>
      <div className="flex flex-col gap-2">
        {visible.length === 0 && (
          <Card className="text-[13px] text-ink-dim">cards from the shepherd appear here.</Card>
        )}
        {visible.map((c) => (
          <Card key={c.id}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="text-[13px] font-medium">{c.title}</div>
              <Chip>{c.kind}</Chip>
            </div>
            {c.kind === "markdown" && (
              <div className="prose-sm text-[13px] leading-5 text-ink-dim [&_li]:ml-4 [&_li]:list-disc [&_p]:mb-1">
                <ReactMarkdown>{c.body}</ReactMarkdown>
              </div>
            )}
            {c.kind === "table" && (
              <table className="w-full text-[12px]">
                <thead>
                  <tr>{c.columns.map((col) => <th key={col} className="border-b border-line pb-1 text-left font-medium text-ink-dim">{col}</th>)}</tr>
                </thead>
                <tbody>
                  {c.rows.map((r, i) => (
                    <tr key={i}>{r.map((cell, j) => <td key={j} className="border-b border-line-soft py-1 pr-2">{cell}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            )}
            {c.kind === "proposal" && (
              <div className="flex flex-col gap-2">
                <div className="text-[12px] text-ink-dim">{c.why}</div>
                <div className="font-mono text-[11px] text-ink-dim">
                  {c.microbot.id} · every {c.microbot.schedule.every} · {c.microbot.tools.join(", ")}
                </div>
                <div className="text-[12px] leading-5 text-ink-dim">{c.microbot.mission}</div>
                <div className="flex gap-1.5">
                  <Btn tone="accent" onClick={() => act(c.id, "accept")}>accept</Btn>
                  <Btn onClick={() => act(c.id, "dismiss")}>dismiss</Btn>
                </div>
              </div>
            )}
          </Card>
        ))}
        {older > 0 && (
          <button
            onClick={() => setShowOlder(!showOlder)}
            className="self-start text-[11px] text-ink-dim hover:text-ink"
          >
            {showOlder ? "show less" : `older (${older})`}
          </button>
        )}
      </div>
    </section>
  );
}

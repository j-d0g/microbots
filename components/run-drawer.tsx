"use client";

import { useEffect, useState } from "react";

type Step = { stepId: string; name: string; status: string; attempt: number; startedAt?: string; completedAt?: string | null };
type RunInfo = { run: { runId: string; name: string; status: string; startedAt?: string; completedAt?: string | null }; steps: Step[] };

export function RunDrawer({ runId, onClose }: { runId: string; onClose: () => void }) {
  const [data, setData] = useState<RunInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/runs/${runId}`)
      .then((r) => r.json())
      .then((d) => alive && (d.error ? setError(d.error) : setData(d)))
      .catch((e) => alive && setError(String(e)));
    return () => {
      alive = false;
    };
  }, [runId]);

  return (
    <div className="fixed inset-y-0 right-0 z-40 w-80 border-l border-line bg-panel p-4 shadow-2xl">
      <div className="mb-3 flex items-center justify-between">
        <div className="text-[13px] font-medium">run steps</div>
        <button onClick={onClose} className="text-ink-dim hover:text-ink">×</button>
      </div>
      <div className="mb-3 font-mono text-[10px] text-ink-dim">{runId}</div>
      {error && <div className="text-[12px] text-bad">{error}</div>}
      {!data && !error && <div className="text-[12px] text-ink-dim">loading…</div>}
      {data && (
        <div className="flex flex-col gap-1.5">
          {data.steps.length === 0 && <div className="text-[12px] text-ink-dim">no steps recorded.</div>}
          {data.steps.map((s) => (
            <div key={s.stepId} className="flex items-center justify-between rounded-lg border border-line-soft px-2 py-1.5">
              <span className="font-mono text-[11px]">{s.name}</span>
              <span className={`text-[11px] ${s.status === "completed" ? "text-good" : s.status === "failed" ? "text-bad" : "text-warn"}`}>
                {s.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

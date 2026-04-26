"use client";

import { Handle, Position, type NodeProps } from "reactflow";
import type { WorkflowStepNode } from "./types";
import { cn } from "@/lib/cn";

const STATUS_DOT: Record<WorkflowStepNode["status"], string> = {
  idle: "bg-ink-35",
  active: "bg-accent-indigo animate-pulse",
  success: "bg-confidence-high",
  error: "bg-confidence-low",
};

const STATUS_BORDER: Record<WorkflowStepNode["status"], string> = {
  idle: "border-rule/60",
  active: "border-accent-indigo",
  success: "border-confidence-high/70",
  error: "border-confidence-low/70",
};

const TYPE_LABEL: Record<WorkflowStepNode["type"], string> = {
  "run-manually": "manual",
  "run-on-trigger": "trigger",
  "run-on-schedule": "schedule",
  standard: "step",
};

export function WorkflowNode({ data }: NodeProps<WorkflowStepNode>) {
  const status = data.status ?? "idle";
  return (
    <div
      data-testid={`wf-node-${data.id}`}
      data-status={status}
      className={cn(
        "rounded border bg-paper-2 px-2.5 py-1.5 font-mono shadow-sm",
        "min-w-[180px] max-w-[220px]",
        STATUS_BORDER[status],
      )}
    >
      <Handle
        type="target"
        position={Position.Top}
        style={{
          width: 8,
          height: 8,
          background: "var(--color-rule, #888)",
          border: "1px solid var(--color-paper-2, #fff)",
        }}
      />

      <div className="flex items-center gap-1.5">
        <span
          aria-label={`status:${status}`}
          className={cn("h-1.5 w-1.5 shrink-0 rounded-full", STATUS_DOT[status])}
        />
        <span className="truncate text-[11px] text-ink-90">{data.label}</span>
      </div>

      {data.description ? (
        <p className="mt-0.5 line-clamp-2 text-[10px] leading-tight text-ink-35">
          {data.description}
        </p>
      ) : null}

      <div className="mt-1 flex items-center justify-between gap-1.5">
        <span className="rounded bg-paper-1/60 px-1 py-px text-[9px] uppercase tracking-wider text-ink-35">
          {TYPE_LABEL[data.type] ?? "step"}
        </span>
        {data.integration ? (
          <span className="truncate rounded bg-accent-indigo-soft px-1 py-px text-[9px] text-accent-indigo">
            {data.integration}
          </span>
        ) : data.category && data.category !== "processing" ? (
          <span className="truncate text-[9px] text-ink-35">{data.category}</span>
        ) : null}
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        style={{
          width: 8,
          height: 8,
          background: "var(--color-rule, #888)",
          border: "1px solid var(--color-paper-2, #fff)",
        }}
      />
    </div>
  );
}

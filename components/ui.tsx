import type { ReactNode } from "react";

export function Chip({ children, tone = "dim" }: { children: ReactNode; tone?: "dim" | "accent" | "warn" | "bad" | "good" }) {
  const tones = {
    dim: "text-ink-dim border-line",
    accent: "text-accent border-accent/40 bg-accent-dim",
    warn: "text-warn border-warn/40",
    bad: "text-bad border-bad/40",
    good: "text-good border-good/40",
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] leading-4 whitespace-nowrap ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-card border border-line bg-panel p-3 ${className}`}>{children}</div>
  );
}

export function Btn({
  children, onClick, tone = "default", disabled,
}: {
  children: ReactNode;
  onClick?: () => void;
  tone?: "default" | "accent" | "ghost";
  disabled?: boolean;
}) {
  const tones = {
    default: "border-line text-ink-dim hover:text-ink hover:border-line",
    accent: "border-accent/50 text-accent hover:bg-accent-dim",
    ghost: "border-transparent text-ink-dim hover:text-ink",
  };
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`rounded-lg border px-2 py-1 text-[11px] leading-4 transition-colors disabled:opacity-40 ${tones[tone]}`}
    >
      {children}
    </button>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2 flex items-baseline justify-between">
      <h2 className="text-[11px] font-medium uppercase tracking-widest text-ink-dim">{children}</h2>
      {right}
    </div>
  );
}

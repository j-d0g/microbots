import type { Schedule } from "@/lib/store/types";

const EVERY_MS: Record<Exclude<Schedule["every"], "manual">, number> = {
  "15m": 15 * 60_000,
  "1h": 60 * 60_000,
  "6h": 6 * 60 * 60_000,
  "1d": 24 * 60 * 60_000,
};

export function everyMs(every: Schedule["every"]): number | null {
  return every === "manual" ? null : EVERY_MS[every];
}

export function nextRunFrom(every: Schedule["every"], from = Date.now()): string | undefined {
  const ms = everyMs(every);
  return ms === null ? undefined : new Date(from + ms).toISOString();
}

export function relativeTime(iso: string | undefined, now = Date.now()): string {
  if (!iso) return "never";
  const diff = new Date(iso).getTime() - now;
  const s = Math.abs(diff) / 1000;
  const [n, u] =
    s < 60 ? [Math.round(s), "s"]
    : s < 3600 ? [Math.round(s / 60), "m"]
    : s < 86400 ? [Math.round(s / 3600), "h"]
    : [Math.round(s / 86400), "d"];
  if (diff >= 0) return `in ${n}${u}`;
  return s < 60 ? "just now" : `${n}${u} ago`;
}

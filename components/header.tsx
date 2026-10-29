"use client";

import { Btn, Chip } from "@/components/ui";
import { fleetSummary } from "@/lib/derive";
import type { PublicState } from "@/lib/hooks/use-mission-state";

export function Header({
  state, speakerOn, onToggleSpeaker, onHush,
}: {
  state: PublicState;
  speakerOn: boolean;
  onToggleSpeaker: () => void;
  onHush: () => void;
}) {
  return (
    <header className="flex items-center justify-between border-b border-line-soft px-5 py-3">
      <div className="flex items-center gap-3">
        <span className="text-[15px] font-medium tracking-tight">microbots</span>
        <Chip tone="dim">{fleetSummary(state)}</Chip>
      </div>
      <div className="flex items-center gap-2">
        <Btn tone={speakerOn ? "accent" : "default"} onClick={onToggleSpeaker}>
          speaker {speakerOn ? "on" : "off"}
        </Btn>
        <Btn onClick={onHush}>hush</Btn>
        <Btn
          onClick={() => {
            void fetch("/api/tick", { method: "POST" });
          }}
        >
          run due now
        </Btn>
      </div>
    </header>
  );
}

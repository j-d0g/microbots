"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Header } from "@/components/header";
import { Today } from "@/components/today";
import { Stage } from "@/components/stage";
import { MicrobotBoard } from "@/components/microbot-board";
import { TaskBoard } from "@/components/task-board";
import { Feed } from "@/components/feed";
import { ShepherdDock } from "@/components/shepherd-dock";
import { useMissionState } from "@/lib/hooks/use-mission-state";
import { fixtureState } from "@/lib/store/fixture";
import { getSpeaker } from "@/lib/voice/speaker";

const MOCK = process.env.NEXT_PUBLIC_MOCK === "1";

export default function Page() {
  const mockState = useMemo(() => (MOCK ? fixtureState() : undefined), []);
  const { state } = useMissionState(mockState);
  const [speakerOn, setSpeakerOn] = useState(false);
  const seen = useRef(new Set<string>());

  const speaker = getSpeaker();
  useEffect(() => {
    speaker.setEnabled(speakerOn);
  }, [speakerOn, speaker]);

  useEffect(() => {
    for (const e of state.events) {
      if (seen.current.has(e.id)) continue;
      seen.current.add(e.id);
      if (!speakerOn || MOCK) continue;
      if (e.kind === "ask.opened" || (e.kind === "report" && e.priority === "high")) {
        if (e.say) speaker.speak(e.say);
      }
    }
  }, [state.events, speakerOn, speaker]);

  useEffect(() => {
    if (MOCK) return;
    const t = setInterval(() => void fetch("/api/tick", { method: "POST" }), 60_000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="flex h-screen flex-col">
      <Header
        state={state}
        speakerOn={speakerOn}
        onToggleSpeaker={() => {
          const next = !speakerOn;
          setSpeakerOn(next);
          if (!next) speaker.hush();
        }}
        onHush={() => speaker.hush()}
      />
      <main className="grid min-h-0 flex-1 grid-cols-12 gap-6 overflow-y-auto px-5 py-4">
        <div className="col-span-12 flex flex-col gap-6 lg:col-span-4">
          <Today state={state} />
          <Stage cards={state.cards} />
        </div>
        <div className="col-span-12 flex flex-col gap-6 lg:col-span-5">
          <MicrobotBoard state={state} />
          <TaskBoard state={state} />
        </div>
        <div className="col-span-12 flex min-h-0 flex-col lg:col-span-3">
          <Feed state={state} />
        </div>
      </main>
      <ShepherdDock mock={MOCK} speakerOn={speakerOn} />
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import type { State } from "@/lib/store/types";
import { emptyState } from "@/lib/store/types";

export type PublicState = Omit<State, "shepherd">;

export function useMissionState(mockState?: PublicState) {
  const [state, setState] = useState<PublicState>(mockState ?? emptyState());

  useEffect(() => {
    if (mockState) return;
    const es = new EventSource("/api/events");
    es.onmessage = (msg) => {
      const data = JSON.parse(msg.data) as { type: string; state: PublicState };
      if (data.type === "state") setState(data.state);
    };
    return () => es.close();
  }, [mockState]);

  return { state: mockState ?? state };
}

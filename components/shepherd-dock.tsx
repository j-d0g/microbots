"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { Btn, Chip } from "@/components/ui";
import { getSpeaker } from "@/lib/voice/speaker";

function messageText(m: UIMessage): string {
  return m.parts.filter((p) => p.type === "text").map((p) => (p as { text: string }).text).join(" ");
}

function toolNames(m: UIMessage): string[] {
  return m.parts
    .filter((p) => p.type.startsWith("tool-"))
    .map((p) => p.type.slice(5).replace(/_/g, " "));
}

type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
};

export function ShepherdDock({ mock, speakerOn }: { mock: boolean; speakerOn: boolean }) {
  const [historyLoaded, setHistoryLoaded] = useState(mock);
  const [mockMessages, setMockMessages] = useState<UIMessage[]>([]);
  const [input, setInput] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [listening, setListening] = useState(false);
  const recogRef = useRef<SpeechRecognitionLike | null>(null);
  const lastSpoken = useRef<string | null>(null);

  const { messages, sendMessage, status, setMessages } = useChat({
    transport: new DefaultChatTransport({ api: "/api/shepherd" }),
  });

  useEffect(() => {
    if (mock || historyLoaded) return;
    fetch("/api/shepherd/history")
      .then((r) => r.json())
      .then((d: { messages: UIMessage[] }) => {
        if (d.messages?.length) setMessages(d.messages);
      })
      .finally(() => setHistoryLoaded(true));
  }, [mock, historyLoaded, setMessages]);

  const all = mock ? mockMessages : messages;
  const thinking = !mock && (status === "submitted" || status === "streaming");
  const lastAssistant = [...all].reverse().find((m) => m.role === "assistant");

  useEffect(() => {
    if (!speakerOn || !lastAssistant || thinking) return;
    const text = messageText(lastAssistant);
    if (text && lastSpoken.current !== lastAssistant.id + text) {
      lastSpoken.current = lastAssistant.id + text;
      getSpeaker().speak(text);
    }
  }, [all, speakerOn, thinking, lastAssistant]);

  const send = useCallback(() => {
    const text = input.trim();
    if (!text) return;
    setInput("");
    getSpeaker().hush();
    if (mock) {
      const user: UIMessage = { id: `u${Date.now()}`, role: "user", parts: [{ type: "text", text }] };
      const reply: UIMessage = {
        id: `a${Date.now()}`, role: "assistant",
        parts: [{ type: "text", text: `mock mode — you said: ${text}` }],
      };
      setMockMessages((m) => [...m, user, reply]);
      return;
    }
    void sendMessage({ parts: [{ type: "text", text }] });
  }, [input, mock, sendMessage]);

  const toggleMic = () => {
    const w = window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike };
    if (!w.webkitSpeechRecognition) return;
    if (listening) {
      recogRef.current?.stop();
      return;
    }
    const rec = new w.webkitSpeechRecognition();
    rec.continuous = false;
    rec.interimResults = true;
    rec.lang = "en-GB";
    rec.onresult = (e) => {
      const t = Array.from(e.results as ArrayLike<ArrayLike<{ transcript: string }>>)
        .map((r) => r[0].transcript).join(" ");
      setInput(t);
    };
    rec.onend = () => setListening(false);
    recogRef.current = rec;
    rec.start();
    setListening(true);
  };

  const hasMic = useSyncExternalStore(
    () => () => {},
    () => "webkitSpeechRecognition" in window,
    () => false,
  );

  return (
    <section className="border-t border-line-soft bg-panel px-5 py-3">
      <div className="mx-auto flex max-w-4xl flex-col gap-2">
        {lastAssistant && (
          <div className="flex flex-col gap-1">
            <div className="text-[15px] leading-6">{messageText(lastAssistant) || "…"}</div>
            <div className="flex gap-1.5">
              {toolNames(lastAssistant).slice(0, 6).map((t, i) => (
                <Chip key={i}>{t}</Chip>
              ))}
            </div>
          </div>
        )}
        {all.length > 0 && (
          <button onClick={() => setExpanded(!expanded)} className="self-start text-[11px] text-ink-dim hover:text-ink">
            {expanded ? "hide transcript" : `transcript (${all.length})`}
          </button>
        )}
        {expanded && (
          <div className="flex max-h-56 flex-col gap-2 overflow-y-auto rounded-lg border border-line-soft p-3">
            {all.map((m) => (
              <div key={m.id} className="text-[12px] leading-5">
                <span className="mr-2 text-ink-dim">{m.role === "user" ? "you" : "shepherd"}</span>
                {messageText(m) || toolNames(m).join(", ")}
              </div>
            ))}
          </div>
        )}
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            placeholder={thinking ? "shepherd is thinking…" : "talk to the shepherd"}
            rows={2}
            className="flex-1 resize-none rounded-card border border-line bg-panel-2 px-3 py-2 text-[13px] leading-5 outline-none placeholder:text-ink-dim focus:border-accent/50"
          />
          {hasMic && (
            <Btn tone={listening ? "accent" : "default"} onClick={toggleMic}>
              {listening ? "listening" : "mic"}
            </Btn>
          )}
          <Btn tone="accent" onClick={send} disabled={!input.trim() || thinking}>
            send
          </Btn>
        </div>
      </div>
    </section>
  );
}

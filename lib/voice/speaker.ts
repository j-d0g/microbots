type QueueItem = { id: number; text: string };

let counter = 0;

class Speaker {
  private queue: QueueItem[] = [];
  private playing = false;
  private current: HTMLAudioElement | null = null;
  enabled = true;

  setEnabled(on: boolean) {
    this.enabled = on;
    if (!on) this.hush();
  }

  speak(text: string) {
    if (!this.enabled || !text.trim()) return;
    this.queue.push({ id: ++counter, text });
    void this.pump();
  }

  hush() {
    this.queue = [];
    this.current?.pause();
    this.current = null;
    this.playing = false;
  }

  private async pump() {
    if (this.playing) return;
    const item = this.queue.shift();
    if (!item) return;
    this.playing = true;
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: item.text }),
      });
      if (res.ok) {
        const url = URL.createObjectURL(await res.blob());
        const audio = new Audio(url);
        this.current = audio;
        await new Promise<void>((resolve) => {
          audio.onended = () => resolve();
          audio.onerror = () => resolve();
          void audio.play().catch(() => resolve());
        });
        URL.revokeObjectURL(url);
      }
    } finally {
      this.current = null;
      this.playing = false;
      void this.pump();
    }
  }
}

const g = globalThis as unknown as { __mbSpeaker?: Speaker };
export function getSpeaker(): Speaker {
  g.__mbSpeaker ??= new Speaker();
  return g.__mbSpeaker;
}

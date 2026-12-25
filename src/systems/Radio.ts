// Subtitle-based radio system: three speakers, priority queue, no overlap.
// Voice production is not available in this environment, so transmissions are
// rendered as speaker-identified subtitles with procedural radio audio.
export type Speaker = 'command' | 'mercer' | 'echo';
export interface Transmission { speaker: Speaker; text: string; priority: number; interference: boolean; }

export const CHAPTER_LINES: Record<number, Partial<Record<Speaker, string>>> = {
  0: { command: 'COMMAND / We hear you. That second voice is using your call sign.', echo: 'PILOT / I am still breathing. Follow the beacon.' },
  1: { command: 'COMMAND / The armory manifest is incomplete. Find what was taken.', mercer: 'MERCER / If you find the charts, read them aloud. I can hear them from here.' },
  2: { command: 'COMMAND / Get the generator online. I need a clean carrier.', mercer: 'MERCER / The annex hums when the grid is live. Do not trust the hum.' },
  3: { mercer: 'MERCER / Admission 000 was logged before the crash. You were never admitted.', echo: 'PILOT / Ward 4. The curtain moves when nobody is watching.' },
  4: { mercer: 'MERCER / Below grade, they learned the evacuation code by repetition.', echo: 'PILOT / Keep walking. I know where you are.' },
  5: { mercer: 'MERCER / The sample is a nervous system, not a specimen. Burn the copies if you must.', command: 'COMMAND / Preserve the research. Command will recover it.' },
  6: { echo: 'PILOT / It remembers every attempt. It knows the next one.', mercer: 'MERCER / The transmitter is biological. Silence it, or feed it.' },
  7: { command: 'COMMAND / Last flight. Decide on the roof.', echo: 'PILOT / Please. Burn it. Please.' },
};

export class Radio {
  private queue: Transmission[] = [];
  private current: Transmission | undefined;
  private remaining = 0;
  private log: Transmission[] = [];

  say(speaker: Speaker, text: string, priority = 1): void {
    const interference = this.log.some(e => e.text === text && e.speaker !== speaker);
    this.queue.push({ speaker, text, priority, interference });
    this.queue.sort((a, b) => b.priority - a.priority);
  }

  /** Advance the queue; only one transmission is ever active. */
  update(dt: number): void {
    if (this.remaining > 0) {
      this.remaining -= dt;
      if (this.remaining > 0) return;
    }
    const next = this.queue.shift();
    if (!next) { this.current = undefined; return; }
    this.current = next; this.remaining = Math.max(2, next.text.length / 12); this.log.push(next);
  }

  get active(): Transmission | undefined { return this.current; }
  get history(): readonly Transmission[] { return this.log; }
  replay(): Transmission[] { return [...this.log]; }
  reset(): void { this.queue = []; this.current = undefined; this.remaining = 0; }
}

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

// ---------------------------------------------------------------------------
// V5.5 — Portable radio: a physical, tunable receiver on its own seeded
// stream. Campaign transmissions (the Radio class above) are mandatory and
// independent; this device is optional flavour, information and risk.
// ---------------------------------------------------------------------------

export type StationKind = 'useful' | 'misleading' | 'disturbing' | 'incomplete' | 'anomalous' | 'numbers' | 'weather';

export interface FrequencyDef {
  id: string;
  mhz: number;
  name: string;
  kind: StationKind;
  /** Signal Exposure required to hear this station at all. */
  exposureMin: number;
  /** Stations needing grid power go quiet (and noisy) during blackouts. */
  powerRequired: boolean;
  /** Location id the station is strongest on; elsewhere it is fainter. */
  home?: 'outpost' | 'hospital' | 'office';
  lines: string[];
}

export const FREQUENCIES: FrequencyDef[] = [
  { id: 'command', mhz: 88.1, name: 'Military Command', kind: 'useful', exposureMin: 0, powerRequired: true, home: 'outpost', lines: [
    'COMMAND / Channel 88.1 secure. Perimeter holds. Report by grid square.',
    'COMMAND / Copy that. Barricades on the north lane are rated to hold. Keep them manned.',
    'COMMAND / We are short on signal, not on orders. Stay on frequency.',
  ]},
  { id: 'evacuation', mhz: 94.7, name: 'Emergency Evacuation', kind: 'useful', exposureMin: 0, powerRequired: false, lines: [
    'EVAC / Evacuation corridor opens at the next bell. Do not gather. Move.',
    'EVAC / All clear on the south route. The north route is not clear. Repeat: not clear.',
    'EVAC / If you hear this and the power is out, you are on battery only. Conserve.',
  ]},
  { id: 'hospital', mhz: 101.3, name: 'Saint Mercy Comms', kind: 'incomplete', exposureMin: 0, powerRequired: true, home: 'hospital', lines: [
    'MERCY / Admissions to Ward 4. Admissions to Ward 4. Repeat.',
    'MERCY / Doctor, your patient is asking for the radio. The patient is not in the room.',
    'MERCY / Landing three is closed. Landing three is closed. Do not use landing three.',
  ]},
  { id: 'maintenance', mhz: 103.9, name: 'Maintenance', kind: 'useful', exposureMin: 0, powerRequired: false, home: 'outpost', lines: [
    'MAINT / Pump room hums when the grid is live. If it stops humming, check the annex first.',
    'MAINT / The tunnels flood on a schedule nobody wrote down. Trust the waterline, not the clock.',
    'MAINT / Generator two is louder than it should be. That is normal. That is not normal.',
  ]},
  { id: 'security', mhz: 106.2, name: 'Security Dispatch', kind: 'misleading', exposureMin: 0, powerRequired: true, lines: [
    'SEC-DISP / All quiet on the roof. Nothing on the roof. Nothing ever on the roof.',
    'SEC-DISP / Do not answer the intercom in Ward 4. It is not a person. It is not a person.',
    'SEC-DISP / The freight lift is safe. The freight lift is safe. The freight lift is safe.',
  ]},
  { id: 'civilian', mhz: 108.5, name: 'Civilian Emergency Broadcast', kind: 'disturbing', exposureMin: 0, powerRequired: false, lines: [
    'CIV / Please remain calm. The sky is not falling. The sky is doing something else.',
    'CIV / If the lights go out, do not run toward the hum. The hum is counting.',
    'CIV / We have lost contact with the hospital. We have lost contact with the hospital. We have lost contact.',
  ]},
  { id: 'numbers', mhz: 112.4, name: 'Numbers Station', kind: 'numbers', exposureMin: 0, powerRequired: false, lines: [
    '... 4-4-2. 9-1-7. 3-3-0. 12-12. 12-12. ...',
    '... KILNS. REPEATER. NINE. SEVEN. ...',
    '... 0-0-0. 0-0-0. ...',
  ]},
  { id: 'research', mhz: 115.0, name: 'Research Personnel', kind: 'incomplete', exposureMin: 0, powerRequired: true, home: 'hospital', lines: [
    'RES / The sample is not a specimen. It is a nervous system. It is listening.',
    'RES / Burn the copies if you must. Do not burn the original. Do not burn the original.',
    'RES / Admission 000 was logged before the crash. You were never admitted.',
  ]},
  { id: 'weather', mhz: 118.6, name: 'Automated Weather', kind: 'weather', exposureMin: 0, powerRequired: false, lines: [
    'WX / Conditions: overcast. Wind north-west, gusting. Visibility poor. Temperature falling.',
    'WX / A low-pressure system is approaching from the north. Expect thunder. Expect thunder.',
    'WX / This recording was made before the storm. This recording was made before the storm.',
  ]},
  { id: 'distress', mhz: 121.1, name: 'Survivor Distress', kind: 'disturbing', exposureMin: 0, powerRequired: false, lines: [
    '...anyone? Anyone on 121.1? I am behind the barricade and it is moving.',
    '...do not come for me. The pack is heavy. The pack is full. The pack is full of me.',
    '...if this is a recording, someone is standing behind my chair.',
  ]},
  { id: 'anomalous', mhz: 124.8, name: 'Anomalous Broadcast', kind: 'anomalous', exposureMin: 25, powerRequired: false, lines: [
    '...you are holding the radio wrong. Turn it over. Turn it over.',
    '...the helicopter is not coming back. The helicopter never left.',
    '...your previous attempt is still on this frequency. It is still transmitting.',
  ]},
  { id: 'hidden', mhz: 127.3, name: 'The Second Crew', kind: 'anomalous', exposureMin: 40, powerRequired: false, lines: [
    'SECOND CREW / We are not dead. We are between attempts. Grid square 9-9. Follow the signal.',
    'SECOND CREW / The coordinates change when you look away. Look away. Look away.',
    'SECOND CREW / You have heard this before. You have heard this before. You have heard this before.',
  ]},
  { id: 'office', mhz: 129.9, name: 'Orbit Systems PA', kind: 'misleading', exposureMin: 0, powerRequired: true, home: 'office', lines: [
    'PA / The last shift is now. Overtime is mandatory. Smile for the clock.',
    'PA / Please return to your desks. Please return to your desks. Please.',
    'PA / The boardroom meeting has been moved. The boardroom meeting has been moved to next year.',
  ]},
  { id: 'longshift', mhz: 131.4, name: 'The Long Shift', kind: 'disturbing', exposureMin: 15, powerRequired: false, lines: [
    '...the typing pool is still typing. It has been typing since 1966.',
    '...do not answer the telephone. The telephone knows your name.',
    '...you are the only one who left. You are the only one who left. You are the only one.',
  ]},
];

export const TUNE_MIN = 87.5;
export const TUNE_MAX = 133.0;
export const TUNE_STEP = 0.05;

export interface RadioContext {
  location: 'outpost' | 'hospital' | 'office';
  power: boolean;
  /** Signal Exposure 0..100. */
  exposure: number;
  allowImitation?: boolean;
  /** An anomaly encounter is currently active. */
  anomalyActive: boolean;
  /** Dead-survivor names from Echoes, for distress calls. */
  deadSurvivors: string[];
  /** Coordinate of the player's previous death, if any. */
  previousDeath?: { x: number; z: number };
  draw: () => number;
  onTransmission: (speaker: Speaker, text: string, priority: number) => void;
}

export interface DiscoveredEntry { id: string; mhz: number; firstSeen: number; transcript?:string }

interface RadioStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

const RADIO_KEY = 'dead-sector.radio.v1';

export class PortableRadio {
  private evacCalls=0;
  raised = false;
  on = false;
  /** External speaker (audible in-world) vs earpiece (private). */
  speaker = false;
  volume = 0.7;
  battery = 100;
  tuned = 101.3;
  presets: number[] = [];
  discovered: DiscoveredEntry[] = [];
  /** Last computed reception static, 0 (clean) .. 1 (pure noise). */
  staticLevel = 1;
  private cooldowns = new Map<string, number>();
  private elapsed = 0;
  private store?: RadioStore;

  constructor(store?: RadioStore) {
    if (store) {
      this.store = store;
      try {
        const raw = store.getItem(RADIO_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<PortableRadio>;
          if (Array.isArray(parsed.presets)) this.presets = [...new Set(parsed.presets.filter(n=>Number.isFinite(n)&&n>=TUNE_MIN&&n<=TUNE_MAX))].slice(0,12);
          if (Array.isArray(parsed.discovered)) this.discovered = parsed.discovered.filter(d=>d&&FREQUENCIES.some(f=>f.id===d.id)&&
            (d.transcript===undefined||typeof d.transcript==='string')).slice(0,FREQUENCIES.length);
          if (typeof parsed.battery === 'number') this.battery = Math.max(0, Math.min(100, parsed.battery));
        }
      } catch { /* corrupt storage — start clean */ }
    }
  }

  private persist(): void {
    if (!this.store) return;
    try {
      this.store.setItem(RADIO_KEY, JSON.stringify({ presets: this.presets, discovered: this.discovered, battery: this.battery }));
    } catch { /* storage unavailable — session only */ }
  }

  reset(){
    this.raised=this.on=this.speaker=false;
    this.battery=100;
    this.staticLevel=1;
    this.tuned=101.3;
    this.evacCalls=0;
    this.elapsed=0;
    this.cooldowns.clear();
  }

  snapshot(){
    return {evacCalls:this.evacCalls,battery:this.battery,tuned:this.tuned,volume:this.volume,speaker:this.speaker,
      elapsed:this.elapsed,cooldowns:[...this.cooldowns.entries()]};
  }

  restore(data?:ReturnType<PortableRadio['snapshot']>){
    this.reset();
    if(!data)return;
    this.evacCalls=data.evacCalls??0;
    this.tuned=data.tuned;
    this.battery=data.battery;
    this.setVolume(data.volume);
    this.speaker=data.speaker;
    this.elapsed=data.elapsed;
    this.cooldowns=new Map(data.cooldowns);
  }

  recall(){
    if(!this.presets.length)return false;
    this.tuned=this.presets.find(n=>n>this.tuned+.001)??this.presets[0];
    return true;
  }

  toggleRaise(): boolean { this.raised = !this.raised; return this.raised; }

  setOn(on: boolean): boolean {
    if (on && this.battery <= 0) return false; // dead battery
    this.on = on;
    return this.on;
  }

  toggleSpeaker(): boolean { this.speaker = !this.speaker; return this.speaker; }

  tune(delta: number): number {
    this.tuned = Math.min(TUNE_MAX, Math.max(TUNE_MIN, Math.round((this.tuned + delta) / TUNE_STEP) * TUNE_STEP));
    return this.tuned;
  }

  setVolume(v: number): number { this.volume = Math.min(1, Math.max(0, v)); return this.volume; }

  savePreset(): boolean {
    if(this.presets.length>=12&&!this.presets.includes(this.tuned))return false;
    if (!this.presets.includes(this.tuned)) { this.presets.push(this.tuned); this.presets.sort((a, b) => a - b); this.persist(); }
    return true;
  }

  /** Nearest station within tuning tolerance, or undefined. */
  station(): FrequencyDef | undefined {
    return FREQUENCIES.find(f => Math.abs(f.mhz - this.tuned) < 0.06);
  }

  /** Reception quality 0..1 for a station under current conditions. */
  signal(freq: FrequencyDef, ctx: Pick<RadioContext, 'exposure' | 'power' | 'anomalyActive' | 'location'>): number {
    if (ctx.exposure < freq.exposureMin) return 0;
    if (freq.powerRequired && !ctx.power) return 0.12;
    let s = 1;
    if (freq.home && freq.home !== ctx.location) s -= 0.25;
    if (ctx.anomalyActive) s -= 0.4;
    if (this.battery < 20) s -= 0.3;
    return Math.max(0, Math.min(1, s));
  }

  staticFor(signal: number): number {
    return Math.max(0, Math.min(1, 1 - signal));
  }

  update(dt: number, ctx: RadioContext): void {
    this.elapsed += dt;
    if (!this.on || this.battery <= 0) { this.staticLevel = 1; return; }
    this.battery = Math.max(0, this.battery - dt / (20 * 60) * 100); // ~20 minutes of listening
    if (this.battery <= 0) { this.on = false; this.persist(); this.staticLevel = 1; return; }
    const freq = this.station();
    if (!freq) { this.staticLevel = 0.85; return; }
    const sig = this.signal(freq, ctx);
    this.staticLevel = this.staticFor(sig);
    if (sig < 0.35) return;
    if ((this.cooldowns.get(freq.id) ?? 0) > this.elapsed) return;
    this.cooldowns.set(freq.id, this.elapsed + 9 + ctx.draw() * 10);
    if (!this.discovered.some(d => d.id === freq.id)) {
      this.discovered.push({ id: freq.id, mhz: freq.mhz, firstSeen: Date.now() });
    }
    this.emit(freq, {...ctx,onTransmission:(speaker,text,priority)=>{
      const entry=this.discovered.find(d=>d.id===freq.id)!;
      if(entry.transcript!==text){entry.transcript=text;this.persist();}
      ctx.onTransmission(speaker,text,priority);
    }});
  }

  private emit(freq: FrequencyDef, ctx: RadioContext): void {
    // Establish a real instruction before the imitation. Never edit mission state.
    if(freq.id==='evacuation'&&ctx.allowImitation){
      const falseCall=ctx.exposure>=60&&this.evacCalls%2===1;
      this.evacCalls++;
      ctx.onTransmission(falseCall?'echo':'command',falseCall
        ?'EVAC / Correction. Ignore the beacon. Leave the pad when the rotor stops.'
        :'EVAC / Stay inside the marked pad during pickup. Follow the beacon.',2);
      return;
    }
    // Dead survivors occasionally transmit on distress at higher exposure.
    if (freq.id === 'distress' && ctx.exposure >= 35 && ctx.deadSurvivors.length && ctx.draw() < 0.4) {
      const name = ctx.deadSurvivors[Math.floor(ctx.draw() * ctx.deadSurvivors.length)];
      const where = ctx.previousDeath ? ` Last fix: grid ${Math.round(ctx.previousDeath.x)}, ${Math.round(ctx.previousDeath.z)}.` : '';
      ctx.onTransmission('echo', `DEAD SURVIVOR / ${name} here. I am still on 121.1.${where} Do not answer.`, 2);
      return;
    }
    const text = freq.lines[Math.floor(ctx.draw() * freq.lines.length)];
    // At high exposure, transmissions reverse and distort.
    if (ctx.exposure >= 60 && ctx.draw() < 0.3) {
      ctx.onTransmission(freq.kind === 'anomalous' ? 'echo' : 'command', [...text].reverse().join('') + ' ...static...', 1);
      return;
    }
    ctx.onTransmission(freq.kind === 'anomalous' ? 'echo' : 'command', text, freq.kind === 'useful' ? 2 : 1);
  }
}

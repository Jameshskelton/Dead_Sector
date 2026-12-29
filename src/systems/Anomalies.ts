import {mercyX} from '../world/Elevation';
// The Anomaly System (V5.4.0): a modular, seeded director for handcrafted
// environmental encounters. Pure logic only — rendering and audio live in
// AnomalyEffects; Game.ts only feeds context and records discoveries.
// Nothing here is lethal, blocks exits, or touches mandatory progression.

export type AnomalyLocation = 'outpost' | 'hospital' | 'office';
export type AnomalyTier = 'uncommon' | 'rare' | 'extremely-rare' | 'unique';

export const TIER_EXPOSURE: Record<AnomalyTier, number> = {
  uncommon: 0, rare: 10, 'extremely-rare': 25, unique: 40,
};

export interface AnomalyDef {
  id: string;
  location: AnomalyLocation;
  tier: AnomalyTier;
  /** Internal catalogue name. Never shown during gameplay. */
  name: string;
  chapterMin: number;
  /** Seconds before the same encounter may fire again. */
  cooldown: number;
  /** Seconds the encounter lasts. */
  duration: number;
  /** Relative pick weight within eligible candidates. */
  weight: number;
  /** Encounters sharing a conflict group cannot run simultaneously. */
  conflict: string;
  needsPower?: boolean;
  needsDark?: boolean;
  /** Only fire while the player can see the anchor (line of sight). */
  needsVisible?: boolean;
  /** Only fire while the player cannot see the anchor. */
  needsHidden?: boolean;
  /** Atmospheric only: safe for Orbit Systems without touching wave balance. */
  atmospheric?: boolean;
  anchor: { x: number; z: number };
  /** Survivor-written observation stored in the Discovery Archive. */
  observation: string;
  /** Evidence recovered with the encounter. */
  evidence: string;
}

const d = (
  id: string, location: AnomalyLocation, tier: AnomalyTier, name: string,
  chapterMin: number, cooldown: number, duration: number, weight: number,
  conflict: string, anchor: { x: number; z: number },
  observation: string, evidence: string, extra: Partial<AnomalyDef> = {},
): AnomalyDef => ({ id, location, tier, name, chapterMin, cooldown, duration, weight, conflict, anchor:location==='hospital'?{x:anchor.x+mercyX,z:anchor.z}:anchor, observation, evidence, ...extra });

export const ANOMALIES: AnomalyDef[] = [
  // --- Outpost 13 ---------------------------------------------------------
  d('helicopter', 'outpost', 'uncommon', 'The Empty Helicopter', 1, 240, 18, 10, 'sky', { x: 0, z: -30 },
    'A helicopter crossed the courtyard and never landed. The searchlight passed over us like it was looking for somebody else.',
    'Torn strip of rotor tape, still warm.'),
  d('audience', 'outpost', 'rare', 'The Audience', 2, 300, 25, 5, 'windows', { x: -6.25, z: -12 },
    'Faces in the barracks windows. When I went inside, every bed was empty and the glass was cold.',
    'A name tag on the windowsill, face down.', { needsVisible: true }),
  d('second-patrol', 'outpost', 'rare', 'The Second Patrol', 2, 360, 30, 5, 'patrol', { x: 12, z: 8 },
    'A flashlight moved like a patrol, and there was shooting in the dark. Whatever it was left a pack behind.',
    'A dropped field pack, untouched.'),
  d('wrong-time', 'outpost', 'unique', 'The Wrong Time', 4, 600, 20, 1, 'courtyard', { x: 0, z: 0 },
    'The courtyard clock stopped at the exact time I died. I have checked. It is not the same clock.',
    'A clock face, stopped.'),
  d('formation', 'outpost', 'uncommon', 'The Formation', 2, 200, 20, 10, 'crash', { x: 30, z: -25 },
    'They stood in a line by the wreck, facing the same way, not moving. The ones at the end were facing me.',
    'Nothing. The ground was undisturbed.', { needsVisible: true, needsDark: true }),
  d('return-signal', 'outpost', 'rare', 'The Return Signal', 3, 300, 14, 5, 'radio', { x: 40, z: -32 },
    'The radio read back my own run like a dispatch report. It knew how many I had killed.',
    'A tape labelled with my name.'),
  d('missing-body', 'outpost', 'extremely-rare', 'The Missing Body', 3, 480, 45, 2, 'body', { x: -14, z: 6 },
    'I saw a body. I came back and there was a drag trail and nothing else. The ground remembered it better than I did.',
    'A drag trail in the dust.', { needsDark: true }),
  d('knock', 'outpost', 'uncommon', 'The Knock', 1, 180, 16, 10, 'door', { x: -27, z: 8 },
    'Knocking from behind a sealed door. Three knocks, a pause, three knocks. The door did not budge.',
    'Scuff marks at the door seal.'),

  // --- Saint Mercy Hospital ----------------------------------------------
  d('wrong-floor', 'hospital', 'rare', 'The Wrong Floor', 2, 300, 20, 5, 'lift', { x: -4.65, z: 1 },
    'The lift panel offered a floor that is not on the plan. I did not press it. I have not stopped thinking about it.',
    'A floor indicator, photographed in my head.', { needsVisible: true }),
  d('occupied-bed', 'hospital', 'uncommon', 'The Occupied Bed', 1, 200, 30, 10, 'ward', { x: 16, z: 8 },
    'The bed was empty. I turned away for ten seconds and somebody was sitting up in it, watching the curtain.',
    'A pillow turned down, though nobody sleeps there.', { needsHidden: true }),
  d('heart-monitor', 'hospital', 'rare', 'The Heart Monitor', 2, 300, 24, 5, 'monitor', { x: 22, z: 12 },
    'The monitor was unplugged. It traced my pulse anyway. When I bled, it dipped. When I rested, it calmed.',
    'A monitor with no cable, still warm.', { needsPower: true }),
  d('ward', 'hospital', 'uncommon', 'The Ward', 1, 240, 18, 10, 'ward', { x: 0, z: 8 },
    'Every bed beat at once. Same rhythm, same second. The ward was listening to one heart through many walls.',
    'Nothing. The beds were cold.'),
  d('patient', 'hospital', 'extremely-rare', 'The Patient', 3, 360, 30, 2, 'patient', { x: 16, z: -16 },
    'A patient walked down the corridor and through a door that opens onto a wall. I followed. The room was empty.',
    'Wet footprints that stopped mid-room.'),
  d('intercom', 'hospital', 'uncommon', 'The Intercom', 1, 240, 16, 10, 'intercom', { x: 0, z: 32 },
    'The intercom called me by what I was carrying, not by name. It knew I was hurt before I felt it.',
    'A dead intercom handset.'),
  d('empty-wheelchair', 'hospital', 'uncommon', 'The Empty Wheelchair', 1, 200, 26, 10, 'wheelchair', { x: 0, z: 8 },
    'The wheelchair rolled down the ward by itself. Slowly. It stopped where I was standing, then it was gone.',
    'A wheel print, one side only.'),
  d('surgery', 'hospital', 'unique', 'The Surgery', 4, 600, 24, 1, 'surgery', { x: -16, z: -16 },
    'The theatre lights came up over an empty table and showed me a note I had never seen. It was addressed to me.',
    'A theatre note, still wet with antiseptic.', { needsPower: true }),

  // --- Orbit Systems ------------------------------------------------------
  d('last-shift', 'office', 'uncommon', 'The Last Shift', 1, 200, 20, 10, 'office', { x: -20, z: 14 },
    'Every typewriter in the pool began at the same time. The paper filled with the same line, over and over.',
    'A sheet of carbon paper, blank on one side.', { atmospheric: true }),
  d('occupied-chair', 'office', 'uncommon', 'The Occupied Chair', 1, 200, 18, 10, 'office', { x: 0, z: 14 },
    'The chair turned itself around to face me. Slowly, like it was deciding whether to stay.',
    'A chair, still warm.', { atmospheric: true }),
  d('meeting', 'office', 'rare', 'The Meeting', 2, 300, 22, 5, 'office', { x: 0, z: 11 },
    'There were people seated behind the boardroom glass. Too many chairs. None of them moved, but they were all looking.',
    'A seating plan with every name crossed out.', { atmospheric: true, needsVisible: true }),
  d('telephone', 'office', 'rare', 'The Telephone', 2, 300, 40, 5, 'office', { x: 20, z: 9 },
    'The handset rang, then went quiet when I answered. A breathing sound, then a dial tone that was not a dial tone.',
    'A telephone cord, cut at both ends.', { atmospheric: true }),
  d('smoking-desk', 'office', 'uncommon', 'The Smoking Desk', 1, 240, 22, 10, 'office', { x: 20, z: 14 },
    'The cigarette had been stubbed out hours ago. It lit itself again and burned down to the holder, politely.',
    'An ashtray with one cigarette, still burning.', { atmospheric: true }),
  d('duplicate-employee', 'office', 'extremely-rare', 'The Duplicate Employee', 3, 300, 24, 2, 'office', { x: -20, z: 9 },
    'The same face in every photograph, on desks that had never shared a room. The nameplates were all different.',
    'A personnel photo, face scratched out.', { atmospheric: true }),
  d('presentation', 'office', 'unique', 'The Presentation', 4, 600, 20, 1, 'office', { x: 0, z: 12 },
    'The projector woke and showed us what was under the floor. I did not watch long enough to learn what it was.',
    'A film reel, labelled with a date that has not happened.', { atmospheric: true, needsPower: true }),
  d('overtime-shift', 'office', 'uncommon', 'The Overtime Shift', 1, 240, 24, 10, 'office', { x: 0, z: 0 },
    'The lights walked down the promenade in sequence, like people passing through rooms that were empty when I checked.',
    'A fuse panel with one switch burning.', { atmospheric: true, needsPower: true }),
];

/** Exposure gates also apply to tiers; unique encounters are archive-persistent. */
export function tierGate(tier: AnomalyTier): number { return TIER_EXPOSURE[tier]; }

export interface AnomalyContext {
  location: AnomalyLocation;
  chapter: number;
  wave: number;
  /** Signal Exposure level (0-100). */
  exposure: number;
  /** Dread Director stress (0-1). */
  stress: number;
  health: number;
  waveActive: boolean;
  power: boolean;
  dark: boolean;
  safeRoom: boolean;
  /** Seconds since the player last fired or scored a kill. */
  recentCombat: number;
  deaths: number;
  elapsed: number;
  daily: boolean;
  /** Campaign runs get the full catalogue; other modes get atmospheric weight. */
  campaign: boolean;
  /** Player currently has line of sight to the candidate anchor. */
  inView: boolean;
  reducedMotion: boolean;
  reducedFlashes: boolean;
}

export function isEligible(def: AnomalyDef, ctx: AnomalyContext, now: number, lastFired: Map<string, number>, firedThisRun: Set<string>, archived: Set<string>, visible?: boolean): boolean {
  const inView = visible ?? ctx.inView;
  if (def.location !== ctx.location) return false;
  if (firedThisRun.has(def.id)) return false;
  if (def.chapterMin > ctx.chapter) return false;
  if (def.tier === 'unique' && (firedThisRun.has(def.id) || archived.has(def.id))) return false;
  if (ctx.daily && def.tier !== 'uncommon' && def.tier !== 'rare') return false;
  if (ctx.daily && def.tier === 'rare' && ctx.wave < 6) return false;
  if (ctx.location === 'office' && !def.atmospheric) return false;
  if (!ctx.campaign && ctx.location!=='office' && def.tier === 'unique') return false;
  if (ctx.safeRoom) return false;
  if (ctx.health < 30) return false;
  if (ctx.waveActive && ctx.stress >= 0.35) return false;
  if (ctx.recentCombat < 8) return false;
  if (def.needsPower && !ctx.power) return false;
  if (def.needsDark && !ctx.dark) return false;
  if (def.needsVisible && !inView) return false;
  if (def.needsHidden && inView) return false;
  if (ctx.campaign && ctx.exposure < TIER_EXPOSURE[def.tier]) return false;
  if ((lastFired.get(def.id) ?? -Infinity) + def.cooldown > now) return false;
  return true;
}

export function eligibleAnomalies(defs: AnomalyDef[], ctx: AnomalyContext, now: number, lastFired: Map<string, number>, firedThisRun: Set<string>, archived: Set<string>, visibleFor?: (def: AnomalyDef) => boolean): AnomalyDef[] {
  return defs.filter(def => def.location===ctx.location && isEligible(def, ctx, now, lastFired, firedThisRun, archived, visibleFor?.(def)));
}

/** Weighted pick; recently seen encounters are strongly deprioritised. */
export function pickAnomaly(candidates: AnomalyDef[], draw: () => number, recent: string[]): AnomalyDef | undefined {
  if (!candidates.length) return undefined;
  let total = 0;
  const weights = candidates.map(def => {
    const w = recent.includes(def.id) ? def.weight * 0.15 : def.weight;
    total += w;
    return w;
  });
  let roll = draw() * total;
  for (let i = 0; i < candidates.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

export interface AnomalySnapshot {
  v: 1;
  elapsed: number;
  lastFired: [string, number][];
  fired: string[];
  counts: Record<string, number>;
  rng: number;
  /** Absolute elapsed time until the global cooldown lifts. */
  cd: number;
  recent: string[];
}

export class AnomalyDirector {
  private draw: () => number = () => Math.random();
  private elapsed = 0;
  private lastFired = new Map<string, number>();
  private fired = new Set<string>();
  private counts: Record<string, number> = {};
  private recent: string[] = [];
  private active: AnomalyDef | undefined;
  private globalCooldownUntil = 0;
  private runLimit = 8;
  private seenArchive = new Set<string>();

  /** Begin a run on an independent seeded stream. */
  begin(draw: () => number, opts: { runLimit?: number } = {}): void {
    this.draw = draw;
    this.elapsed = 0;
    this.lastFired.clear();
    this.fired.clear();
    this.counts = {};
    this.recent = [];
    this.active = undefined;
    this.globalCooldownUntil = 0;
    this.runLimit = opts.runLimit ?? 8;
  }

  /** Per-run fire cap (campaign ~8, endless ~6, office ~5). */
  get cap(): number { return this.runLimit; }
  get firedCount(): number { return this.fired.size; }
  get current(): AnomalyDef | undefined { return this.active; }

  /** Register persistent discoveries so unique encounters never repeat. */
  setArchive(seen: Iterable<string>): void {
    this.seenArchive = new Set(seen);
  }

  /** Advance the director clock; returns true when an encounter may start. */
  tick(dt: number): boolean {
    this.elapsed += dt;
    return this.elapsed >= this.globalCooldownUntil;
  }

  /**
   * Attempt to trigger one encounter. Returns the definition or undefined.
   * The caller must pass the context for the candidate anchor's visibility.
   */
  tryTrigger(ctx: AnomalyContext, visibleFor?: (def: AnomalyDef) => boolean, nearby?: (def:AnomalyDef)=>boolean): AnomalyDef | undefined {
    if (this.active || this.elapsed < this.globalCooldownUntil) return undefined;
    if (this.fired.size >= this.runLimit) return undefined;
    const candidates = eligibleAnomalies(ANOMALIES, ctx, this.elapsed, this.lastFired, this.fired, this.seenArchive, visibleFor).filter(def=>!nearby||nearby(def));
    const def = pickAnomaly(candidates, this.draw, this.recent);
    if (!def) return undefined;
    this.active = def;
    this.lastFired.set(def.id, this.elapsed);
    this.fired.add(def.id);
    this.counts[def.id] = (this.counts[def.id] ?? 0) + 1;
    this.recent.unshift(def.id);
    if (this.recent.length > 3) this.recent.pop();
    this.globalCooldownUntil = this.elapsed + 70;
    return def;
  }

  /** Mark the current encounter finished (caller has restored the scene). */
  finish(): void { this.active = undefined; }

  /** Abort the current encounter without recording a completion. */
  abort(): void { this.active = undefined; }

  snapshot(): AnomalySnapshot {
    return {
      v: 1, elapsed: this.elapsed,
      lastFired: [...this.lastFired.entries()],
      fired: [...this.fired], counts: { ...this.counts }, cd: this.globalCooldownUntil, recent: [...this.recent],
      rng: typeof (this.draw as unknown as { state?: () => number }).state === 'function'
        ? (this.draw as unknown as { state: () => number }).state() : 0,
    };
  }

  restore(data: unknown): boolean {
    if (!data || typeof data !== 'object') return false;
    const s = data as Partial<AnomalySnapshot>;
    if (s.v !== 1 || typeof s.elapsed !== 'number' || !Array.isArray(s.lastFired) ||
        !Array.isArray(s.fired) || typeof s.rng !== 'number' || !s.counts) return false;
    this.elapsed = s.elapsed;
    this.globalCooldownUntil = typeof s.cd === 'number' ? s.cd : this.elapsed;
    this.recent = Array.isArray(s.recent) ? s.recent.filter((id): id is string => typeof id === 'string') : [];
    this.lastFired = new Map(s.lastFired.filter((e): e is [string, number] => Array.isArray(e) && typeof e[0] === 'string' && typeof e[1] === 'number'));
    this.fired = new Set(s.fired.filter((id): id is string => typeof id === 'string'));
    this.counts = { ...s.counts };
    const restore = (this.draw as unknown as { restore?: (v: number) => void }).restore;
    if (typeof restore === 'function') restore(s.rng);
    this.active = undefined;
    return true;
  }
}

// --- Discovery Archive -----------------------------------------------------
// Persistent, versioned, safe-default discovery records. Stored separately
// from checkpoints so discoveries survive death and mode switches.

export interface ArchiveEntry {
  id: string;
  location: AnomalyLocation;
  exposure: number;
  date: number;
  observation: string;
  evidence: string;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const ARCHIVE_KEY = 'dead-sector.anomalies.v1';

function defaultStore(): KeyValueStore | undefined {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch { /* storage unavailable */ }
  return undefined;
}

function isEntry(value: unknown): value is ArchiveEntry {
  if (!value || typeof value !== 'object') return false;
  const e = value as Record<string, unknown>;
  return typeof e.id === 'string' && typeof e.location === 'string' &&
    typeof e.exposure === 'number' && typeof e.date === 'number' &&
    typeof e.observation === 'string' && typeof e.evidence === 'string';
}

export class AnomalyArchive {
  readonly entries: ArchiveEntry[] = [];
  constructor(private store: KeyValueStore | undefined = defaultStore()) {
    try {
      const raw = this.store?.getItem(ARCHIVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) for (const item of parsed) if (isEntry(item)) this.entries.push(item);
      }
    } catch { /* corrupt archive: start clean rather than crash */ }
  }

  has(id: string): boolean { return this.entries.some(e => e.id === id); }
  get count(): number { return this.entries.length; }
  get discoveredIds(): Set<string> { return new Set(this.entries.map(e => e.id)); }

  /** Record a discovery. First sighting wins; duplicates are ignored. */
  record(def: AnomalyDef, exposure: number, date = Date.now()): boolean {
    if (this.has(def.id)) return false;
    this.entries.push({
      id: def.id, location: def.location, exposure, date,
      observation: def.observation, evidence: def.evidence,
    });
    this.save();
    return true;
  }

  private save(): void {
    try { this.store?.setItem(ARCHIVE_KEY, JSON.stringify(this.entries)); } catch { /* memory only */ }
  }
}

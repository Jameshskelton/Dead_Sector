// Cached acoustic propagation paths between two points.
//
// The same path model drives what the player hears and what infected hear
// (see ai/Perception.heard), so a shotgun in a closed office really does
// reach fewer distant ears than the same shot in the courtyard.
//
// Paths are computed with a handful of collision segment probes — never a
// full-scene raycast — and cached per quantized cell pair plus door
// signature. Entries go stale on a timer or when door state changes, and
// recomputation is budgeted per update tick so a busy frame cannot stall.

export type ClearSegment = (x: number, y: number, z: number, dx: number, dy: number, dz: number) => boolean;

export interface AcousticDoor {
  x: number; y: number; z: number;
  /** Open (unlocked) doors pass sound; closed doors block and muffle. */
  open: boolean;
  /** Blast/bulkhead/shutter doors transmit far less. */
  reinforced: boolean;
  /** Broken glass raises transmission sharply (no muffle). */
  glassBroken?: boolean;
}

export type PathKind = 'clear' | 'door' | 'corner' | 'wall' | 'floor';

export interface AcousticPath {
  kind: PathKind;
  /** Multiplier applied to a sound's hearing radius / player volume. */
  attenuation: number;
  /** Low-pass cutoff in Hz for the player, or null when unmuffled. */
  muffle: number | null;
}

export interface AcousticPoint { x: number; y: number; z: number }

export const CLEAR_PATH: AcousticPath = { kind: 'clear', attenuation: 1, muffle: null };
const WALL_PATH: AcousticPath = { kind: 'wall', attenuation: 0.34, muffle: 1150 };
const FLOOR_PATH: AcousticPath = { kind: 'floor', attenuation: 0.28, muffle: 720 };
const DOOR_PATH: AcousticPath = { kind: 'door', attenuation: 0.58, muffle: 2600 };
const REINFORCED_DOOR_PATH: AcousticPath = { kind: 'door', attenuation: 0.32, muffle: 950 };
const BROKEN_GLASS_PATH: AcousticPath = { kind: 'door', attenuation: 0.82, muffle: null };

/** Machinery/ventilation masking: how much of a radius survives the listener's zone noise floor. */
export function maskingFactor(noiseFloor: number): number {
  return 1 / (1 + Math.max(0, Math.min(1, noiseFloor)) * 3);
}

export function effectiveRadius(base: number, noiseFloor: number, path: AcousticPath): number {
  return base * path.attenuation * maskingFactor(noiseFloor);
}

interface Entry { path: AcousticPath; age: number }

export class AcousticSystem {
  private cache = new Map<string, Entry>();
  private budget: number;
  private lastSignature: string | null = null;

  private refresh: number;
  private maxCache: number;
  private maxRecomputes: number;

  constructor(
    private clear: ClearSegment,
    private doors: () => AcousticDoor[],
    opts: { refresh?: number; maxCache?: number; maxRecomputesPerTick?: number } = {},
  ) {
    this.refresh = opts.refresh ?? 0.5;
    this.maxCache = opts.maxCache ?? 512;
    this.maxRecomputes = opts.maxRecomputesPerTick ?? 8;
    this.budget = this.maxRecomputes;
  }

  /** Call once per frame; resets the recompute budget and prunes stale entries. */
  update(dt: number): void {
    this.budget = this.maxRecomputes;
    if (this.cache.size > this.maxCache) {
      const excess = this.cache.size - this.maxCache;
      let i = 0;
      for (const key of this.cache.keys()) { this.cache.delete(key); if (++i >= excess) break; }
    }
    const signature = this.signature();
    if (this.lastSignature !== null && signature !== this.lastSignature) this.cache.clear();
    this.lastSignature = signature;
    void dt;
  }

  invalidate(): void { this.cache.clear(); }

  private signature(): string {
    const list = this.doors();
    let s = '';
    for (const d of list) if (d.open) s += Math.round(d.x) + ',' + Math.round(d.z) + ';';
    return s;
  }

  private key(a: AcousticPoint, b: AcousticPoint): string {
    const q = (v: number) => Math.round(v / 1.5);
    return q(a.x) + ',' + q(a.y) + ',' + q(a.z) + '>' + q(b.x) + ',' + q(b.y) + ',' + q(b.z);
  }

  private seg(a: AcousticPoint, b: AcousticPoint): boolean {
    return this.clear(a.x, a.y, a.z, b.x - a.x, b.y - a.y, b.z - a.z);
  }

  path(from: AcousticPoint, to: AcousticPoint): AcousticPath {
    const signature = this.signature();
    if (this.lastSignature !== null && signature !== this.lastSignature) this.cache.clear();
    this.lastSignature = signature;
    const key = this.key(from, to);
    const hit = this.cache.get(key);
    if (hit && hit.age < this.refresh) return hit.path;
    if (this.budget <= 0) return hit?.path ?? WALL_PATH; // budget exhausted: reuse or muffle
    this.budget--;
    const computed = this.compute(from, to);
    if (this.cache.size >= this.maxCache) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(key, { path: computed, age: 0 });
    return computed;
  }

  private compute(from: AcousticPoint, to: AcousticPoint): AcousticPath {
    if (this.seg(from, to)) return CLEAR_PATH;
    // Different floors: structure-borne thump, heavily muffled.
    if (Math.abs(to.y - from.y) > 2.2) return FLOOR_PATH;
    // Portal probe: sound travels around the corner through the nearest
    // open door. Two segment probes per candidate door, at most three.
    const mx = (from.x + to.x) / 2, mz = (from.z + to.z) / 2;
    const open = this.doors().filter(d => d.open)
      .sort((a, b) => (a.x - mx) ** 2 + (a.z - mz) ** 2 - ((b.x - mx) ** 2 + (b.z - mz) ** 2))
      .slice(0, 3);
    for (const d of open) {
      const via: AcousticPoint = { x: d.x, y: d.y ?? 1.2, z: d.z };
      if (this.seg(from, via) && this.seg(via, to)) {
        if (d.glassBroken) return BROKEN_GLASS_PATH;
        if (d.reinforced) return REINFORCED_DOOR_PATH;
        return DOOR_PATH;
      }
    }
    return WALL_PATH;
  }

  /** Attenuation factor for infected hearing (radius multiplier). */
  hearingFactor(from: AcousticPoint, to: AcousticPoint): number {
    return this.path(from, to).attenuation;
  }
}

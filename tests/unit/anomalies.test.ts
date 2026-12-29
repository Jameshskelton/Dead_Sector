import { describe, expect, it } from 'vitest';
import { ANOMALIES, AnomalyArchive, AnomalyDirector, isEligible, pickAnomaly, tierGate, type AnomalyContext } from '../../src/systems/Anomalies';
import { AnomalyEffects, type AnomalyHost } from '../../src/systems/AnomalyEffects';
import { randomStream } from '../../src/core/SeededRandom';

const baseCtx: AnomalyContext = {
  location: 'outpost', chapter: 4, wave: 12, exposure: 50, stress: 0.2, health: 80,
  waveActive: false, power: true, dark: false, safeRoom: false, recentCombat: 30,
  deaths: 1, elapsed: 600, daily: false, campaign: true, inView: true,
  reducedMotion: false, reducedFlashes: false,
};

const byId = (id: string) => ANOMALIES.find(a => a.id === id)!;
const empty = new Map<string, number>(), none = new Set<string>();

describe('catalogue', () => {
  it('has 24 handcrafted encounters, eight per map, across all four tiers', () => {
    expect(ANOMALIES).toHaveLength(24);
    for (const loc of ['outpost', 'hospital', 'office'] as const)
      expect(ANOMALIES.filter(a => a.location === loc)).toHaveLength(8);
    for (const tier of ['uncommon', 'rare', 'extremely-rare', 'unique'] as const)
      expect(ANOMALIES.filter(a => a.tier === tier).length).toBeGreaterThan(0);
    expect(new Set(ANOMALIES.map(a => a.id)).size).toBe(24);
    for (const def of ANOMALIES) {
      expect(def.cooldown).toBeGreaterThan(def.duration);
      expect(def.weight).toBeGreaterThan(0);
      expect(def.observation.length).toBeGreaterThan(10);
      expect(def.evidence.length).toBeGreaterThan(3);
    }
  });

  it('gates tiers by Signal Exposure', () => {
    expect(tierGate('uncommon')).toBe(0);
    expect(tierGate('rare')).toBe(10);
    expect(tierGate('extremely-rare')).toBe(25);
    expect(tierGate('unique')).toBe(40);
    expect(isEligible(byId('wrong-time'), { ...baseCtx, exposure: 39 }, 0, empty, none, none)).toBe(false);
    expect(isEligible(byId('wrong-time'), { ...baseCtx, exposure: 40 }, 0, empty, none, none)).toBe(true);
  });
});

describe('eligibility', () => {
  it('blocks chapters, safe rooms, low health, fresh combat and high stress waves', () => {
    expect(isEligible(byId('helicopter'), { ...baseCtx, chapter: 1 }, 0, empty, none, none)).toBe(true);
    expect(isEligible(byId('helicopter'), { ...baseCtx, chapter: 0 }, 0, empty, none, none)).toBe(false);
    expect(isEligible(byId('audience'), { ...baseCtx, chapter: 1 }, 0, empty, none, none)).toBe(false);
    expect(isEligible(byId('helicopter'), { ...baseCtx, safeRoom: true }, 0, empty, none, none)).toBe(false);
    expect(isEligible(byId('helicopter'), { ...baseCtx, health: 29 }, 0, empty, none, none)).toBe(false);
    expect(isEligible(byId('helicopter'), { ...baseCtx, recentCombat: 7 }, 0, empty, none, none)).toBe(false);
    expect(isEligible(byId('helicopter'), { ...baseCtx, waveActive: true, stress: 0.35 }, 0, empty, none, none)).toBe(false);
    expect(isEligible(byId('helicopter'), { ...baseCtx, waveActive: true, stress: 0.3 }, 0, empty, none, none)).toBe(true);
  });

  it('respects power and darkness requirements', () => {
    expect(isEligible(byId('heart-monitor'), { ...baseCtx, location: 'hospital', power: false }, 0, empty, none, none)).toBe(false);
    expect(isEligible(byId('formation'), { ...baseCtx, dark: false }, 0, empty, none, none)).toBe(false);
    expect(isEligible(byId('formation'), { ...baseCtx, dark: true }, 0, empty, none, none)).toBe(true);
  });

  it('respects visibility: needsVisible and needsHidden', () => {
    const audience = byId('audience');
    expect(isEligible(audience, { ...baseCtx, inView: false }, 0, empty, none, none)).toBe(false);
    expect(isEligible(audience, { ...baseCtx, inView: true }, 0, empty, none, none)).toBe(true);
    const bed = byId('occupied-bed');
    expect(isEligible(bed, { ...baseCtx, location: 'hospital', inView: true }, 0, empty, none, none)).toBe(false);
    expect(isEligible(bed, { ...baseCtx, location: 'hospital', inView: false }, 0, empty, none, none)).toBe(true);
  });

  it('keeps unique encounters persistent: once per run, once per archive', () => {
    const wrong = byId('wrong-time');
    expect(isEligible(wrong, baseCtx, 0, empty, new Set(['wrong-time']), none)).toBe(false);
    expect(isEligible(wrong, baseCtx, 0, empty, none, new Set(['wrong-time']))).toBe(false);
    expect(isEligible(wrong, baseCtx, 0, empty, none, none)).toBe(true);
  });

  it('keeps Daily Challenges deterministic: uncommon/rare only, rare after wave 6', () => {
    expect(isEligible(byId('wrong-time'), { ...baseCtx, daily: true }, 0, empty, none, none)).toBe(false);
    expect(isEligible(byId('missing-body'), { ...baseCtx, daily: true }, 0, empty, none, none)).toBe(false);
    expect(isEligible(byId('audience'), { ...baseCtx, daily: true, wave: 5 }, 0, empty, none, none)).toBe(false);
    expect(isEligible(byId('audience'), { ...baseCtx, daily: true, wave: 6 }, 0, empty, none, none)).toBe(true);
  });

  it('keeps Orbit Systems atmospheric only', () => {
    const office = { ...baseCtx, location: 'office' as const };
    for (const def of ANOMALIES.filter(a => a.location === 'office'))
      expect(isEligible(def, office, 0, empty, none, none)).toBe(true);
    expect(isEligible(byId('helicopter'), office, 0, empty, none, none)).toBe(false);
  });

  it('enforces per-id cooldowns', () => {
    const last = new Map<string, number>([['helicopter', 100]]);
    expect(isEligible(byId('helicopter'), baseCtx, 100 + 240 - 1, last, none, none)).toBe(false);
    expect(isEligible(byId('helicopter'), baseCtx, 100 + 240, last, none, none)).toBe(true);
  });
});

describe('selection', () => {
  it('is deterministic for a seeded stream', () => {
    const run = () => {
      const dir = new AnomalyDirector();
      dir.begin(randomStream(4242), { runLimit: 8 });
      const picks: string[] = [];
      for (let t = 0; t < 2000; t += 80) {
        dir.tick(80);
        const def = dir.tryTrigger({ ...baseCtx, elapsed: t });
        if (def) { picks.push(def.id); dir.finish(); }
      }
      return picks;
    };
    expect(run()).toEqual(run());
    expect(run().length).toBeGreaterThan(0);
  });

  it('enforces the global cooldown, the per-run cap and single active encounter', () => {
    const dir = new AnomalyDirector();
    dir.begin(randomStream(7), { runLimit: 2 });
    expect(dir.tryTrigger(baseCtx)).toBeDefined();
    expect(dir.tryTrigger(baseCtx)).toBeUndefined(); // still active
    dir.finish();
    expect(dir.tryTrigger(baseCtx)).toBeUndefined(); // global cooldown
    for (let i = 0; i < 4; i++) dir.tick(20);
    const second = dir.tryTrigger(baseCtx);
    expect(second).toBeDefined();
    dir.finish();
    for (let i = 0; i < 4; i++) dir.tick(20);
    expect(dir.tryTrigger(baseCtx)).toBeUndefined(); // cap reached
    expect(dir.firedCount).toBe(2);
  });

  it('deprioritises recently seen encounters', () => {
    const a = byId('helicopter'), b = byId('knock');
    expect(pickAnomaly([a, b], () => 0.99, ['helicopter'])).toBe(b);
    expect(pickAnomaly([a, b], () => 0.01, [])).toBe(a);
    expect(pickAnomaly([], () => 0.5, [])).toBeUndefined();
  });

  it('restores checkpoint state including RNG position', () => {
    const dir = new AnomalyDirector();
    dir.begin(randomStream(99), { runLimit: 8 });
    for (let i = 0; i < 5; i++) { dir.tick(80); if (dir.tryTrigger(baseCtx)) dir.finish(); }
    const snap = dir.snapshot();
    const first = dir.tryTrigger(baseCtx);
    const again = new AnomalyDirector();
    again.begin(randomStream(99), { runLimit: 8 });
    expect(again.restore(snap)).toBe(true);
    expect(again.snapshot()).toEqual(snap);
    expect(again.tryTrigger(baseCtx)?.id).toBe(first?.id);
    expect(again.restore({ v: 2 })).toBe(false);
    expect(again.restore(null)).toBe(false);
  });
});

describe('archive', () => {
  const store = () => {
    const mem = new Map<string, string>();
    return { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); }, mem };
  };

  it('records first sightings with exposure and date, deduplicates', () => {
    const s = store();
    const archive = new AnomalyArchive(s);
    expect(archive.record(byId('knock'), 12, 1700000000000)).toBe(true);
    expect(archive.record(byId('knock'), 40, 1700000001000)).toBe(false);
    expect(archive.entries).toHaveLength(1);
    expect(archive.entries[0]).toMatchObject({ id: 'knock', location: 'outpost', exposure: 12, date: 1700000000000 });
    expect(new AnomalyArchive(s).entries).toHaveLength(1); // persisted
  });

  it('survives corrupt storage with safe defaults', () => {
    const s = store();
    s.setItem('dead-sector.anomalies.v1', '{not json');
    expect(new AnomalyArchive(s).entries).toHaveLength(0);
    s.setItem('dead-sector.anomalies.v1', JSON.stringify([{ id: 42 }, 'junk']));
    expect(new AnomalyArchive(s).entries).toHaveLength(0);
  });
});

function mockHost(overrides: Partial<AnomalyHost> = {}): AnomalyHost {
  const player = { x: 0, z: 0, health: 80, yaw: 0 };
  return {
    play: () => {},
    caption: () => {},
    clearSegment: () => true,
    camera: () => ({ x: player.x, y: 1.6, z: player.z, yaw: player.yaw }),
    player: () => ({ ...player }),
    stats: () => ({ kills: 3, wave: 5, weapon: 'M9', deaths: 1, lastDeathAt: 3700 }),
    lockedDoor: () => ({ x: 10, z: 0, y: 1.3 }),
    reducedMotion: () => false,
    reducedFlashes: () => false,
    ...overrides,
  };
}

describe('effects', () => {
  it('runs an encounter to completion and restores the scene', () => {
    const fx = new AnomalyEffects();
    const host = mockHost();
    fx.start(byId('knock'), host);
    expect(fx.active?.id).toBe('knock');
    let phase = 'active';
    for (let i = 0; i < 200 && phase === 'active'; i++) phase = fx.update(0.1, host);
    expect(phase).toBe('done');
    expect(fx.children.every(c => !c.visible)).toBe(true);
  });

  it('offers the telephone interaction and ends early once answered', () => {
    const fx = new AnomalyEffects();
    const host = mockHost();
    fx.start(byId('telephone'), host);
    const offer = fx.interaction();
    expect(offer?.prompt).toContain('TELEPHONE');
    offer?.action();
    expect(fx.answeredTelephone).toBe(true);
    let phase = 'active';
    for (let i = 0; i < 120 && phase === 'active'; i++) phase = fx.update(0.1, host);
    expect(phase).toBe('done');
  });

  it('keeps the occupied bed hidden while observed and reveals it when unobserved', () => {
    const fx = new AnomalyEffects();
    // Bed at z=8, player at z=12 facing +z (yaw PI) → unobserved.
    const host = mockHost({ player: () => ({ x: 144, z: 12, health: 80, yaw: Math.PI }) });
    fx.start(byId('occupied-bed'), host);
    for (let i = 0; i < 30; i++) fx.update(0.1, host);
    const figures = fx.children.filter(c => c.visible && c.type === 'Group');
    expect(figures.length).toBeGreaterThan(0);
  });

  it('respects reduced motion for the wheelchair (no roll)', () => {
    const fx = new AnomalyEffects();
    const host = mockHost({ reducedMotion: () => true });
    fx.start(byId('empty-wheelchair'), host);
    const chair = fx.children.find(c => c.visible && c.type === 'Group')!;
    const startX = chair.position.x;
    for (let i = 0; i < 30; i++) fx.update(0.1, host);
    expect(chair.visible).toBe(true);
    expect(chair.position.x).toBe(startX); // no rolling under reduced motion
  });

  it('stops cleanly when aborted mid-encounter', () => {
    const fx = new AnomalyEffects();
    fx.start(byId('formation'), mockHost());
    fx.update(1, mockHost());
    fx.stop();
    expect(fx.active).toBeUndefined();
    expect(fx.children.every(c => !c.visible)).toBe(true);
  });
});

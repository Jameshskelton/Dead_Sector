import { describe, it, expect } from 'vitest';
import { WEAPONS, STARTING_WEAPONS, REFORGE_TIERS, reforgeStats } from '../../src/entities/weapons';

describe('weapons definitions', () => {
  it('has exactly 11 weapons', () => {
    expect(Object.keys(WEAPONS)).toHaveLength(11);
  });

  it('every weapon has required fields', () => {
    for (const w of Object.values(WEAPONS)) {
      expect(w.id).toBeTruthy();
      expect(w.name).toBeTruthy();
      expect(w.damage).toBeGreaterThan(0);
      if (w.fireMode !== 'melee') {
        expect(w.magSize).toBeGreaterThan(0);
        expect(w.rpm).toBeGreaterThan(0);
      }
      expect(['hitscan', 'projectile', 'melee']).toContain(w.fireMode);
    }
  });

  it('starting weapons exist in WEAPONS', () => {
    for (const id of STARTING_WEAPONS) {
      expect(WEAPONS[id]).toBeDefined();
    }
  });
});

describe('reforgeStats', () => {
  it('returns null for tier 0', () => {
    expect(reforgeStats(0)).toBeNull();
  });

  it('returns increasing damage multipliers per tier', () => {
    const t1 = reforgeStats(1)!;
    const t2 = reforgeStats(2)!;
    const t3 = reforgeStats(3)!;
    expect(t1.damageMult).toBeLessThan(t2.damageMult);
    expect(t2.damageMult).toBeLessThan(t3.damageMult);
    expect(t1.magMult).toBeLessThan(t2.magMult);
  });

  it('caps at the last tier for out-of-range tiers', () => {
    const last = reforgeStats(REFORGE_TIERS.length)!;
    const over = reforgeStats(REFORGE_TIERS.length + 5)!;
    expect(over.damageMult).toBe(last.damageMult);
    expect(over.name).toMatch(/Reforge \d+/);
  });
});
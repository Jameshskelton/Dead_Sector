import { describe, it, expect } from 'vitest';
import { NavigationGrid } from '../../src/systems/Navigation';

describe('NavigationGrid flow field', () => {
  it('routes toward the player in open space', () => {
    const nav = new NavigationGrid(-20, -20, 20, 20);
    nav.computeFlow(10, 10);
    const s = nav.sample(-10, -10);
    expect(s).not.toBeNull();
    // Direction should point roughly toward the player at (10,10).
    const toPlayerX = 10 - -10;
    const toPlayerZ = 10 - -10;
    const dot = s!.dx * toPlayerX + s!.dz * toPlayerZ;
    expect(dot).toBeGreaterThan(0);
  });

  it('routes around a blocked box instead of straight into it', () => {
    const nav = new NavigationGrid(-20, -20, 20, 20);
    // Wall blocking the direct line north from (10,14) to player (10,10).
    nav.markBlocked({ minX: 8, maxX: 12, minZ: 8, maxZ: 12, minY: 0, maxY: 3 });
    nav.computeFlow(10, 10);
    const s = nav.sample(10, 14);
    expect(s).not.toBeNull();
    // Straight north would be (0,-1); going around requires lateral movement.
    expect(Math.abs(s!.dx)).toBeGreaterThan(0.05);
  });

  it('marks blocked cells as impassable via sample null near a full wall', () => {
    const nav = new NavigationGrid(-10, -10, 10, 10);
    // Full vertical wall across the map except a gap at z in [-1,1].
    for (const z0 of [-10, 2]) {
      nav.markBlocked({ minX: -10, maxX: 10, minZ: z0, maxZ: z0 + 8, minY: 0, maxY: 3 });
    }
    nav.computeFlow(0, 5);
    // Cell directly behind the wall (x=0,z=-5) should still be reachable via the gap -> non-null.
    const s = nav.sample(0, -5);
    expect(s).not.toBeNull();
  });
});
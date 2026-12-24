import { describe, it, expect } from 'vitest';
import { CollisionWorld, aabbFromWall } from '../../src/world/Collision';

const R = 0.35;
const H = 1.8;
const Y = 0;

function wall(minX: number, maxX: number, minZ: number, maxZ: number) {
  return { minX, maxX, minZ, maxZ, minY: 0, maxY: 3 };
}

describe('CollisionWorld.resolve', () => {
  it('blocks a moving point from passing through a static wall', () => {
    const cw = new CollisionWorld();
    cw.addStatic(wall(0, 1, -10, 10));
    // Small step from the left into the wall slab: pushed back to the left face.
    const out = cw.resolve(-0.1, Y, 0, R, H, -0.2, 0);
    expect(out.x).toBeLessThanOrEqual(-R + 1e-6); // pushed to left face
  });

  it('pushes a deeply embedded point out through the nearest face', () => {
    const cw = new CollisionWorld();
    cw.addStatic(wall(0, 1, -10, 10));
    // Centered in the slab: either face is a valid least-penetration exit.
    const out = cw.resolve(0.5, Y, 0, R, H, -1, 0);
    const left = out.x <= -R + 1e-6;
    const right = out.x >= 1 + R - 1e-6;
    expect(left || right).toBe(true);
  });

  it('does not alter a point that is not overlapping anything', () => {
    const cw = new CollisionWorld();
    cw.addStatic(wall(0, 1, -10, 10));
    const out = cw.resolve(-5, Y, 0, R, H, -5, 0);
    expect(out.x).toBeCloseTo(-5, 6);
    expect(out.z).toBeCloseTo(0, 6);
  });

  it('stops on an active dynamic box (closed door)', () => {
    const cw = new CollisionWorld();
    cw.addDynamic({ ...wall(0, 1, -10, 10), id: 'door1', active: true });
    const out = cw.resolve(0.5, Y, 0, R, H, -1, 0);
    // Must be pushed out of the door, not inside it.
    expect(out.x).not.toBeCloseTo(0.5, 3);
  });

  it('lets a point pass through an inactive dynamic box (open door)', () => {
    const cw = new CollisionWorld();
    cw.addDynamic({ ...wall(0, 1, -10, 10), id: 'door1', active: false });
    const out = cw.resolve(0.5, Y, 0, R, H, -1, 0);
    expect(out.x).toBeCloseTo(0.5, 6);
  });

  it('aabbFromWall produces a sane box', () => {
    const box = aabbFromWall({ x: 5, z: 0, w: 2, d: 4, h: 3 });
    expect(box.minX).toBeLessThan(box.maxX);
    expect(box.minZ).toBeLessThan(box.maxZ);
    expect(box.maxY).toBeGreaterThanOrEqual(box.minY);
  });
});
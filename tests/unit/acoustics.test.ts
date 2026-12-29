import { describe, it, expect } from 'vitest';
import { AcousticSystem, maskingFactor, effectiveRadius, type AcousticDoor } from '../../src/systems/AcousticPaths';
import { acoustics, zoneNoiseFloor } from '../../src/systems/Acoustics';
import { heard, sounds } from '../../src/ai/Perception';

const P = (x: number, y: number, z: number) => ({ x, y, z });

/** A wall at x=0 between two rooms, with a door at z=0. */
function build(doors: AcousticDoor[], clearOverride?: (a: any, b: any) => boolean) {
  const gapZ = doors[0]?.z ?? 0;
  const clear = (x: number, y: number, z: number, dx: number, dy: number, dz: number) => {
    if (clearOverride) return clearOverride({ x, y, z }, { x: x + dx, y: y + dy, z: z + dz });
    // Wall at x=0 with a door opening at gapZ. Only interior crossings block;
    // segments ending exactly on the wall (door probe) pass.
    if (dx === 0 || (x < 0) === (x + dx < 0)) return true;
    const t = -x / dx;
    if (t <= 0 || t >= 1) return true;
    return Math.abs(z + t * dz - gapZ) < 0.6;
  };
  return new AcousticSystem(clear, () => doors);
}
const DOOR: AcousticDoor = { x: 0, y: 1.2, z: 2, open: true, reinforced: false };

describe('AcousticSystem', () => {
  it('clear paths pass unmuffled', () => {
    const sys = build([]);
    const p = sys.path(P(-3, 1.2, 5), P(-1, 1.2, 5));
    expect(p.kind).toBe('clear');
    expect(p.attenuation).toBe(1);
    expect(p.muffle).toBeNull();
  });

  it('open door carries sound better than a closed wall', () => {
    const open = build([DOOR]);
    const closed = build([{ ...DOOR, open: false }]);
    const a = open.path(P(-3, 1.2, 0), P(3, 1.2, 0));
    const b = closed.path(P(-3, 1.2, 0), P(3, 1.2, 0));
    expect(a.kind).toBe('door');
    expect(a.attenuation).toBeGreaterThan(b.attenuation);
    expect(a.muffle).toBeGreaterThan(b.muffle ?? 0);
  });

  it('reinforced doors transmit far less than standard doors', () => {
    const std = build([DOOR]);
    const blast = build([{ ...DOOR, reinforced: true }]);
    expect(blast.path(P(-3, 1.2, 0), P(3, 1.2, 0)).attenuation)
      .toBeLessThan(std.path(P(-3, 1.2, 0), P(3, 1.2, 0)).attenuation);
  });

  it('broken glass restores transmission through a door', () => {
    const broken = build([{ ...DOOR, glassBroken: true }]);
    const p = broken.path(P(-3, 1.2, 0), P(3, 1.2, 0));
    expect(p.attenuation).toBeGreaterThan(0.7);
    expect(p.muffle).toBeNull();
  });

  it('different floors are structure-borne and heavily muffled', () => {
    const sys = build([], () => false);
    const p = sys.path(P(-3, 0.8, 0), P(3, 3.5, 0));
    expect(p.kind).toBe('floor');
    expect(p.attenuation).toBeLessThan(0.35);
  });

  it('door state changes invalidate the cache', () => {
    const doors: AcousticDoor[] = [{ ...DOOR }];
    const sys = build(doors);
    expect(sys.path(P(-3, 1.2, 0), P(3, 1.2, 0)).kind).toBe('door');
    doors[0].open = false;
    sys.update(0.016);
    expect(sys.path(P(-3, 1.2, 0), P(3, 1.2, 0)).kind).toBe('wall');
  });

  it('shotgun in a courtyard reaches farther than in a closed office', () => {
    const office = build([{ ...DOOR, open: false }]);
    const courtyard = build([], () => true);
    const officePath = office.path(P(-4, 1.2, 0), P(4, 1.2, 0));
    const yardPath = courtyard.path(P(-4, 1.2, 0), P(4, 1.2, 0));
    const officeReach = effectiveRadius(sounds.heavy, zoneNoiseFloor(0, 0, true), officePath);
    const yardReach = effectiveRadius(sounds.heavy, zoneNoiseFloor(0, 40, false), yardPath);
    expect(yardReach).toBeGreaterThan(officeReach * 2);
  });
});

describe('shared hearing', () => {
  const world = { clearSegment: (_x: number, _y: number, _z: number, dx: number, _dy: number, dz: number) => dx * dx + dz * dz > 0 ? false : true } as any;
  it('heard() uses the acoustic factor instead of the flat blocked penalty', () => {
    const listener = { x: 0, y: 0, z: 0 };
    const source = { x: 10, y: 0, z: 0 };
    const flat = heard(listener, source, 'gun', world);
    const throughDoor = heard(listener, source, 'gun', world, 1, 0.58);
    const throughBlast = heard(listener, source, 'gun', world, 1, 0.32);
    expect(throughDoor).toBeGreaterThan(flat);
    expect(throughBlast).toBeLessThan(throughDoor);
  });
  it('maskingFactor reduces quiet radii in machinery zones', () => {
    expect(maskingFactor(0.9)).toBeLessThan(0.3);
    expect(maskingFactor(0)).toBe(1);
  });
  it('zones expose indoor/outdoor and noise floor', () => {
    expect(acoustics(0, 0, true).indoor).toBe(true);
    expect(acoustics(0, 40, false).indoor).toBe(false);
    expect(zoneNoiseFloor(0, 0, true)).toBeGreaterThan(0.3);
  });
});

it('expires cached paths on simulation time and samples portals once per tick',()=>{
  let open=true, polls=0;
  const sound=new AcousticSystem(()=>open,()=>{polls++;return [];});
  const route=()=>sound.path(P(0,1,0),P(5,1,0)).kind;
  sound.update(.01);
  expect(route()).toBe('clear');
  open=false;
  for(let i=0;i<50;i++)expect(route()).toBe('clear');
  expect(polls).toBe(1);
  sound.update(.51);
  expect(route()).toBe('wall');
  open=true;
  sound.invalidate();
  expect(route()).toBe('clear');
});

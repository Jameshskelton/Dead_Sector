import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CollisionWorld } from '../../src/world/Collision';
import { NavigationGrid, BARRICADE_COST } from '../../src/systems/Navigation';
import { PhysicalProps, PROP_KINDS, MAX_PROPS, type PropHost } from '../../src/systems/PhysicalProps';
import { Terminals, TERMINAL_PLANS } from '../../src/systems/Terminals';

function harness() {
  const scene = new THREE.Scene();
  const world = new CollisionWorld();
  // A wall along x = 2 so pushed props have something to collide with.
  world.addStatic({ minX: 2, maxX: 2.6, minZ: -10, maxZ: 10, minY: 0, maxY: 3 });
  const nav = new NavigationGrid(-10, -10, 10, 10);
  const calls: Array<[string, unknown]> = [];
  const host: PropHost = {
    onImpact: (pos, material, speed) => calls.push(['impact', { pos: pos.clone(), material, speed }]),
    onBreak: (id, kind) => calls.push(['break', { id, kind }]),
    onNavDirty: () => calls.push(['nav', null]),
  };
  const props = new PhysicalProps(scene, world, host);
  const idle = (over: Partial<Parameters<PhysicalProps['update']>[1]> = {}) => ({
    px: -5, pz: 0, py: 0, pyaw: 0, pvx: 0, pvz: 0,
    actors: [], camera: null, pulling: false, reducedMotion: false, ...over,
  });
  return { scene, world, nav, calls, props, idle };
}

describe('PhysicalProps', () => {
  it('spawns a dynamic box and marks heavy props solid / light props costly in navigation', () => {
    const { world, nav, props } = harness();
    const bed = props.spawn('hospital_bed', 0, 0)!;
    const chair = props.spawn('chair', -4, 4)!;
    expect(bed.box.active).toBe(true);
    expect(world.dynamicBox(bed.id)?.active).toBe(true);
    props.markNav(nav);
    const bedCell = nav.cellIndex(bed.x, bed.z);
    const chairCell = nav.cellIndex(chair.x, chair.z);
    expect(nav.blocked[bedCell]).toBe(1);
    expect(nav.cost[chairCell]).toBe(BARRICADE_COST);
    expect(nav.blocked[chairCell]).toBe(0);
  });

  it('pushes a light prop when the player walks into it, but a heavy cabinet barely moves', () => {
    const { props, idle } = harness();
    const gear = props.spawn('equipment', -3, 0)!;
    const cabinet = props.spawn('metal_cabinet', -3, 4)!;
    const startGear = gear.x, startCabinet = cabinet.x;
    // Push uses velocity direction, so walk east with velocity (+3, 0).
    for (let i = 0; i < 30; i++) {
      props.update(1 / 60, idle({ px: -3.45, pz: 0, pvx: 3, pvz: 0 }));
      props.update(1 / 60, idle({ px: -3.45, pz: 4, pvx: 3, pvz: 0 }));
    }
    expect(gear.x).toBeGreaterThan(startGear + 0.1);
    expect(cabinet.x - startCabinet).toBeLessThan(gear.x - startGear);
  });

  it('stops a pushed prop at a wall instead of letting it penetrate', () => {
    const { props, idle } = harness();
    const chair = props.spawn('chair', 1.2, 0)!;
    for (let i = 0; i < 120; i++) props.update(1 / 60, idle({ px: 0.7, pz: 0, pvx: 4, pvz: 0 }));
    expect(chair.x + PROP_KINDS.chair.hx).toBeLessThanOrEqual(2.01);
  });

  it('topples a light prop on a hard shove and flattens its box', () => {
    const { props, idle } = harness();
    const chair = props.spawn('chair', -3, 0)!;
    chair.vx = 2.2;
    for (let i = 0; i < 30; i++) props.update(1 / 60, idle({ px: -4.5, pz: 0 }));
    expect(chair.toppled).toBe(true);
    expect(chair.box.maxY - chair.box.minY).toBeLessThanOrEqual(0.33);
    expect(chair.mesh.rotation.x).toBeGreaterThan(1.4);
  });

  it('zombies push light obstacles that block their advance', () => {
    const { props, idle } = harness();
    const crate = props.spawn('crate', -2, 0)!;
    const start = crate.x;
    // Zombie at (-3, 0) facing east (yaw = PI/2 → forward +x).
    for (let i = 0; i < 90; i++) {
      props.update(1 / 60, idle({ px: -6, pz: -6, actors: [{ x: -2.6, z: 0, yaw: Math.PI / 2 }] }));
    }
    expect(crate.x).toBeGreaterThan(start + 0.1);
  });

  it('carry and throw: a thrown bottle shatters and reports an impact', () => {
    const { scene, props, calls } = harness();
    const camera = new THREE.PerspectiveCamera(80, 1.6, 0.05, 200);
    camera.position.set(0, 1.6, 0);
    scene.add(camera);
    const bottle = props.spawn('bottle', 0.5, 0.3)!;
    expect(props.pickUp(bottle, camera)).toBe(true);
    expect(props.carried).toBe(bottle);
    expect(bottle.state).toBe('carried');
    camera.lookAt(0, 1.2, -10);
    expect(props.throwProp(camera)).toBe(true);
    expect(props.carried).toBeNull();
    for (let i = 0; i < 180; i++) props.update(1 / 60, { px: 0, pz: 0, py: 0, pyaw: 0, pvx: 0, pvz: 0, actors: [], camera, pulling: false, reducedMotion: false });
    expect(bottle.alive).toBe(false);
    expect(calls.some(([k, v]) => k === 'impact' && (v as { material: string }).material === 'glass')).toBe(true);
    expect(calls.some(([k]) => k === 'break')).toBe(true);
  });

  it('plastic equipment bounces instead of shattering at low speed', () => {
    const { scene, props } = harness();
    const camera = new THREE.PerspectiveCamera(80, 1.6, 0.05, 200);
    camera.position.set(0, 1.6, 0);
    scene.add(camera);
    const gear = props.spawn('equipment', 0.5, 0.3)!;
    props.pickUp(gear, camera);
    // Gentle downward throw from low eye height so impact speed stays low.
    camera.position.set(0, 0.8, 0);
    camera.lookAt(0.2, 0.5, -1);
    props.throwProp(camera);
    for (let i = 0; i < 180; i++) props.update(1 / 60, { px: 0, pz: 0, py: 0, pyaw: 0, pvx: 0, pvz: 0, actors: [], camera, pulling: false, reducedMotion: false });
    expect(gear.alive).toBe(true);
    expect(gear.state).not.toBe('thrown');
  });

  it('bullets damage and destroy breakable furniture, unbreakable furniture only scuffs', () => {
    const { props } = harness();
    const crate = props.spawn('crate', 0, 0)!;
    const cabinet = props.spawn('metal_cabinet', 4, 0)!;
    expect(props.damage(crate.id, 10)).toBe(false);
    expect(crate.alive).toBe(true);
    expect(props.damage(crate.id, 50)).toBe(true);
    expect(crate.alive).toBe(false);
    expect(crate.box.active).toBe(false);
    const before = cabinet.hp;
    props.damage(cabinet.id, 30);
    expect(cabinet.alive).toBe(true);
    expect(cabinet.hp).toBeGreaterThan(before - 30); // unbreakable: cosmetic wear only
  });

  it('unbreakable furniture survives a single oversized hit but wears down over repeated attacks', () => {
    const { props } = harness();
    const cabinet = props.spawn('metal_cabinet', 0, 0)!; // 160 hp, unbreakable
    props.damage(cabinet.id, 200); // one huge hit must not destroy it
    expect(cabinet.alive).toBe(true);
    expect(cabinet.hp).toBeGreaterThan(100); // scuff scaling: 200 * .25
    for (let i = 0; i < 30; i++) props.damage(cabinet.id, 30); // repeated hits wear it out
    expect(cabinet.alive).toBe(false);
  });

  it('reset() removes old dynamic boxes instead of leaking them', () => {
    const { world, props } = harness();
    props.spawnPlan([{ kind: 'chair', x: 0, z: 0 }, { kind: 'crate', x: 2, z: 2 }, { kind: 'bottle', x: 4, z: 4 }]);
    expect(world.dynamicCount()).toBe(3);
    props.reset();
    expect(world.dynamicCount()).toBe(3);
    props.reset();
    expect(world.dynamicCount()).toBe(3);
  });

  it('dynamic box activation matches exact ids (shutter boxes use a prefix)', () => {
    const world = new CollisionWorld();
    world.addDynamic({ id: 'shutter:north', active: false, minX: 0, maxX: 1, minZ: 0, maxZ: 1, minY: 0, maxY: 2, material: 'metal' });
    world.setDynamicActive('north', true); // bare id must not match
    expect(world.dynamicBox('shutter:north')?.active).toBe(false);
    world.setDynamicActive('shutter:north', true);
    expect(world.dynamicBox('shutter:north')?.active).toBe(true);
    world.removeDynamic('shutter:north');
    expect(world.dynamicBox('shutter:north')).toBeUndefined();
  });

  it('barricade entries expose live furniture for zombie obstruction handling', () => {
    const { props } = harness();
    props.spawn('chair', 0, 0);
    props.spawn('hospital_bed', 4, 4);
    props.spawn('bottle', 8, 8); // too short to barricade
    const entries = props.barricadeEntries();
    expect(entries).toHaveLength(2);
    expect(entries.every(e => e.alive && e.hp > 0)).toBe(true);
  });

  it('snapshot/restore round-trips positions, damage and destruction', () => {
    const { props } = harness();
    props.spawnPlan([{ kind: 'crate', x: 1, z: 2 }, { kind: 'chair', x: -2, z: -3 }]);
    const crate = props.all[0], chair = props.all[1];
    crate.x = 3.5; crate.hp = 12; crate.toppled = true; crate.syncBox();
    props.damage(chair.id, 100);
    const snap = props.snapshot();
    props.reset(); // respawns from the plan with fresh ids
    props.restore(snap);
    expect(props.all[0]).toMatchObject({ x: 3.5, hp: 12, toppled: true, alive: true });
    expect(props.all[1]).toMatchObject({ alive: false });
  });

  it('evidenceNear returns at most three damaged props near a death', () => {
    const { props } = harness();
    const a = props.spawn('crate', 1, 1)!; props.damage(a.id, 100);
    const b = props.spawn('chair', 2, 0)!; b.hp = 5;
    props.spawn('crate', 30, 30); // far away
    const ev = props.evidenceNear(0, 0);
    expect(ev).toHaveLength(2);
    expect(ev[0]).toEqual({ x: 1, z: 1 });
  });

  it('caps the number of spawned props', () => {
    const { props } = harness();
    let spawned = 0;
    for (let i = 0; i < MAX_PROPS + 5; i++) if (props.spawn('bottle', i % 7, Math.floor(i / 7))) spawned++;
    expect(spawned).toBe(MAX_PROPS);
  });

  it('stationary props sleep and skip simulation far from the player', () => {
    const { props, idle } = harness();
    const chair = props.spawn('chair', 0, 0)!;
    for (let i = 0; i < 120; i++) props.update(1 / 60, idle({ px: 50, pz: 50 }));
    expect(chair.state).toBe('sleeping');
  });
});

describe('Terminals', () => {
  it('breakers toggle, cameras cycle, and cooldowns gate repeated use', () => {
    const t = new Terminals();
    const breaker = TERMINAL_PLANS.outpost.find(d => d.kind === 'breaker')!;
    expect(t.activate(breaker)?.caption).toContain('LIGHTS ON');
    expect(t.activate(breaker)).toBeNull(); // cooldown
    t.update(1.5);
    expect(t.activate(breaker)?.caption).toContain('LIGHTS OFF');
    const cam = TERMINAL_PLANS.outpost.find(d => d.kind === 'camera')!;
    expect(t.activate(cam)?.caption).toContain('CAM 02');
  });

  it('snapshot/restore preserves breaker and camera state', () => {
    const t = new Terminals();
    const breaker = TERMINAL_PLANS.outpost.find(d => d.kind === 'breaker')!;
    t.activate(breaker);
    const snap = t.snapshot();
    const t2 = new Terminals();
    t2.restore(snap);
    expect(t2.state(breaker.id).on).toBe(true);
  });

  it('every location plan has all six terminal kinds', () => {
    for (const key of ['outpost', 'office', 'ward'] as const) {
      const kinds = new Set(TERMINAL_PLANS[key].map(d => d.kind));
      for (const k of ['breaker', 'intercom', 'camera', 'extinguisher', 'shutter', 'machinery'] as const) {
        expect(kinds.has(k)).toBe(true);
      }
    }
  });
});

it('selects the facing prop and rejects pickups through walls',()=>{
  const {props}=harness();
  props.spawn('crate',0,.45);
  const bottle=props.spawn('bottle',0,-1);
  expect(props.nearest(0,0,0)?.prop).toBe(bottle);
  props.spawn('lamp',2.8,0);
  expect(props.nearest(1,0,-Math.PI/2)).toBeNull();
});

it('keeps flying objects out of their own collision and restores pooled furniture',()=>{
  const {props,idle}=harness();
  props.spawnPlan([{kind:'bottle',x:0,z:-1},{kind:'wheelchair',x:-2,z:-1}]);
  const camera=new THREE.PerspectiveCamera();
  camera.position.y=1.6;
  const chair=props.all[1].mesh.children[0] as THREE.Mesh;
  expect(props.all[1].mesh.children).toHaveLength(1);
  const p=props.all[0];
  props.pickUp(p,camera);
  props.throwProp(camera);
  for(let i=0;i<10;i++)props.update(1/60,idle());
  expect(p.box.active).toBe(false);
  expect(p.z).toBeLessThan(-2);
  props.reset();
  expect((props.all[1].mesh.children[0] as THREE.Mesh).geometry).toBe(chair.geometry);
});

it('keeps shutter collisions indexed after filtering furniture on reset',()=>{
  const {props,world}=harness();
  props.spawnPlan([{kind:'chair',x:-8,z:-8}]);
  world.addDynamic({id:'shutter',active:true,minX:-.5,maxX:.5,minZ:-1,maxZ:1,minY:0,maxY:2});
  props.reset(()=>false);
  expect(world.clearSegment(-1,1,0,2,0,0)).toBe(false);
  expect(world.clearSegment(-9,1,-8,2,0,0)).toBe(true);
});

it('retains carried items when there is no space before a wall',()=>{
  const {props,world}=harness();
  const camera=new THREE.PerspectiveCamera();
  camera.position.set(1.85,1.6,0);
  camera.lookAt(3,1.6,0);
  const p=props.spawn('crate',1,0)!;
  props.pickUp(p,camera);
  expect(props.drop(camera,world)).toBe(false);
  expect(props.carried).toBe(p);
});

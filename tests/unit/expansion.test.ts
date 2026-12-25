import { expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { PowerGrid } from '../../src/systems/PowerGrid';
import { NavigationGrid, IMPASSABLE } from '../../src/systems/Navigation';
import { buildMap } from '../../src/world/MapBuilder';
import { OUTPOST_13 } from '../../src/world/MapData';
import { floorAt, lanes } from '../../src/world/Elevation';
import { CollisionWorld, aabbFromWall, aabbFromDoor } from '../../src/world/Collision';
import { ZombieSystem } from '../../src/entities/Zombies';
import { Player } from '../../src/entities/Player';
import type { InputState } from '../../src/core/Input';

function world() {
  const collision = new CollisionWorld();
  const nav = new NavigationGrid(-58,-50,58,50);
  for (const w of OUTPOST_13.walls) {
    const box = aabbFromWall(w);
    collision.addStatic(box);
    if (box.minY < 2) nav.markSolid(box);
  }
  const fakeContext = new Proxy({}, { get: () => () => ({}) });
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>fakeContext})});
  const built = buildMap(new THREE.Scene());
  vi.unstubAllGlobals();
  for (const p of built.propColliders) {
    const c = Math.abs(Math.cos(p.rot)), s = Math.abs(Math.sin(p.rot));
    const dx = c*p.hx+s*p.hz, dz = c*p.hz+s*p.hx;
    const box = {minX:p.x-dx,maxX:p.x+dx,minZ:p.z-dz,maxZ:p.z+dz,minY:0,maxY:p.top ?? 3};
    collision.addStatic(box);
    nav.markSolid(box);
  }
  return {collision,nav};
}

it('trips once after six waves, limits triage and resets all state', () => {
  const grid = new PowerGrid();
  expect(grid.treat(1)).toBe(false);
  grid.start(3);
  expect(grid.treat(3)).toBe(true);
  expect(grid.treat(3)).toBe(false);
  expect(grid.treat(4)).toBe(true);
  expect(grid.advance(8)).toBe(false);
  expect(grid.advance(9)).toBe(true);
  expect(grid.commissioned).toBe(true);
  expect(grid.treat(9)).toBe(false);
  grid.start(9);
  expect(grid.tripWave).toBe(15);
  grid.reset();
  expect(grid.commissioned || grid.online).toBe(false);
});

it('requires both paid gates for first access, then connects the generator to every breach', () => {
  const {nav} = world();
  for (const d of OUTPOST_13.doors) nav.markBlocked(aabbFromDoor(d));
  const reachable = (x:number,z:number) => nav.dist[nav.cellIndex(x,z)] < IMPASSABLE;
  nav.computeFlow(0,0);
  expect(reachable(-24,17)).toBe(false);
  for (const id of ['bunker_door','annex_door','east_gate']) {
    nav.markBlocked(aabbFromDoor(OUTPOST_13.doors.find(d=>d.id===id)!),false);
    nav.computeFlow(0,0);
    expect(reachable(-24,17)).toBe(id !== 'bunker_door');
  }
  nav.computeFlow(-24,17);
  for (const {x,z} of OUTPOST_13.spawns) expect(reachable(x,z)).toBe(true);
  for (const [x,z] of [[34,-20],[-37,-18],[29,23],[-29,-31],[16,35],[-16,35]])
    expect(reachable(x,z)).toBe(true);
});

it.each(lanes)('lets a player traverse $name and a shambler follow and attack', lane => {
  const {collision,nav} = world();
  const z = (lane.north+lane.south)/2;
  const x = (lane.left+lane.right)/2;
  const player = new Player(1,80);
  player.reset(lane.left-1,z,0);
  const input = {mouse:{dx:0,dy:0},pressed:()=>false,isDown:(s:string)=>s==='KeyD'} as unknown as InputState;
  let peak = 0;
  for (let i=0;i<480 && player.x<lane.right+1;i++) {
    player.update(1/60,input,collision);
    expect(player.position.y).toBeCloseTo(floorAt(player.x,z));
    peak = Math.max(peak,Math.abs(player.position.y));
  }
  expect(peak).toBe(3.5);
  expect(player.x).toBeGreaterThan(lane.right);
  expect(player.position.y).toBe(0);
  nav.computeFlow(x,z);
  const attack = vi.fn();
  const zombies = new ZombieSystem({
    onAttackPlayer:attack,onZombieKilled:vi.fn(),onBreakBarricade:vi.fn(),
    onSpit:vi.fn(),onGroan:vi.fn(),onFootstep:vi.fn(),onScream:vi.fn()
  },new THREE.Scene());
  zombies.spawn('shambler',lane.left-1,z);
  for (let i=0;i<1100 && !attack.mock.calls.length;i++) {
    zombies.update(1/60,{playerX:x,playerY:lane.height,playerZ:z,nav,collision,barricadeBoxes:[],time:i/60});
  }
  expect(attack).toHaveBeenCalled();
  expect(zombies.getHitboxes()[0].head.y).toBeCloseTo(lane.height+1.72);
});

it('routes the opening horde from each director entrance to the courtyard', async () => {
  const {sites} = await import('../../src/systems/Approaches');
  const {aabbFromBarricade} = await import('../../src/world/Collision');
  const {nav,collision} = world();
  const barricadeBoxes = OUTPOST_13.barricades.map(b => {
    const box = aabbFromBarricade(b);
    collision.addDynamic({...box,id:b.id,active:true});
    nav.markCost(box,8);
    return {id:b.id,box,alive:true};
  });
  for (const d of OUTPOST_13.doors) {
    nav.markBlocked(aabbFromDoor(d));
    collision.addDynamic({...aabbFromDoor(d),id:d.id,active:true});
  }
  nav.computeFlow(0,0);
  const attacks = new Set<number>();
  const zombies = new ZombieSystem({
    onAttackPlayer:id=>{ attacks.add(id); zombies.damage(id,1000,false,0,0); },
    onZombieKilled:vi.fn(),onBreakBarricade:id=>{
      const b = barricadeBoxes.find(b=>b.id===id)!;
      b.alive=false;
      collision.setDynamicActive(id,false);
      nav.resetCost(b.box);
      nav.computeFlow(0,0);
    },
    onSpit:vi.fn(),onGroan:vi.fn(),onFootstep:vi.fn(),onScream:vi.fn()
  },new THREE.Scene());
  const spawned = sites.map(s=>zombies.spawn('shambler',s.x,s.z)!);
  for(let i=0;i<5400 && zombies.activeCount;i++) {
    zombies.update(1/60,{playerX:0,playerZ:0,nav,collision,barricadeBoxes,time:i/60});
  }
  expect(spawned.flatMap((z,i)=>attacks.has(z.id)?[]:[{from:sites[i],at:z.pos.toArray()}])).toEqual([]);
});

import { expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Director, chooseApproach, encounterFor, waveSize, type Encounter } from '../../src/systems/Director';
import { Approaches } from '../../src/systems/Approaches';
import { composeWave } from '../../src/systems/Waves';
import { NavigationGrid } from '../../src/systems/Navigation';
import { OUTPOST_13 } from '../../src/world/MapData';
import { CollisionWorld, aabbFromWall } from '../../src/world/Collision';
import { ZombieSystem } from '../../src/entities/Zombies';

const safe = {x:0,z:0,health:1,ammo:4,nearby:0,exits:4,kills:0};
const danger = {...safe,health:0.21,ammo:0.25,nearby:7,exits:1};

it('cycles through pressure phases, pauses reinforcements and resets on restart', () => {
  const d = new Director();
  d.start(5,safe);
  const phases = new Set();
  for (let i=0;i<600;i++) {
    d.update(0.1,safe);
    phases.add(d.phase);
    if (d.phase === 'quiet' || d.phase === 'recovery') expect(d.cap).toBe(0);
    else expect(d.cap).toBeGreaterThan(0);
  }
  expect([...phases]).toEqual(['quiet','build','assault','peak','recovery']);
  expect(d.camp).toBeGreaterThan(14);
  d.update(0.1,{...safe,x:8});
  expect(d.camp).toBe(0);
  d.start(1,safe);
  expect(d.elapsed).toBe(0);
  expect(d.encounter).toBe('Patrol');
});

it('provides immediate relief under fire but cannot stall a wave indefinitely', () => {
  const d = new Director();
  d.start(2,safe);
  d.update(0.1,danger);
  expect(d.phase).toBe('recovery');
  expect(d.cap).toBe(0);
  for (let i=0;i<85;i++) d.update(0.1,danger);
  expect(d.cap).toBeGreaterThan(0);
  const interval = d.interval;
  d.update(0.1,{...safe,kills:7});
  expect(d.interval).toBeLessThan(interval);
});

it('keeps five specials within the budget and reserves boss slots on every difficulty', () => {
  let last: Encounter = 'Patrol';
  const seen = new Set<string>();
  for (let wave=1;wave<=100;wave++) {
    const kind = encounterFor(wave,last,(wave%13)/13);
    if (wave>=3) expect(kind).not.toBe(last);
    const size = waveSize(wave);
    const queue = composeWave(wave,size,kind);
    expect(queue).toHaveLength(size);
    expect(queue.filter(z=>z!=='shambler').length).toBeLessThanOrEqual(size*0.15);
    expect(queue.includes('boss')).toBe(wave>=5 && wave%5===0);
    queue.forEach(z=>seen.add(z));
    last = kind;
  }
  expect(seen.size).toBeLessThanOrEqual(6);
  expect(waveSize(30)).toBe(175);
});

it('never falls back to an exposed, occupied, close or disconnected anchor', () => {
  const good = {x:20,z:0,path:28,visible:false,occupied:false};
  const bad = [{...good,visible:true},{...good,x:17},{...good,occupied:true},{...good,path:Infinity}];
  expect(chooseApproach(bad,safe,28,undefined,false)).toBeUndefined();
  const opposite = {...good,x:-20};
  expect(chooseApproach([...bad,good,opposite],safe,28,good,true,()=>0)).toBe(opposite);
  expect(chooseApproach([good,opposite],safe,28,good,false,()=>0)).toBe(good);
});

function horde() {
  const attack = vi.fn();
  const killed = vi.fn();
  const zombies = new ZombieSystem({onAttackPlayer:attack,onZombieKilled:killed,
    onBreakBarricade:vi.fn(),onSpit:vi.fn(),onFootstep:vi.fn(),onGroan:vi.fn(),onScream:vi.fn()},new THREE.Scene());
  return {attack,killed,zombies};
}

it('retains hidden approaches from every corner even at ultrawide FOV', () => {
  const nav = new NavigationGrid(-58,-50,58,50);
  const world = new CollisionWorld();
  for (const w of OUTPOST_13.walls) {
    world.addStatic(aabbFromWall(w));
    if ((w.y ?? 0)<2) nav.markBlocked(aabbFromWall(w));
  }
  const {zombies} = horde();
  const camera = new THREE.PerspectiveCamera(110,2.4,0.05,220);
  const director = new Director();
  director.start(4,safe);
  for (const [x,z] of [[0,0],[46,38],[-46,38],[46,-38],[-46,-38],[-28,-30],[29,23]]) {
    const y = Math.abs(x)===46 || x===0 ? 1.62 : 5.12;
    camera.position.set(x,y,z);
    nav.computeFlow(x,z);
    for (let i=0;i<16;i++) {
      camera.rotation.y = i*Math.PI/8;
      const site = new Approaches().pick(camera,nav,zombies,director)!;
      expect(site).toBeDefined();
      expect(Math.hypot(site.x-x,site.z-z)).toBeGreaterThanOrEqual(18);
      const screen = new THREE.Vector3(site.x,1,site.z).project(camera);
      if (Math.abs(screen.x)<1 && Math.abs(screen.y)<1 && screen.z<1 && screen.z>0)
        expect(world.clearSegment(x,y,z,site.x-x,4-y,site.z-z)).toBe(false);
    }
  }
});

it('prevents attacks through a locked gate and reports the archetype on death', () => {
  const {attack,killed,zombies} = horde();
  const collision = new CollisionWorld();
  collision.addDynamic({id:'gate',active:true,minX:-0.2,maxX:0.2,minZ:-3,maxZ:3,minY:0,maxY:3});
  const nav = new NavigationGrid(-6,-6,6,6);
  nav.computeFlow(0.7,0);
  const z = zombies.spawn('shambler',-0.7,0,1,1.3)!;
  const tick = () => zombies.update(1/60,{playerX:0.7,playerZ:0,nav,collision,barricadeBoxes:[],time:0});
  for (let i=0;i<180;i++) tick();
  expect(attack).not.toHaveBeenCalled();
  expect(z.basePace).toBe(1.3);
  collision.setDynamicActive('gate',false);
  for (let i=0;i<50;i++) tick();
  expect(attack).toHaveBeenCalled();
  zombies.damage(z.id,999,false,0,0);
  expect(killed.mock.calls[0][4]).toBe('shambler');
});

it('gives a trapped player on their last rounds more breathing room',()=>{
  const d=new Director(()=>.4);
  d.start(2,safe);
  const cornered={...safe,nearby:3,exits:1,ammo:.6};
  d.update(.1,cornered);
  const pace=d.interval,cap=d.cap;
  d.update(.1,{...cornered,ammo:.1});
  expect(d.interval).toBeGreaterThan(pace);
  expect(d.cap).toBeLessThan(cap);
});

it('recognizes a repeated route, eases pressure on injury and forgets between waves',()=>{
  const d=new Director(()=>.5);
  d.start(4,safe);
  for(const [x,z] of [[0,0],[10,0],[10,10],[0,10],[0,0]])d.update(2,{...safe,x,z});
  expect(d.looping).toBe(false);
  d.update(2,{...safe,x:10});
  expect(d.looping).toBe(true);
  expect(d.spread).toBe(true);
  d.update(.1,danger);
  expect(d.looping).toBe(false);
  d.start(5,safe);
  expect(d.looping).toBe(false);
});

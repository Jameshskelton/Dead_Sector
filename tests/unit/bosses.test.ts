import { expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { bossFor, bosses, patientZero, type BossSpec } from '../../src/systems/Bosses';
import { composeWave } from '../../src/systems/Waves';
import { waveSize } from '../../src/systems/Director';
import { NavigationGrid } from '../../src/systems/Navigation';
import { ZombieSystem } from '../../src/entities/Zombies';
import { CollisionWorld } from '../../src/world/Collision';

function setup(spec:BossSpec, target=10) {
  const scene=new THREE.Scene();
  const attack=vi.fn(),spit=vi.fn(),smash=vi.fn();
  const horde=new ZombieSystem({onAttackPlayer:attack,onZombieKilled:vi.fn(),
    onBreakBarricade:vi.fn(),onSpit:spit,onFootstep:vi.fn(),onGroan:vi.fn(),onScream:vi.fn(),onSmash:smash},scene);
  const world=new CollisionWorld();
  const nav=new NavigationGrid(-30,-30,30,30);
  const player=new THREE.Vector3(0,0,target);
  nav.computeFlow(0,target);
  const z=horde.spawn('boss',0,0,1,1,spec)!;
  let ticks=0;
  function step(frames=1) {
    for(let i=0;i<frames;i++) horde.update(1/60,{playerX:player.x,playerZ:player.z,
      nav,collision:world,barricadeBoxes:[],time:++ticks/60});
  }
  function until(action:string) {
    for(let i=0;i<600 && horde.fight.status?.action!==action;i++) step();
    expect(horde.fight.status?.action).toBe(action);
  }
  return {player,z,horde,step,until,world,attack,smash,spit};
}

it('cycles the bosses using one special slot and never adds a bonus spawn',()=>{
  for(let w=1;w<=100;w++) {
    const wave=composeWave(w,waveSize(w));
    expect(wave.filter(t=>t==='boss')).toHaveLength(w%5===0?1:0);
    if(w%5===0) {
      expect(wave.at(-1)).toBe('boss');
      expect(bossFor(w)).toBe(bosses[(w/5-1)%3]);
    }
    expect(wave.filter(t=>t==='shambler').length).toBeGreaterThanOrEqual(wave.length*0.85);
  }
});

it('locks the Butcher charge direction, hits a wall and exposes the back',()=>{
  const {z,world,player,horde,attack,step,until}=setup(bosses[0]);
  world.addStatic({minX:-5,maxX:5,minZ:12,maxZ:13,minY:0,maxY:4});
  until('aim');
  player.x=4;
  step(45);
  expect(attack).not.toHaveBeenCalled();
  until('stunned');
  expect(z.pos.z).toBeLessThan(12);
  expect(attack).not.toHaveBeenCalled();
  const before=z.hp;
  horde.damage(z.id,100,false,z.pos.x,z.pos.z-2);
  expect(before-z.hp).toBe(250);
});

it('damages a player who stays in the charge lane once',()=>{
  const {attack,until}=setup(bosses[0]);
  until('stunned');
  expect(attack).toHaveBeenCalledOnce();
  expect(attack.mock.calls[0][1]).toBe(35);
});

it('heals the Matron only while nests remain and cleans up on reuse',()=>{
  const {z,horde,until,step}=setup(bosses[1]);
  until('seed');
  step(75);
  const nests=horde.fight.hitboxes();
  expect(nests).toHaveLength(2);
  horde.damage(z.id,500,false,0,0);
  const wounded=z.hp;
  step(30);
  expect(z.hp).toBeCloseTo(wounded+18);
  for (const n of nests) expect(horde.fight.damageNest(n.id,180)).toBe(true);
  const after=z.hp;
  step(30);
  expect(z.hp).toBe(after);
  horde.killAllStandard();
  expect(z.hp).toBe(after);
  horde.clearAll();
  expect(horde.fight.status).toBeNull();
  const reused=horde.spawn('shambler',0,0)!;
  const fresh=horde.spawn('shambler',4,0)!;
  expect(reused.parts.root.children.length).toBe(fresh.parts.root.children.length);
  expect(reused.hasHelmet).toBe(false);
  expect(horde.fight.hitboxes()).toHaveLength(0);
});

it('sheds armor and fires a telegraphed triple volley in phase three',()=>{
  const {z,horde,step,until,spit}=setup(bosses[2],15);
  step(75);
  horde.damage(z.id,100,false,0,0);
  expect(z.hp).toBe(z.maxHp-55);
  horde.damage(z.id,1300,true,0,0);
  step();
  expect(horde.fight.status?.phase).toBe(2);
  horde.damage(z.id,1200,false,0,0);
  step();
  expect(horde.fight.status?.phase).toBe(3);
  until('volley');
  expect(spit).not.toHaveBeenCalled();
  step(74);
  expect(spit).toHaveBeenCalledTimes(3);
  horde.damage(z.id,9000,true,0,0);
  expect(horde.fight.status).toBeNull();
});

it('allows a player to escape a slam while nearby cover is destroyed',()=>{
  const {player,until,step,smash,attack}=setup(bosses[2],6);
  until('slam');
  player.z+=7;
  step(75);
  expect(smash).toHaveBeenCalledOnce();
  expect(attack).not.toHaveBeenCalled();
});

it('Patient Zero is a distinct encounter, not a recolored Abomination', () => {
  expect(patientZero.name).toBe('Patient Zero');
  expect(patientZero.hp).toBeGreaterThan(bosses[2].hp);
  expect(patientZero.color).not.toBe(bosses[2].color);
  expect(patientZero.speed).not.toBe(bosses[2].speed);
});

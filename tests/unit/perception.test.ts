import {it,expect,vi} from 'vitest';
import * as T from 'three';
import {ZombieSystem} from '../../src/entities/Zombies';
import {heard,sees,type PlayerSignal} from '../../src/ai/Perception';
import {NavigationGrid} from '../../src/systems/Navigation';
import {CollisionWorld} from '../../src/world/Collision';
import {firstImpact} from '../../src/entities/WeaponSystem';

const quiet:PlayerSignal={crouching:false,sprinting:false,moving:false,darkness:0};
const wall={minX:-3,maxX:3,minZ:2,maxZ:2.4,minY:0,maxY:3};

function setup(){
  const attack=vi.fn(),kill=vi.fn(),groan=vi.fn();
  const horde=new ZombieSystem({onAttackPlayer:attack,onZombieKilled:kill,onGroan:groan,
    onBreakBarricade:vi.fn(),onSpit:vi.fn(),onScream:vi.fn(),onFootstep:vi.fn()},new T.Scene(),()=>.5);
  const nav=new NavigationGrid(-24,-24,24,24);
  const collision=new CollisionWorld();
  const player=new T.Vector3(0,0,6);
  const z=horde.spawn('shambler',0,0)!;
  z.state='wander';
  z.yaw=0;
  let time=0;
  function step(n=1,signal=quiet){
    nav.computeFlow(player.x,player.z);
    for(let i=0;i<n;i++){
      time+=1/60;
      horde.update(1/60,{nav,collision,time,playerX:player.x,playerZ:player.z,barricadeBoxes:[],signal});
    }
  }
  return {z,horde,nav,collision,step,player,attack,kill,groan};
}

it('uses field of view, stance, movement, lighting and solid cover',()=>{
  const {collision,player,z}=setup();
  const visible=(changes:Partial<PlayerSignal>={})=>sees(z.pos,z.yaw,1.58,player,{...quiet,...changes},collision);
  player.z=14;
  expect(visible()).toBe(true);
  expect(visible({crouching:true})).toBe(false);
  expect(visible({darkness:1})).toBe(false);
  player.z=25;
  expect(visible({moving:true})).toBe(false);
  expect(visible({sprinting:true})).toBe(true);
  player.z=6;
  z.yaw=Math.PI;
  expect(visible()).toBe(false);
  z.yaw=0;
  collision.addDynamic({...wall,id:'door',active:true});
  expect(visible()).toBe(false);
  collision.setDynamicActive('door',false);
  expect(visible()).toBe(true);
});

it('muffles sound through walls and investigates the noise source instead of the player',()=>{
  const {collision,nav,player,z,horde,step}=setup();
  collision.addStatic(wall);
  nav.markSolid(wall);
  expect(heard(z.pos,player,'sprint',collision)).toBe(0);
  expect(heard(z.pos,player,'gun',collision)).toBeGreaterThan(0);
  horde.noise(player,'gun',collision);
  player.set(0,0,-12);
  step(90);
  expect(z.state).toBe('search');
  expect(z.mind.z).toBe(6);
  expect(Math.abs(z.pos.x)).toBeGreaterThan(.5);
  expect(z.pos.z).toBeGreaterThan(0);
});

it('loses contact, searches the last sighting, then wanders and reacquires',()=>{
  const {collision,nav,player,z,step}=setup();
  step();
  expect(z.state).toBe('pursue');
  collision.addStatic({...wall,minX:-20,maxX:20});
  nav.markSolid({...wall,minX:-20,maxX:20});
  player.z=10;
  step(15);
  expect(z.state).toBe('search');
  expect(z.mind.z).toBe(6);
  step(430);
  expect(z.state).toBe('wander');
  player.copy(z.pos).z+=.75;
  step(2);
  expect(z.state).toBe('attack');
});

it('lets crouching players pass, then wakes to a directed flashlight and telegraphs the rise',()=>{
  const {player,z,step,horde,attack,groan}=setup();
  z.state='spawn';
  horde.layDormant(z,0);
  player.z=1.65;
  step(15,{...quiet,crouching:true});
  expect(z.state).toBe('dormant');
  player.z=5;
  step(12,{...quiet,beam:new T.Vector3(0,0,1)});
  expect(z.state).toBe('dormant');
  step(12,{...quiet,beam:new T.Vector3(0,-.25,-1).normalize()});
  expect(z.state).toBe('rising');
  expect(groan).toHaveBeenCalledTimes(1);
  player.z=.8;
  step(42);
  expect(attack).not.toHaveBeenCalled();
  step(60);
  expect(attack).toHaveBeenCalledOnce();
});

it('keeps dormant skulls hittable, awards one kill and clears awareness on pool reuse',()=>{
  const {z,horde,kill}=setup();
  z.state='spawn';
  horde.layDormant(z,0);
  const origin=z.parts.head.getWorldPosition(new T.Vector3());
  origin.y+=3;
  expect(firstImpact(origin,new T.Vector3(0,-1,0),5,horde.getHitboxes())?.isHead).toBe(true);
  horde.damage(z.id,3,false,6,0);
  expect(z.state).toBe('rising');
  horde.damage(z.id,500,true,6,0);
  expect(kill).toHaveBeenCalledOnce();
  expect(horde.activeCount).toBe(0);
  horde.clearAll();
  const recycled=horde.spawn('shambler',2,2)!;
  expect(recycled).toBe(z);
  expect(recycled.mind.memory).toBe(0);
  expect(recycled.state).toBe('spawn');
});

it('telegraphs a lunge, commits to its heading and misses a sidestep',()=>{
  const {z,player,step,attack}=setup();
  player.z=3;
  z.tactics.trait='lunger';
  step(12);
  expect(z.tactics.lunge).toBeGreaterThan(.5);
  expect(z.pos.z).toBeCloseTo(0);
  player.x=3;
  step(40);
  expect(z.pos.x).toBeCloseTo(0);
  expect(z.pos.z).toBeGreaterThan(2);
  expect(attack).not.toHaveBeenCalled();
});

it('cancels a committed lunge when a leg is damaged',()=>{
  const {z,player,step}=setup();
  player.z=3;
  z.tactics.trait='lunger';
  step(12);
  z.trauma.load.legL=.5;
  step();
  expect(z.tactics.lunge).toBe(0);
});

it('investigates a breach while retaining the last known player position',()=>{
  const {horde,z,collision,step,player}=setup();
  player.z=-20;
  z.mind.remember(0,9,12);
  horde.noise(new T.Vector3(4,0,0),'breach',collision);
  step(20);
  expect(z.pos.x).toBeGreaterThan(.1);
  expect(z.mind.z).toBe(9);
});

it('uses an injured ordinary sleeper for a crawler ambush',()=>{
  const {horde,step,player}=setup();
  const hidden=horde.spawn('shambler',5,0)!;
  horde.hideCrawler(hidden,0);
  expect(hidden.state).toBe('dormant');
  player.set(5,0,3);
  step(10);
  expect(hidden.state).not.toBe('dormant');
  expect(hidden.trauma.canGrab).toBe(false);
  expect(hidden.trauma.down).toBe(true);
});

it('splits tied approaches around a wall without cutting either corner',()=>{
  const nav=new NavigationGrid(0,0,9,9);
  nav.markBlocked({...wall,minX:3,maxX:6,minZ:4,maxZ:5});
  nav.computeFlow(4.5,8);
  const left=nav.sample(4.5,3.9)!;
  const right=nav.sample(4.5,3.9,true)!;
  expect(left.dx*right.dx).toBeLessThan(0);
  expect(left.dz).toBe(0);
  expect(right.dz).toBe(0);
});

it('lets a follower copy a nearby search target without live player sight',()=>{
  const {horde,z,player,step}=setup();
  player.z=-20;
  z.tactics.trait='follower';
  const leader=horde.spawn('shambler',2,0)!;
  leader.mind.remember(5,6,10);
  step(2);
  expect(z.mind.sight).toBe(false);
  expect([z.mind.x,z.mind.z]).toEqual([5,6]);
});

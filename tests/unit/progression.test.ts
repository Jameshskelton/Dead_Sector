import { afterEach, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Career, RunSkills, skills } from '../../src/systems/Progression';
import { WeaponSystem, type WeaponEvents } from '../../src/entities/WeaponSystem';
import { Player } from '../../src/entities/Player';
import { CollisionWorld } from '../../src/world/Collision';
import { ZombieSystem } from '../../src/entities/Zombies';
import { NavigationGrid } from '../../src/systems/Navigation';
import { spreadImpact } from '../../src/systems/BranchEffects';
import type { ParticleSystem } from '../../src/systems/Particles';
import type { InputState } from '../../src/core/Input';

afterEach(()=>vi.unstubAllGlobals());

it('offers three distinct choices, rerolls without duplicates, and exhausts ranks safely',()=>{
  const run = new RunSkills();
  const one = run.draw();
  expect(new Set([...one,...run.draw(one)]).size).toBe(6);
  for(let i=0;i<Object.keys(skills).length*3;i++) {
    const choice = run.draw()[0];
    expect(run.take(choice)).toBe(true);
  }
  expect(run.draw()).toEqual([]);
  expect(run.take('steel')).toBe(false);
  expect(run.damage(false,true,false)).toBeCloseTo(2.8);
  expect(run.damage(true,false,true)).toBeCloseTo(1.75*2.05);
  expect(new RunSkills().entries()).toHaveLength(0);
});

it('keeps career unlocks and kit selection but rejects locked kits and corrupt saves',()=>{
  let saved = '???';
  vi.stubGlobal('localStorage',{getItem:()=>saved,setItem:(_:string,value:string)=>{saved=value;}});
  const career = new Career();
  expect(career.select(1)).toBe(false);
  expect(career.clearWave(6)).toBe(31);
  for(let i=0;i<5;i++) career.clearWave(25);
  expect(career.select(1)).toBe(true);
  expect(new Career().kit).toBe(1);
  expect(new Career().xp).toBe(281);
  saved = '{"kit":2,"xp":0}';
  expect(new Career().kit).toBe(0);
});

function setup() {
  const player = new Player(1,80);
  const world = new CollisionWorld();
  const onHit = vi.fn();
  const events = new Proxy({onHit},{get:(t,k)=>k==='onHit'?t.onHit:()=>{}});
  const guns = new WeaponSystem(events as unknown as WeaponEvents);
  guns.reset(player,world,()=>[{id:7,head:{x:0,y:0,z:-5},body:[],radius:0.4}]);
  const tick = (key='',left=false,wheel=0) => guns.update(1/60,{
    pressed:(k:string)=>k===key,mouse:{dx:0,dy:0,left,right:false},wheel:{delta:wheel},
  } as unknown as InputState,player,world);
  return {world,player,guns,onHit,tick};
}

it('keeps attachments on their gun, switches by keyboard and wheel, and resets on restart',()=>{
  const {guns,tick,player,world} = setup();
  expect(guns.reforgeCurrent('arc')).toBe(-1);
  expect(guns.reforgeCurrent('mag')).toBe(1);
  expect(guns.snapshot()?.magMax).toBe(30);
  expect(guns.reforgeCurrent()).toBe(2);
  expect(guns.reforgeCurrent()).toBe(-1);
  expect(guns.reforgeCurrent('arc')).toBe(3);
  expect(guns.reforgeCurrent('fire')).toBe(-1);
  tick('Digit2');
  expect(guns.current?.def.id).toBe('knife');
  expect(guns.reforgeCurrent('loader')).toBe(-1);
  tick('',false,-1);
  expect(guns.snapshot()?.name).toContain('Stormbreaker');
  guns.reset(player,world,()=>[]);
  expect(guns.current?.branch).toBeUndefined();
  expect(guns.snapshot()?.magMax).toBe(15);
});

it('preserves the original damage and branch when switching after firing plasma',()=>{
  const {guns,tick,onHit} = setup();
  guns.addWeapon('plasma');
  guns.reforgeCurrent('loader');
  guns.reforgeCurrent();
  guns.reforgeCurrent('fire');
  for(let i=0;i<20;i++) tick();
  tick('',true);
  tick('Digit1');
  for(let i=0;i<10;i++) tick();
  expect(onHit).toHaveBeenCalledOnce();
  expect(onHit.mock.calls[0][1]).toBeCloseTo(150*1.8*2);
  expect(onHit.mock.calls[0][4].branch).toBe('fire');
});

function targets() {
  const world = new CollisionWorld();
  const enemies = new ZombieSystem({onZombieKilled:vi.fn(),onAttackPlayer:vi.fn(),onScream:vi.fn(),
    onFootstep:vi.fn(),onGroan:vi.fn(),onBreakBarricade:vi.fn(),onSpit:vi.fn()},new THREE.Scene());
  const nav = new NavigationGrid(-20,-20,20,20);
  nav.computeFlow(0,10);
  const spawn = (x:number,z:number)=>enemies.spawn('shambler',x,z)!;
  const front = spawn(0,0), next = spawn(0,-2), far = spawn(0,-4), side = spawn(1,0);
  const tick = ()=>enemies.update(1/60,{nav,collision:world,barricadeBoxes:[],time:0,playerX:0,playerZ:10});
  for(let i=0;i<67;i++) tick();
  const effects = {tracer:vi.fn(),impactSparks:vi.fn()} as unknown as ParticleSystem;
  const shoot = (branch:'arc'|'precision')=>spreadImpact({branch,low:false,dir:new THREE.Vector3(0,0,-1)},
    front.id,new THREE.Vector3(0,1.25,0),100,enemies,world,effects);
  return {enemies,tick,front,next,far,side,world,shoot};
}

it('arcs to two nearest targets and respects walls',()=>{
  const {shoot,next,far,side,world} = targets();
  shoot('arc');
  expect([side.hp,next.hp,far.hp]).toEqual([60,60,100]);
  world.addStatic({minX:-3,maxX:3,minY:0,maxY:3,minZ:-1.2,maxZ:-0.8});
  shoot('arc');
  expect([side.hp,next.hp,far.hp]).toEqual([20,60,100]);
});

it('penetrates exactly one aligned enemy',()=>{
  const {shoot,next,far,side} = targets();
  shoot('precision');
  expect([next.hp,far.hp,side.hp]).toEqual([35,100,100]);
});

it('applies stacking burn damage over three seconds and clears it on pool reuse',()=>{
  const {enemies,tick,front} = targets();
  enemies.ignite(front.id,30);
  enemies.ignite(front.id,30);
  for(let i=0;i<90;i++) tick();
  expect(front.hp).toBeCloseTo(70);
  for(let i=0;i<91;i++) tick();
  expect(front.hp).toBeCloseTo(40);
  enemies.ignite(front.id,200);
  enemies.clearAll();
  const reused = enemies.spawn('shambler',0,0)!;
  tick();
  expect(reused.hp).toBe(100);
});

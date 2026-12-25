import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {ZombieSystem} from '../../src/entities/Zombies';
import {firstImpact} from '../../src/entities/WeaponSystem';
import {NavigationGrid} from '../../src/systems/Navigation';
import {CollisionWorld} from '../../src/world/Collision';

function setup(){
  const kill=vi.fn(),attack=vi.fn();
  const h=new ZombieSystem({onAttackPlayer:attack,onZombieKilled:kill,onBreakBarricade:vi.fn(),
    onSpit:vi.fn(),onScream:vi.fn(),onFootstep:vi.fn(),onGroan:vi.fn()},new T.Scene(),()=>.99);
  const z=h.spawn('shambler',0,0)!;
  z.state='pursue';
  z.parts.root.rotation.set(0,0,0);
  z.yaw=0;
  const nav=new NavigationGrid(-10,-10,10,10),collision=new CollisionWorld();
  const step=(n:number,distance=6)=>{
    nav.computeFlow(0,distance);
    for(let i=0;i<n;i++)h.update(1/60,{playerX:0,playerZ:distance,time:i/60,nav,collision,barricadeBoxes:[],allowGrab:true});
  };
  const dir=new T.Vector3(0,0,-1);
  function shoot(x:number,y:number,damage:number){
    const origin=new T.Vector3(x,y,5);
    const hit=firstImpact(origin,dir,12,h.getHitboxes());
    if(!hit)return false;
    h.damage(z.id,damage,hit.isHead,0,5,false,{dir,surface:hit.surface,point:origin.addScaledVector(dir,hit.distance),low:false});
    return true;
  }
  return {h,z,step,shoot,kill,attack};
}

it('limps, loses a leg and keeps crawling with the head target on the actual skull',()=>{
  const {h,z,step,shoot,kill}=setup();
  expect(shoot(.17,.43,35)).toBe(true);
  expect(z.trauma.pace).toBeLessThan(1);
  expect(z.trauma.down).toBe(false);
  shoot(.17,.43,35);
  expect(z.parts.legR.visible).toBe(false);
  expect(z.parts.legL.visible).toBe(true);
  expect(shoot(.17,.43,35)).toBe(false);
  expect(h.activeCount).toBe(1);
  expect(kill).not.toHaveBeenCalled();
  step(45);
  expect(z.hitbox.head.y).toBeLessThan(1);
  const skull=z.parts.head.getWorldPosition(new T.Vector3());
  expect(z.hitbox.head.y).toBeCloseTo(skull.y);
  const before=z.pos.z;
  step(50);
  expect(z.pos.z).toBeGreaterThan(before);
  expect(z.pos.z-before).toBeLessThan(.6);
  h.damage(z.id,500,true,0,5);
  expect(kill).toHaveBeenCalledOnce();
});

it('disables a damaged arm and prevents a reserved grab without requiring gore',()=>{
  const {h,z,shoot,step,attack}=setup();
  h.dismemberment=false;
  z.trauma.attempts=2;
  shoot(.36,1.25,35);
  expect(z.trauma.canGrab).toBe(false);
  expect(z.parts.armR.visible).toBe(true);
  expect(z.marks).toHaveLength(0);
  step(30,1.2);
  expect(h.grab.actor).toBeUndefined();
  expect(attack.mock.calls[0][1]).toBeLessThan(12);
  expect(h.debris.children).toHaveLength(0);
});

it('caps attached wounds, resets injuries on reuse and pushes away from the blast',()=>{
  const {h,z,shoot,step}=setup();
  for(let i=0;i<7;i++)shoot(0,1.18,2);
  expect(z.marks).toHaveLength(4);
  const marks=z.marks.slice();
  h.blast(z.id,60,new T.Vector3(-2,0,0));
  expect(z.trauma.down).toBe(true);
  step(2);
  expect(z.pos.x).toBeGreaterThan(0);
  expect(z.parts.torso.rotation.z).toBeLessThan(0);
  h.clearAll();
  const fresh=h.spawn('shambler',0,0)!;
  expect(fresh).toBe(z);
  expect(fresh.trauma.pace).toBe(1);
  expect(fresh.marks).toHaveLength(0);
  expect(marks.every(mark=>!mark.parent)).toBe(true);
  expect(fresh.parts.legL.visible&&fresh.parts.legR.visible).toBe(true);
});

it('transfers a heavy impact into a nearby infected without a chain reaction',()=>{
  const {h,z,step}=setup();
  const second=h.spawn('shambler',.8,0)!;
  const third=h.spawn('shambler',1.6,0)!;
  second.state=third.state='pursue';
  h.blast(z.id,60,new T.Vector3(-2,0,0));
  step(1);
  expect(second.state).toBe('stagger');
  expect(second.staggerVel.x).toBeGreaterThan(0);
  expect(third.state).not.toBe('stagger');
  expect(second.hp).toBe(100);
});

it('protects the boss rig and preserves armor mitigation for ordinary soldiers',()=>{
  const {h}=setup();
  const boss=h.spawn('boss',2,2)!;
  const soldier=h.spawn('armored',3,3)!;
  for(const z of [boss,soldier]){
    h.damage(z.id,100,false,0,0,false,{dir:new T.Vector3(0,0,1),surface:z.parts.legR.children[0],low:false});
    expect(z.parts.legR.visible).toBe(true);
    expect(z.trauma.down).toBe(false);
  }
  expect(boss.trauma.load.legR).toBe(0);
  expect(soldier.hp).toBeCloseTo(300-35*.73);
});

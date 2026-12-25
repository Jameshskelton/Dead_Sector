import {expect,it,vi} from 'vitest';
import * as THREE from 'three';
import {ZombieSystem} from '../../src/entities/Zombies';
import {firstImpact} from '../../src/entities/WeaponSystem';
import {CollisionWorld} from '../../src/world/Collision';

function scene(){
  const horde=new ZombieSystem({onAttackPlayer:vi.fn(),onZombieKilled:vi.fn(),
    onBreakBarricade:vi.fn(),onSpit:vi.fn(),onFootstep:vi.fn(),onGroan:vi.fn(),onScream:vi.fn()},new THREE.Scene());
  const fire=(x:number,y:number,limit=20)=>firstImpact(new THREE.Vector3(x,y,5),new THREE.Vector3(0,0,-1),limit,horde.getHitboxes());
  return {horde,fire};
}

it('matches the visible arm, leg, head and empty space between the legs',()=>{
  const {horde,fire}=scene();
  const z=horde.spawn('shambler',0,0)!;
  z.parts.root.rotation.set(0,0,0);
  expect(fire(0.36,1.25)?.isHead).toBe(false);
  expect(fire(0.17,0.3)?.id).toBe(z.id);
  expect(fire(0,0.3)).toBeNull();
  expect(fire(0,1.91)?.isHead).toBe(true);
  expect(fire(0.21,1.8)).toBeNull();
  z.parts.armR.rotation.z=Math.PI/2;
  expect(fire(1,1.5)?.id).toBe(z.id);
  expect(fire(0.36,1.25)).toBeNull();
});

it('follows a helmet through a lunge, honors cover and picks the nearer target',()=>{
  const {horde,fire}=scene();
  const far=horde.spawn('shambler',0,-2)!;
  const near=horde.spawn('armored',0,0)!;
  expect(fire(0,1.8)?.id).toBe(near.id);
  near.parts.root.position.set(1,0.3,1);
  expect(fire(0,1.8)?.id).toBe(far.id);
  const y=0.3+2*near.def.scale;
  expect(fire(1,y)?.isHead).toBe(true);
  expect(fire(1,y,3)).toBeNull();
});

it('stops at thin cover but allows a target before the panel in the same plasma step',()=>{
  const world=new CollisionWorld();
  world.addDynamic({minX:-1,maxX:1,minZ:0.07,maxZ:0.09,minY:0,maxY:2,active:true,id:'panel'});
  const origin=new THREE.Vector3(0,1.2,0.7),dir=new THREE.Vector3(0,0,-1);
  const wall=world.raycast(origin,dir,0.7);
  expect(wall.id).toBe('panel');
  expect(wall.dist).toBeCloseTo(0.61);
  const {horde}=scene();
  const z=horde.spawn('shambler',0,0.3)!;
  // A sideways arm can extend past this thin panel. Face the ray for the torso test.
  z.parts.root.rotation.set(0,0,0);
  expect(firstImpact(origin,dir,wall.dist,horde.getHitboxes())?.id).toBe(z.id);
  z.parts.root.position.z=-0.3;
  expect(firstImpact(origin,dir,wall.dist,horde.getHitboxes())).toBeNull();
  world.setDynamicActive('panel',false);
  expect(world.raycast(origin,dir,0.7).normal).toBeNull();
});

it('registers center-head shots across randomized spawn headings',()=>{
  const {horde,fire}=scene();
  const z=horde.spawn('shambler',0,-2)!;
  for(let i=0;i<1000;i++){
    z.parts.root.rotation.y=i*.01;
    expect(fire(0,1.8)?.isHead).toBe(true);
  }
});

it('keeps every shambler outfit hittable through the skull and clear between the boots',()=>{
  const {horde,fire}=scene();
  const roles=new Set<string>();
  for(let i=0;i<6;i++){
    const z=horde.spawn('shambler',0,0)!;
    roles.add(z.parts.root.name);
    for(let heading=0;heading<32;heading++){
      z.parts.root.rotation.y=heading*Math.PI/16;
      expect(fire(0,1.8)?.isHead).toBe(true);
    }
    z.parts.root.rotation.y=0;
    expect(fire(0,.3)).toBeNull();
    z.parts.head.visible=false;
    expect(fire(0,1.8)).toBeNull();
    z.parts.root.position.x=12;
  }
  expect(roles.size).toBe(6);
});

it('resets the pose and replaces the silhouette when a pooled actor changes type',()=>{
  const {horde}=scene();
  const z=horde.spawn('crawler',0,0)!;
  z.parts.armL.rotation.x=-2;
  z.parts.head.visible=false;
  horde.clearAll();
  const reused=horde.spawn('shambler',0,0)!;
  expect(reused).toBe(z);
  expect(reused.parts.root.name).toBe('orderly');
  expect(reused.parts.armL.scale.y).toBe(1);
  expect(reused.parts.armL.rotation.x).toBe(0);
  expect(reused.parts.head.visible).toBe(true);
});

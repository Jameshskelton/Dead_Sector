import { expect, it } from 'vitest';
import * as THREE from 'three';
import {poseReload,fingers} from '../../src/entities/ReloadPose';
import {WEAPONS} from '../../src/entities/weapons';
import {applyReforgeGlow, buildWeaponModel } from '../../src/entities/WeaponModels';

function countByName(root: THREE.Object3D, name: string): number {
  let n = 0;
  root.traverse(o => { if (o.name === name) n++; });
  return n;
}

it('grip hand has 4 three-segment fingers + 2-segment thumb, with spherical joints', () => {
  const rig = buildWeaponModel('rifle');
  const hand = rig.group.children.find(c => c.children.some(g => g.name === 'palm'))!;
  expect(countByName(hand, 'knuckle')).toBe(5); // one base joint per digit
  expect(countByName(hand, 'joint')).toBe(11); // 2 per finger + 1 thumb + 2 arm joints
  expect(countByName(hand, 'fingertip')).toBe(5);
  expect(countByName(hand, 'palm')).toBe(1);
  expect(countByName(hand, 'thenar')).toBe(1);
  expect(countByName(hand, 'hypothenar')).toBe(1);
  // Arm runs from wrist to off-frame: elbow + jacket sleeve (no floating cuff).
  expect(countByName(hand, 'sleeve')).toBe(1);
  expect(countByName(hand, 'elbow')).toBe(1);
  expect(countByName(hand, 'forearm')).toBe(1);
  expect(countByName(hand, 'upper-arm')).toBe(1);
  expect(countByName(hand, 'knuckle-bar')).toBe(1);
  expect(countByName(hand, 'fingernail')).toBe(5);
  expect(countByName(hand, 'phalanx')).toBe(14); // 4x3 fingers + 2 thumb
  expect(countByName(hand, 'crease')).toBeGreaterThanOrEqual(15);
});

it('support hand is articulated and shotgun shell is preserved', () => {
  const rig = buildWeaponModel('shotgun');
  expect(rig.support).toBeDefined();
  expect(rig.shell).toBeDefined();
  expect(rig.shell!.visible).toBe(false);
  expect(countByName(rig.support!, 'joint')).toBe(11);
  expect(countByName(rig.support!, 'fingertip')).toBe(5);
  expect(countByName(rig.support!, 'sleeve')).toBe(1);
  expect(countByName(rig.support!, 'elbow')).toBe(1);
  expect(countByName(rig.support!, 'upper-arm')).toBe(1);
  expect(countByName(rig.support!, 'fingernail')).toBe(5);
  expect(countByName(rig.support!, 'phalanx')).toBe(14);
  expect(rig.support!.userData.rest).toBeDefined();
});

it('hands are anchored to the grip and handguard meshes', () => {
  const rig = buildWeaponModel('rifle');
  const grip = rig.group.getObjectByName('grip') as THREE.Mesh;
  const hand = rig.group.children.find(c => c.children.some(g => g.name === 'palm'))!;
  expect(hand.position.x).toBe(grip.position.x);
  expect(hand.position.y).toBeCloseTo(grip.position.y + 0.04);
  expect(hand.position.z).toBeCloseTo(grip.position.z - 0.01);
  expect(hand.rotation.x).toBe(grip.rotation.x);
  const fore = rig.group.getObjectByName('handguard') as THREE.Mesh;
  expect(rig.support!.position.x).toBeCloseTo(fore.position.x - 0.01);
  expect(rig.support!.position.y).toBeCloseTo(fore.position.y - 0.05);
  expect(rig.support!.position.z).toBeCloseTo(fore.position.z + 0.03);
});

it('grip hand fingertips curl around the grip cross-section', () => {
  const rig = buildWeaponModel('rifle');
  const grip = rig.group.getObjectByName('grip') as THREE.Mesh;
  const hand = rig.group.children.find(c => c.children.some(g => g.name === 'palm'))!;
  rig.group.updateMatrixWorld(true);
  const gripBox = new THREE.Box3().setFromObject(grip).expandByScalar(0.012);
  const tips: THREE.Vector3[] = [];
  hand.traverse(o => { if (o.name === 'fingertip') tips.push(rig.group.worldToLocal(o.getWorldPosition(new THREE.Vector3()))); });
  expect(tips).toHaveLength(5);
  for (const t of tips) expect(gripBox.containsPoint(t)).toBe(true);
});

it('knife uses the grip hand and no support hand', () => {
  const rig = buildWeaponModel('knife');
  expect(rig.support).toBeUndefined();
  expect(rig.mag).toBe(rig.slide);
});

it('shares arm plates without sharing poses or tinting skin during reforge',()=>{
  const a=buildWeaponModel('rifle'),b=buildWeaponModel('ak');
  const left=a.support!.getObjectByName('forearm') as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
  const other=b.support!.getObjectByName('forearm') as typeof left;
  expect(left.geometry===other.geometry).toBe(true);
  expect(left.material.map===other.material.map).toBe(true);
  expect(left===other).toBe(false);
  expect(countByName(a.support!,'field-dressing')).toBe(3);
  expect(countByName(a.gripHand!,'field-dressing')).toBe(0);
  applyReforgeGlow(a,3);
  expect(left.material.emissive.getHex()).toBe(0);
  expect(countByName(buildWeaponModel('pistol','m9',false).group,'forearm')).toBe(0);
});

it.each(Object.values(WEAPONS))('poses $id with finite wrist and sleeve transforms and restores rest',def=>{
  const rig=buildWeaponModel(def.model,def.id);
  for(const t of [0,.16,.31,.41,.56,.63,.72,.78,.83,.91,1]){
    poseReload(rig,def.model,def.id,t,true);
    rig.group.updateMatrixWorld(true);
    let valid=true;
    rig.group.traverse(o=>{if(!o.matrixWorld.elements.every(Number.isFinite))valid=false;});
    expect(valid).toBe(true);
  }
  if(rig.support){
    expect(rig.support.position.distanceTo(rig.support.userData.rest)).toBeLessThan(1e-8);
    for(const chain of fingers.get(rig.support)!)for(const joint of chain)
      expect(joint.rotation.x).toBeCloseTo(joint.userData.restPitch);
    expect(rig.mag.position.length()).toBe(0);
  }
});

it('connects shell cycles at the fetch pose and hides the shell when interrupted',()=>{
  const rig=buildWeaponModel('shotgun');
  poseReload(rig,'shotgun','shotgun',1,false,false,true);
  const p=rig.support!.position.clone();
  poseReload(rig,'shotgun','shotgun',0,false,true,true);
  expect(p.distanceTo(rig.support!.position)).toBeLessThan(1e-6);
  poseReload(rig,'shotgun','shotgun',.53,false,true,true);
  expect(rig.shell!.visible).toBe(true);
  poseReload(rig,'shotgun','shotgun',1,false);
  expect(rig.shell!.visible).toBe(false);
});

it('keeps the palm fixed relative to the rocking magazine until seated',()=>{
  const rig=buildWeaponModel('ak');
  const local=(t:number)=>{
    poseReload(rig,'ak','ak47',t,true);
    rig.group.updateMatrixWorld(true);
    return rig.mag.worldToLocal(rig.support!.getWorldPosition(new THREE.Vector3()));
  };
  const start=local(.16);
  for(const t of [.24,.46,.57,.63])expect(start.distanceTo(local(t))).toBeLessThan(1e-6);
});

it('wraps a dedicated fist around the knife, behind the guard and clear of the pommel',()=>{
  const rig=buildWeaponModel('knife');
  const hand=rig.gripHand!;
  const tips=fingers.get(hand)!.map(chain=>chain.at(-1)!.getObjectByName('fingertip')!.getWorldPosition(new THREE.Vector3()));
  expect(tips.every(t=>t.z>-.055&&t.z<.063)).toBe(true);
  for(const [i,t] of tips.slice(0,4).entries()){
    expect(t.x).toBeLessThan(-.022);
    if(i)expect(t.z-tips[i-1].z).toBeCloseTo(.023,4);
  }
  expect(tips[4].y).toBeGreaterThan(.019);
  const rest=hand.getObjectByName('wrist-pivot')!.position;
  expect(Math.hypot(rest.x,rest.y)).toBeGreaterThan(.04);
  const blade=rig.group.getObjectByName('blade') as THREE.Mesh;
  const bounds=new THREE.Box3().setFromObject(blade);
  expect(bounds.min.z).toBeCloseTo(rig.muzzle.position.z);
  expect(bounds.max.z).toBeLessThan(-.065);
  expect(buildWeaponModel('knife','knife',false).group.getObjectByName('palm')).toBeUndefined();
});

it.each(['m9','hammer'])('moves the %s sight with the slide but leaves the barrel fixed',id=>{
  const rig=buildWeaponModel('pistol',id);
  const sight=rig.sight!,before=sight.getWorldPosition(new THREE.Vector3());
  const bore=rig.group.getObjectByName('bore')!;
  const rest=bore.getWorldPosition(new THREE.Vector3());
  rig.slide.position.z=.048;
  expect(sight.getWorldPosition(new THREE.Vector3()).z-before.z).toBeCloseTo(.048);
  expect(bore.getWorldPosition(new THREE.Vector3()).distanceTo(rest)).toBe(0);
});

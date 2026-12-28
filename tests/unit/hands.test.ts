import { expect, it } from 'vitest';
import * as THREE from 'three';
import { buildWeaponModel } from '../../src/entities/WeaponModels';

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

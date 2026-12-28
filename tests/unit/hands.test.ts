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
  expect(countByName(hand, 'joint')).toBe(9); // 2 per finger + 1 thumb joint
  expect(countByName(hand, 'fingertip')).toBe(5);
  expect(countByName(hand, 'palm')).toBe(1);
  expect(countByName(hand, 'thenar')).toBe(1);
  expect(countByName(hand, 'hypothenar')).toBe(1);
});

it('support hand is articulated and shotgun shell is preserved', () => {
  const rig = buildWeaponModel('shotgun');
  expect(rig.support).toBeDefined();
  expect(rig.shell).toBeDefined();
  expect(rig.shell!.visible).toBe(false);
  expect(countByName(rig.support!, 'joint')).toBe(9);
  expect(countByName(rig.support!, 'fingertip')).toBe(5);
  expect(rig.support!.userData.rest).toBeDefined();
});

it('knife uses the grip hand and no support hand', () => {
  const rig = buildWeaponModel('knife');
  expect(rig.support).toBeUndefined();
  expect(rig.mag).toBe(rig.slide);
});

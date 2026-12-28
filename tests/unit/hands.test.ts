import { expect, it } from 'vitest';
import * as THREE from 'three';
import { buildWeaponModel } from '../../src/entities/WeaponModels';

function countByName(root: THREE.Object3D, name: string): number {
  let n = 0;
  root.traverse(o => { if (o.name === name) n++; });
  return n;
}

it('grip hand has 4 three-segment fingers + 2-segment thumb', () => {
  const rig = buildWeaponModel('rifle');
  const hand = rig.group.children.find(c => c.children.some(g => g.name === 'palm'))!;
  expect(countByName(hand, 'finger-0')).toBe(5); // 4 fingers + thumb
  expect(countByName(hand, 'finger-1')).toBe(5);
  expect(countByName(hand, 'finger-2')).toBe(4); // fingers only
  expect(countByName(hand, 'fingertip')).toBe(5);
  expect(countByName(hand, 'knuckle')).toBe(5);
  expect(countByName(hand, 'palm')).toBe(1);
});

it('support hand is articulated and shotgun shell is preserved', () => {
  const rig = buildWeaponModel('shotgun');
  expect(rig.support).toBeDefined();
  expect(rig.shell).toBeDefined();
  expect(rig.shell!.visible).toBe(false);
  expect(countByName(rig.support!, 'finger-2')).toBe(4);
  expect(countByName(rig.support!, 'fingertip')).toBe(5);
  expect(rig.support!.userData.rest).toBeDefined();
});

it('knife uses the grip hand and no support hand', () => {
  const rig = buildWeaponModel('knife');
  expect(rig.support).toBeUndefined();
  expect(rig.mag).toBe(rig.slide);
});

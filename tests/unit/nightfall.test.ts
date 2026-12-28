import { expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { composeWave } from '../../src/systems/Waves';
import { Storm, stormLevel } from '../../src/systems/Storm';
import { Brass } from '../../src/systems/Brass';
import { Player } from '../../src/entities/Player';
import { WeaponSystem, type WeaponEvents } from '../../src/entities/WeaponSystem';
import { CollisionWorld } from '../../src/world/Collision';
import type { InputState } from '../../src/core/Input';
import { WEAPONS } from '../../src/entities/weapons';
import { buildWeaponModel } from '../../src/entities/WeaponModels';

it('keeps ordinary waves mostly shamblers and includes bosses in the same budget', () => {
  for (let wave = 1; wave <= 75; wave++) {
    const count = 6 + 12 * (wave - 1);
    const queue = composeWave(wave, count);
    expect(queue.length).toBe(count);
    const specials = queue.filter(z => z !== 'shambler');
    expect(specials.length).toBeLessThanOrEqual(wave < 3 ? 0 : count * 0.15);
    expect(specials.every(z => ['runner','armored','brute','screamer','boss'].includes(z))).toBe(true);
    expect(queue.includes('boss')).toBe(wave >= 5 && wave % 5 === 0);
  }
});

it('resets nightfall and lamp after a run and freezes during pause', () => {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0);
  scene.background = new THREE.Color();
  const storm = new Storm(scene, new THREE.Camera(), new THREE.DirectionalLight(), new THREE.HemisphereLight(), []);
  expect(stormLevel(1, 0)).toBe(0);
  expect(stormLevel(9, 20)).toBe(1);
  expect(stormLevel(3, 420)).toBe(1);
  storm.toggle();
  storm.update(0.1, 9);
  expect(storm.lamp.intensity).toBeGreaterThan(80);
  const density = scene.fog.density;
  storm.update(0, 9);
  expect(scene.fog.density).toBe(density);
  storm.reset();
  storm.update(0, 0);
  expect(scene.fog.density).toBeLessThan(density);
  expect(storm.lamp.intensity).toBe(0);
});

it('caps casing instances and clears them on restart', () => {
  const scene = new THREE.Scene();
  const brass = new Brass(scene);
  for (let i = 0; i < 100; i++) brass.eject(new THREE.Vector3(0,1,0), new THREE.Vector3(1,1,0));
  for (let i = 0; i < 130; i++) brass.update(1/60);
  const mesh = scene.getObjectByName('brass') as THREE.InstancedMesh;
  expect(mesh.count).toBe(48);
  expect(mesh.instanceMatrix.array[13]).toBeCloseTo(.011,3);
  brass.reset();
  expect(mesh.count).toBe(0);
});

it('places flash anchors at the barrel of every firearm', () => {
  for (const w of Object.values(WEAPONS)) {
    if (w.fireMode !== 'melee') expect(buildWeaponModel(w.model).muzzle.position.z).toBeLessThan(-0.18);
  }
});

it('fires, cancels a reload on switching, then completes a tactical reload', () => {
  const player = new Player(1, 80);
  const collision = new CollisionWorld();
  const onShell = vi.fn();
  const events = new Proxy({onShell}, {get: (target, key) => key === 'onShell' ? target.onShell : () => {}});
  const weapons = new WeaponSystem(events as unknown as WeaponEvents);
  weapons.reset(player, collision, () => []);
  const tick = (frames: number, reload = false, left = false) => {
    for (let i = 0; i < frames; i++) {
      const input = {mouse: {dx:0,dy:0,left,right:false}, pressed:(k:string) => reload && k === 'KeyR'} as InputState;
      weapons.update(1/60, input, player, collision);
    }
  };
  tick(1, false, true);
  expect(onShell).toHaveBeenCalledOnce();
  expect(player.pitch).toBeGreaterThan(0);
  tick(1, true);
  tick(20);
  weapons.switchTo(1);
  tick(20);
  weapons.switchTo(0);
  tick(20);
  expect(weapons.current?.mag).toBe(14);
  tick(1, true);
  tick(Math.ceil(WEAPONS.m9.reloadTime * 0.81 * 60));
  expect(weapons.current?.mag).toBe(15);
  expect(weapons.current?.reserve).toBe(59);
});

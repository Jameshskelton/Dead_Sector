import { expect, it } from 'vitest';
import * as THREE from 'three';
import { Player } from '../../src/entities/Player';
import { WeaponSystem, type WeaponEvents } from '../../src/entities/WeaponSystem';
import { CollisionWorld } from '../../src/world/Collision';
import type { InputState } from '../../src/core/Input';

function setup() {
  const player = new Player(1, 80);
  const collision = new CollisionWorld();
  const events = new Proxy({}, { get: () => () => {} });
  const weapons = new WeaponSystem(events as unknown as WeaponEvents);
  weapons.reset(player, collision, () => []);
  const rig = (weapons as unknown as { rigs: Map<string, { support?: THREE.Group }> }).rigs.get('m9')!;
  const radio = new THREE.Group();
  player.camera.add(radio);
  weapons.setRadioModel(radio);
  const tick = (frames: number, reload = false, left = false) => {
    for (let i = 0; i < frames; i++) {
      const input = { mouse: { dx: 0, dy: 0, left, right: false }, pressed: (k: string) => reload && k === 'KeyR' } as InputState;
      weapons.update(1 / 60, input, player, collision);
    }
  };
  return { player, weapons, rig, radio, tick };
}

it('raised radio is grabbed by the support hand, which leaves the foregrip', () => {
  const { weapons, rig, radio, tick } = setup();
  expect(rig.support).toBeDefined();
  const restX = rig.support!.position.x;
  weapons.radioRaised = true;
  tick(30);
  expect(weapons.radioHeld).toBe(true);
  expect(radio.parent).toBe(rig.support);
  expect(rig.support!.position.x).toBeLessThan(restX - 0.15); // reached left toward the belt
  // Lowering releases the radio back to the camera (waist) pose.
  weapons.radioRaised = false;
  tick(40);
  expect(weapons.radioHeld).toBe(false);
  expect(radio.parent).toBe((weapons as unknown as { playerRef: Player }).playerRef.camera);
});

it('reload is blocked while the radio is raised but firing still works', () => {
  const { weapons, tick } = setup();
  tick(30, false, true); // fire down to a partial magazine
  const spent = weapons.current!.mag;
  expect(spent).toBeLessThan(15);
  weapons.radioRaised = true;
  tick(1, true); // KeyR press while raised
  tick(120);
  expect(weapons.current?.mag).toBe(spent); // untouched: no reload started
  weapons.radioRaised = false;
  tick(1, true);
  tick(150); // let the reload complete
  expect(weapons.current?.mag).toBe(15);
});

it('raising the radio cancels an in-progress reload without finishing it', () => {
  const { weapons, tick } = setup();
  tick(30, false, true);
  const spent = weapons.current!.mag;
  tick(1, true);
  tick(10); // reload in progress
  weapons.radioRaised = true;
  weapons.cancelReload();
  tick(120);
  expect(weapons.current?.mag).toBe(spent);
});

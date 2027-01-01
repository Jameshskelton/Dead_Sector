import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildMap } from '../../src/world/MapBuilder';
import { OUTPOST_13 } from '../../src/world/MapData';

// Headless node env has no document; stub canvas creation so Textures can run.
const fakeCtx = new Proxy({}, {
  get: () => () => ({}),
  set: () => true,
});
(globalThis as unknown as Record<string, unknown>).document = {
  createElement: () => ({ width: 0, height: 0, getContext: () => fakeCtx }),
};

describe('map props', () => {
  it('every prop group is attached to the scene', () => {
    const scene = new THREE.Scene();
    buildMap(scene);
    const positions = new Set<string>();
    scene.traverse((o) => {
      if (o.type === 'Group') positions.add(`${Math.round(o.position.x)},${Math.round(o.position.z)}`);
    });
    for (const p of OUTPOST_13.props) {
      expect(positions.has(`${Math.round(p.x)},${Math.round(p.z)}`), `prop ${p.type} at ${p.x},${p.z}`).toBe(true);
    }
  });

  it('prop colliders match mesh half-extents (no padded circles)', () => {
    const built = buildMap(new THREE.Scene());
    const find = (x: number, z: number) => built.propColliders.find((c) => c.x === x && c.z === z);
    // Jeep at (6,7): 1.8 x 3.4 mesh -> hx 0.9, hz 1.7
    const jeep = find(6, 7);
    expect(jeep).toBeDefined();
    expect(jeep!.hx).toBe(0.9);
    expect(jeep!.hz).toBe(1.7);
    // Crate at (-20,-6): 0.9 cube -> hx 0.45 (was a 1.6 m padded circle)
    const crate = find(-20, -6);
    expect(crate!.hx).toBe(0.45);
    expect(crate!.hz).toBe(0.45);
    // Sandbags at (8,9): wide but shallow -> hz 0.3 (was a 3 m deep box)
    const bags = find(8, 9);
    expect(bags!.hx).toBe(1.45);
    expect(bags!.hz).toBe(0.3);
    // Truck at (-7,5) rotated 90 degrees: extents rotate with rot
    const truck = find(-7, 5);
    expect(truck!.hx).toBe(1.1);
    expect(truck!.hz).toBe(2.7);
    expect(truck!.rot).toBe(Math.PI / 2);
  });

  it('keeps station footprints out of the fixed scenery until the layout is rolled',()=>{
    const built=buildMap(new THREE.Scene());
    expect(built.propColliders).toHaveLength(OUTPOST_13.props.length);
    for(const station of OUTPOST_13.stations){
      expect(built.stationGroups.has(station.id),station.id).toBe(true);
      const group=built.stationGroups.get(station.id)!;
      expect(built.propColliders.some(c=>c.x===group.position.x && c.z===group.position.z),station.id).toBe(false);
    }
  });
});

it('keeps skyline and incident detail inside their instance buffers',()=>{
  const scene=new THREE.Scene();
  buildMap(scene);
  for(const name of ['Outpost / static detail','Outpost / skyline lights']){
    const batch=scene.getObjectByName(name) as THREE.InstancedMesh;
    expect(batch.count).toBeGreaterThan(50);
    expect(batch.count).toBeLessThanOrEqual(batch.instanceMatrix.count);
  }
});

it('keeps surface marks in a single finite atlas batch and static instances within capacity',()=>{
  const scene=new THREE.Scene();
  buildMap(scene);
  const sheet=scene.getObjectByName('Quarantine / surface history') as THREE.Mesh;
  const {uv,position,normal}=sheet.geometry.attributes;
  expect(uv.count).toBe(position.count);
  expect(normal.count).toBe(position.count);
  expect(position.array.every(Number.isFinite)).toBe(true);
  expect(uv.array.every(n=>n>0&&n<1)).toBe(true);
  for(const name of ['Outpost / storm litter','Outpost / bare trees']){
    const mesh=scene.getObjectByName(name) as THREE.InstancedMesh;
    expect(mesh.count).toBe(mesh.instanceMatrix.count);
    expect(mesh.instanceMatrix.array.every(Number.isFinite)).toBe(true);
  }
});

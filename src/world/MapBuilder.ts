import { buildExpansion } from './Expansion';
import * as THREE from 'three';
import { OUTPOST_13, type MapData, type PropDef, type StationDef } from './MapData';
import * as TX from './Textures';

export interface FlickerLight {
  light: THREE.PointLight;
  phase: number;
  speed: number;
  baseIntensity: number;
  min: number;
}

export interface BuiltMap {
  panels: Map<string,THREE.Group>;
  scene: THREE.Scene;
  expansion: ReturnType<typeof buildExpansion>;
  roofs: [number, number, number, number][];
  flickerLights: FlickerLight[];
  doorMeshes: Map<string, THREE.Group>;
  barricadeMeshes: Map<string, THREE.Group>;
  stationGroups: Map<string, THREE.Group>;
  propColliders: Array<{ x: number; z: number; hx: number; hz: number; rot: number; top?: number; barrel?: THREE.Group; cover?: THREE.Group }>;
}

const sharedGeo = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 8),
  sphere: new THREE.SphereGeometry(1, 8, 6),
};

function materialFor(mat: string): THREE.Material {
  switch (mat) {
    case 'concrete': return new THREE.MeshLambertMaterial({ map: TX.concreteTexture(0.6) });
    case 'brick': return new THREE.MeshLambertMaterial({ map: TX.brickTexture() });
    case 'metal': return new THREE.MeshLambertMaterial({ map: TX.metalPanelTexture([74, 82, 74]) });
    case 'bunker': return new THREE.MeshLambertMaterial({ map: TX.metalPanelTexture([92, 96, 90]) });
    default: return new THREE.MeshLambertMaterial({ color: 0x888888 });
  }
}

function addBox(parent: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number): THREE.Mesh {
  const m = new THREE.Mesh(sharedGeo.box, mat);
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function buildTruck(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color: 0x4a5240 });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x222522 });
  addBox(g, bodyMat, 0, 0.9, 0, 2.2, 1.1, 5.4); // body
  addBox(g, bodyMat, 0, 1.7, 2.2, 2.0, 0.7, 1.6); // cab
  addBox(g, darkMat, 0, 2.35, 2.2, 1.8, 0.5, 1.4); // cab top
  for (const [wx, wz] of [[-1.1, 1.8], [1.1, 1.8], [-1.1, -1.6], [1.1, -1.6]]) {
    const wheel = new THREE.Mesh(sharedGeo.cyl, darkMat);
    wheel.position.set(wx, 0.45, wz);
    wheel.rotation.z = Math.PI / 2;
    wheel.scale.set(0.45, 0.3, 0.45);
    g.add(wheel);
  }
  // cargo canvas
  addBox(g, new THREE.MeshLambertMaterial({ color: 0x5c6152 }), 0, 2.05, -1.2, 2.1, 1.1, 3.2);
  return g;
}

function buildJeep(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color: 0x555c46 });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x1e211e });
  addBox(g, bodyMat, 0, 0.75, 0, 1.8, 0.8, 3.4);
  addBox(g, bodyMat, 0, 1.35, 0.9, 1.6, 0.5, 1.2);
  addBox(g, darkMat, 0, 1.75, 0.9, 1.5, 0.35, 1.0); // open top frame
  for (const [wx, wz] of [[-0.9, 1.2], [0.9, 1.2], [-0.9, -1.2], [0.9, -1.2]]) {
    const wheel = new THREE.Mesh(sharedGeo.cyl, darkMat);
    wheel.position.set(wx, 0.4, wz);
    wheel.rotation.z = Math.PI / 2;
    wheel.scale.set(0.4, 0.28, 0.4);
    g.add(wheel);
  }
  return g;
}

function buildSandbags(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ map: TX.sandbagTexture() });
  const rows = [3, 2, 1];
  rows.forEach((count, row) => {
    for (let i = 0; i < count; i++) {
      const bag = new THREE.Mesh(sharedGeo.box, mat);
      const x = (i - (count - 1) / 2) * 0.95;
      bag.position.set(x, 0.28 + row * 0.5, 0);
      bag.scale.set(0.95, 0.48, 0.55);
      bag.rotation.y = (Math.random() - 0.5) * 0.2;
      bag.castShadow = true;
      g.add(bag);
    }
  });
  return g;
}

function buildCrate(_parent: THREE.Object3D, stacked: boolean): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ map: TX.woodTexture() });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x3a3a2e });
  const positions = stacked ? [[0, 0.45, 0], [0.9, 0.45, 0.1], [0.35, 1.35, 0.05]] : [[0, 0.45, 0]];
  for (const [x, y, z] of positions) {
    addBox(g, mat, x, y, z, 0.9, 0.9, 0.9);
    addBox(g, darkMat, x, y, z, 0.92, 0.08, 0.92);
  }
  return g;
}

function buildBarrel(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: 0x9e2b25 });
  const band = new THREE.MeshLambertMaterial({ color: 0x5a1a16 });
  const barrel = new THREE.Mesh(sharedGeo.cyl, mat);
  barrel.position.y = 0.55;
  barrel.scale.set(0.42, 1.1, 0.42);
  barrel.castShadow = true;
  g.add(barrel);
  const b1 = new THREE.Mesh(sharedGeo.cyl, band);
  b1.position.y = 0.85;
  b1.scale.set(0.44, 0.08, 0.44);
  g.add(b1);
  const b2 = b1.clone();
  b2.position.y = 0.25;
  g.add(b2);
  return g;
}

function buildBed(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.MeshLambertMaterial({ color: 0x4a4a40 });
  const mattress = new THREE.MeshLambertMaterial({ color: 0x6b6a52 });
  addBox(g, frame, 0, 0.3, 0, 2.0, 0.15, 0.9);
  addBox(g, mattress, 0, 0.45, 0, 1.9, 0.2, 0.8);
  addBox(g, new THREE.MeshLambertMaterial({ color: 0x8a8470 }), -0.7, 0.6, 0, 0.5, 0.12, 0.7);
  return g;
}

function buildLocker(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  addBox(g, new THREE.MeshLambertMaterial({ map: TX.metalPanelTexture([60, 68, 60]) }), 0, 1.0, 0, 0.6, 2.0, 0.5);
  addBox(g, new THREE.MeshLambertMaterial({ color: 0x2a2a2a }), 0, 1.0, 0.26, 0.04, 1.8, 0.02);
  return g;
}

function buildTable(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const top = new THREE.MeshLambertMaterial({ color: 0x6e7a6e });
  const leg = new THREE.MeshLambertMaterial({ color: 0x3a3f3a });
  addBox(g, top, 0, 0.85, 0, 1.8, 0.08, 0.9);
  for (const [x, z] of [[-0.8, -0.35], [0.8, -0.35], [-0.8, 0.35], [0.8, 0.35]]) {
    addBox(g, leg, x, 0.42, z, 0.08, 0.84, 0.08);
  }
  // beakers
  addBox(g, new THREE.MeshLambertMaterial({ color: 0x9fd4c8, transparent: true, opacity: 0.7 }), -0.5, 0.98, 0.1, 0.12, 0.2, 0.12);
  addBox(g, new THREE.MeshLambertMaterial({ color: 0xd49f9f, transparent: true, opacity: 0.7 }), 0.4, 0.96, -0.2, 0.1, 0.16, 0.1);
  return g;
}

function buildTank(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const glass = new THREE.MeshStandardMaterial({ color: 0x88ccbb, transparent: true, opacity: 0.35, roughness: 0.2 });
  const frame = new THREE.MeshLambertMaterial({ color: 0x3d4440 });
  const t = new THREE.Mesh(sharedGeo.cyl, glass);
  t.position.y = 1.1;
  t.scale.set(0.55, 2.2, 0.55);
  g.add(t);
  addBox(g, frame, 0, 0.15, 0, 1.4, 0.3, 1.4);
  addBox(g, frame, 0, 2.35, 0, 1.3, 0.15, 1.3);
  // specimen inside
  const specimen = new THREE.Mesh(sharedGeo.sphere, new THREE.MeshLambertMaterial({ color: 0x4a5a3a }));
  specimen.position.y = 1.0;
  specimen.scale.set(0.3, 0.45, 0.3);
  g.add(specimen);
  const glow = new THREE.PointLight(0x66ddff, 3, 4);
  glow.position.y = 1.2;
  g.add(glow);
  return g;
}

function buildTerminal(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  addBox(g, new THREE.MeshLambertMaterial({ color: 0x3a4038 }), 0, 0.5, 0, 0.8, 1.0, 0.4);
  const screen = addBox(g, new THREE.MeshStandardMaterial({ color: 0x0a1a12, emissive: 0x33ff88, emissiveIntensity: 0.5 }), 0, 1.15, 0.1, 0.7, 0.45, 0.05);
  screen.rotation.x = -0.15;
  return g;
}

function buildRack(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: 0x4a4438 });
  addBox(g, mat, 0, 1.2, 0, 2.4, 0.1, 0.5);
  addBox(g, mat, -1.15, 0.6, 0, 0.1, 1.2, 0.5);
  addBox(g, mat, 1.15, 0.6, 0, 0.1, 1.2, 0.5);
  return g;
}

function buildFloodlight(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.MeshLambertMaterial({ color: 0x3a3d38 });
  const head = new THREE.MeshLambertMaterial({ color: 0x555a50 });
  addBox(g, pole, 0, 2.4, 0, 0.15, 4.8, 0.15);
  const lamp = addBox(g, head, 0, 4.7, 0.3, 0.7, 0.35, 0.5);
  lamp.rotation.x = 0.5;
  const bulb = addBox(g, new THREE.MeshStandardMaterial({ color: 0x221a08, emissive: 0xffb02e, emissiveIntensity: 1.2 }), 0, 4.62, 0.42, 0.5, 0.22, 0.1);
  bulb.rotation.x = 0.5;
  return g;
}

function buildTree(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const bark = new THREE.MeshLambertMaterial({ color: 0x3a3228 });
  const trunk = new THREE.Mesh(sharedGeo.cyl, bark);
  trunk.position.y = 2.2;
  trunk.scale.set(0.25, 4.4, 0.25);
  g.add(trunk);
  for (let i = 0; i < 4; i++) {
    const branch = new THREE.Mesh(sharedGeo.cyl, bark);
    const a = Math.random() * Math.PI * 2;
    branch.position.set(Math.cos(a) * 0.9, 2.6 + Math.random() * 1.6, Math.sin(a) * 0.9);
    branch.rotation.set(Math.random() * 0.8 - 0.4, 0, Math.cos(a) * 0.9);
    branch.scale.set(0.08, 1.6 + Math.random(), 0.08);
    g.add(branch);
  }
  return g;
}

function buildDebris(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: 0x555248 });
  for (let i = 0; i < 5; i++) {
    const chunk = addBox(g, mat, (Math.random() - 0.5) * 2, 0.15 + Math.random() * 0.2, (Math.random() - 0.5) * 2, 0.3 + Math.random() * 0.5, 0.2 + Math.random() * 0.3, 0.3 + Math.random() * 0.4);
    chunk.rotation.y = Math.random() * Math.PI;
  }
  return g;
}

function buildFence(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: 0x4a4a4a });
  for (let i = 0; i < 10; i++) {
    addBox(g, mat, -4.5 + i, 0.7, 0, 0.08, 1.4, 0.08);
  }
  addBox(g, mat, 0, 1.3, 0, 9, 0.05, 0.05);
  addBox(g, mat, 0, 0.7, 0, 9, 0.05, 0.05);
  return g;
}

function buildPerkMachine(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.MeshLambertMaterial({ color: 0x2a2f3a });
  const _glass = new THREE.MeshStandardMaterial({ color: 0x88bbff, transparent: true, opacity: 0.35, roughness: 0.2 });
  addBox(g, frame, 0, 1.0, 0, 1.0, 2.0, 0.6);
  addBox(g, frame, 0, 2.05, 0, 1.1, 0.25, 0.65);
  addBox(g, _glass, 0, 1.1, 0.33, 0.86, 1.6, 0.02);
  const glow = addBox(g, new THREE.MeshStandardMaterial({ color: 0x0a1a2a, emissive: 0x4488ff, emissiveIntensity: 1.0 }), 0, 1.1, 0.31, 0.8, 1.5, 0.05);
  glow.name = 'perk-glow';
  const slot = addBox(g, new THREE.MeshStandardMaterial({ color: 0x111, emissive: 0xffb02e, emissiveIntensity: 0.8 }), 0, 0.55, 0.31, 0.6, 0.15, 0.05);
  slot.name = 'perk-slot';
  return g;
}

function buildReforge(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.MeshLambertMaterial({ color: 0x3a2f28 });
  addBox(g, frame, 0, 1.0, 0, 1.6, 2.0, 1.2);
  const glow = addBox(g, new THREE.MeshStandardMaterial({ color: 0x2a1505, emissive: 0xff7722, emissiveIntensity: 1.2 }), 0, 1.2, 0.61, 1.0, 0.9, 0.05);
  glow.name = 'reforge-glow';
  addBox(g, new THREE.MeshStandardMaterial({ color: 0x1a1a1a, emissive: 0x44ffaa, emissiveIntensity: 0.7 }), 0, 1.85, 0.61, 1.2, 0.2, 0.05);
  const light = new THREE.PointLight(0xff7722, 4, 5);
  light.position.set(0, 1.4, 0.9);
  g.add(light);
  return g;
}

function buildMysteryCrate(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const body = addBox(g, new THREE.MeshLambertMaterial({ map: TX.metalPanelTexture([70, 60, 40]) }), 0, 0.45, 0, 1.2, 0.9, 0.8);
  const glow = addBox(g, new THREE.MeshStandardMaterial({ color: 0x2a1a05, emissive: 0xffcc33, emissiveIntensity: 1.1 }), 0, 0.92, 0, 0.9, 0.06, 0.6);
  glow.name = 'crate-glow';
  body.castShadow = true;
  return g;
}

function buildWallBuy(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const plate = addBox(g, new THREE.MeshStandardMaterial({ color: 0x1a1a14, emissive: 0xffb02e, emissiveIntensity: 0.5 }), 0, 1.4, 0, 1.4, 0.9, 0.08);
  plate.name = 'buy-glow';
  const gun = new THREE.Group();
  const gunMat = new THREE.MeshLambertMaterial({ color: 0x33352e });
  addBox(gun, gunMat, 0, 0, 0, 0.9, 0.12, 0.06);
  addBox(gun, gunMat, -0.25, -0.1, 0, 0.12, 0.22, 0.05);
  gun.position.set(0, 1.4, 0.1);
  g.add(gun);
  return g;
}

function buildAmmoPack(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const body = addBox(g, new THREE.MeshStandardMaterial({ color: 0x22281e, emissive: 0x88aa44, emissiveIntensity: 0.6 }), 0, 1.3, 0, 0.7, 0.6, 0.15);
  body.name = 'ammo-glow';
  addBox(g, new THREE.MeshLambertMaterial({ color: 0x2e332a }), 0, 0.7, 0, 0.75, 0.5, 0.2);
  return g;
}

function buildStation(s: StationDef, parent: THREE.Object3D): THREE.Group {
  switch (s.type) {
    case 'perk': return buildPerkMachine(parent);
    case 'reforge': return buildReforge(parent);
    case 'crate': return buildMysteryCrate(parent);
    case 'wallbuy': return buildWallBuy(parent);
    case 'ammo': return buildAmmoPack(parent);
    default: return new THREE.Group();
  }
}

function buildProp(p: PropDef, parent: THREE.Object3D): { group: THREE.Group; hx: number; hz: number } | null {
  let group: THREE.Group | undefined;
  // Half-extents matching the actual mesh footprint (not a padded circle).
  let hx = 0.45;
  let hz = 0.45;
  switch (p.type) {
    case 'truck': group = buildTruck(parent); hx = 1.1; hz = 2.7; break;
    case 'jeep': group = buildJeep(parent); hx = 0.9; hz = 1.7; break;
    case 'sandbags': group = buildSandbags(parent); hx = 1.45; hz = 0.3; break;
    case 'crate': group = buildCrate(parent, false); hx = 0.45; hz = 0.45; break;
    case 'crate_stack': group = buildCrate(parent, true); hx = 1.35; hz = 0.55; break;
    case 'barrel': group = buildBarrel(parent); hx = 0.42; hz = 0.42; break;
    case 'bed': group = buildBed(parent); hx = 1.0; hz = 0.45; break;
    case 'locker': group = buildLocker(parent); hx = 0.3; hz = 0.25; break;
    case 'table': group = buildTable(parent); hx = 0.9; hz = 0.45; break;
    case 'tank': group = buildTank(parent); hx = 0.7; hz = 0.7; break;
    case 'terminal': group = buildTerminal(parent); hx = 0.4; hz = 0.2; break;
    case 'rack': group = buildRack(parent); hx = 1.2; hz = 0.25; break;
    case 'floodlight': group = buildFloodlight(parent); hx = 0.15; hz = 0.15; break;
    case 'tree': group = buildTree(parent); hx = 0.25; hz = 0.25; break;
    case 'debris': group = buildDebris(parent); hx = 1.2; hz = 1.2; break;
    case 'fence': group = buildFence(parent); hx = 4.5; hz = 0.1; break;
  }
  if (!group) return null;
  group.position.set(p.x, 0, p.z);
  group.rotation.y = p.rot ?? 0;
  parent.add(group);
  return { group, hx, hz };
}

export function buildMap(scene: THREE.Scene, data: MapData = OUTPOST_13): BuiltMap {
  const flickerLights: FlickerLight[] = [];
  const doorMeshes = new Map<string, THREE.Group>();
  const barricadeMeshes = new Map<string, THREE.Group>();
  const stationGroups = new Map<string, THREE.Group>();
  const propColliders: Array<{ x: number; z: number; hx: number; hz: number; rot: number; top?: number; barrel?: THREE.Group; cover?: THREE.Group }> = [];

  // Ground: asphalt base + courtyard slab
  const expansion = buildExpansion(scene);
  const court = new THREE.Mesh(new THREE.PlaneGeometry(25, 21), new THREE.MeshLambertMaterial({ map: TX.concreteTexture(0.7) }));
  court.rotation.x = -Math.PI / 2;
  court.position.set(0, 0.005, 0);
  court.receiveShadow = true;
  scene.add(court);

  // Interior floors
  const floors: Array<[number, number, number, number, THREE.Material]> = [
    [18, -34, 37, -13, new THREE.MeshLambertMaterial({ map: TX.floorTileTexture() })],
    [-14, -30, 14, -12, new THREE.MeshLambertMaterial({ map: TX.floorTileTexture() })],
    [-38, -8, -16, 8, new THREE.MeshLambertMaterial({ map: TX.concreteTexture(0.4) })],
    [16, -8, 38, 8, new THREE.MeshLambertMaterial({ map: TX.floorTileTexture() })],
    [-14, 12.5, 14, 30, new THREE.MeshLambertMaterial({ map: TX.concreteTexture(0.3) })],
    [-34, 14, -20, 22, new THREE.MeshLambertMaterial({ map: TX.concreteTexture(0.3) })],
  ];
  const ceiling = new THREE.MeshLambertMaterial({color: 0x495360});
  const roofs = floors.map(([x1,z1,x2,z2]): [number,number,number,number] => [x1,z1,x2,z2]);
  for (const [x1, z1, x2, z2, mat] of floors) {
    addBox(scene, ceiling, (x1+x2)/2, 3.66, (z1+z2)/2, x2-x1, 0.14, z2-z1);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), mat);
    f.rotation.x = -Math.PI / 2;
    f.position.set((x1 + x2) / 2, 0.01, (z1 + z2) / 2);
    f.receiveShadow = true;
    scene.add(f);
  }

  // Walls
  const panels = new Map<string,THREE.Group>();
  const hazard = new THREE.MeshBasicMaterial({color:0xffb538});
  const sheeting = materialFor('metal');
  for (const w of data.walls) {
    if (!w.breach) continue;
    const panel = new THREE.Group();
    panel.position.set(w.x,0,w.z);
    addBox(panel,sheeting,0,w.h/2,0,w.w,w.h,w.d);
    for(const side of [-1,1]) {
      for(const tilt of [-1,1]) {
        const beam=addBox(panel,hazard,side*(w.w/2+0.025),w.h/2,0,0.05,2.65,0.12);
        beam.rotation.x=tilt*0.75;
      }
    }
    scene.add(panel);
    panels.set(w.breach,panel);
  }
  // One draw call per surface, including the stepped retaining walls.
  for (const kind of new Set(data.walls.map(w => w.mat))) {
    const walls = data.walls.filter(w => !w.breach && w.mat === kind);
    const batch = new THREE.InstancedMesh(sharedGeo.box, materialFor(kind), walls.length);
    walls.forEach((w,i) => batch.setMatrixAt(i, new THREE.Matrix4()
      .makeScale(w.w,w.h,w.d).setPosition(w.x,(w.y ?? 0)+w.h/2,w.z)));
    batch.castShadow = batch.receiveShadow = true;
    scene.add(batch);
  }

  // Doors
  for (const d of data.doors) {
    const g = new THREE.Group();
    const slab = addBox(g, new THREE.MeshStandardMaterial({ color: 0x4a4f58, metalness: 0.6, roughness: 0.5, emissive: 0xffb02e, emissiveIntensity: 0.25 }), 0, d.h / 2, 0, d.w, d.h, d.d);
    slab.name = 'door-slab';
    addBox(g, new THREE.MeshLambertMaterial({ color: 0x22252a }), 0, d.h + 0.15, 0, d.w + 0.3, 0.3, d.d + 0.1);
    const light = new THREE.PointLight(0xffb02e, 2, 4);
    light.position.set(0, d.h + 0.3, 0);
    g.add(light);
    g.position.set(d.x, 0, d.z);
    scene.add(g);
    doorMeshes.set(d.id, g);
  }

  // Barricades: plank boards across window gaps
  for (const b of data.barricades) {
    const g = new THREE.Group();
    const woodMat = new THREE.MeshLambertMaterial({ map: TX.woodTexture() });
    const plankCount = 5;
    for (let i = 0; i < plankCount; i++) {
      const plank = addBox(g, woodMat, 0, 0.35 + i * 0.24, 0, b.width, 0.16, 0.12);
      plank.rotation.z = (Math.random() - 0.5) * 0.12;
      if (b.axis === 'z') {
        plank.rotation.y = Math.PI / 2;
      }
    }
    // cross braces
    const brace = addBox(g, woodMat, 0, 0.75, 0, 0.12, 1.3, 0.1);
    brace.rotation.z = 0.6;
    if (b.axis === 'z') brace.rotation.y = Math.PI / 2;
    g.position.set(b.x, 0, b.z);
    scene.add(g);
    barricadeMeshes.set(b.id, g);
  }

  // Props
  for (const p of data.props) {
    const built = buildProp(p, scene);
    if (built) propColliders.push({
      x: p.x, z: p.z, hx: built.hx, hz: built.hz, rot: p.rot ?? 0,
      top: new THREE.Box3().setFromObject(built.group).max.y,
      cover: ['crate','crate_stack','sandbags'].includes(p.type) ? built.group : undefined,
      barrel: p.type === 'barrel' ? built.group : undefined,
    });
  }

  // Stations
  for (const s of data.stations) {
    const group = buildStation(s, scene);
    group.position.set(s.x, 0, s.z);
    group.rotation.y = s.rot;
    scene.add(group);
    stationGroups.set(s.id, group);
    // Ground-based machines block movement; floating displays (ammo pack,
    // wall-buy plate) must not — they hang above ground level.
    if (s.type === 'ammo' || s.type === 'wallbuy') continue;
    const fp = s.type === 'reforge' ? { hx: 0.8, hz: 0.6 } : s.type === 'crate' ? { hx: 0.6, hz: 0.4 } : { hx: 0.5, hz: 0.3 };
    propColliders.push({ x: s.x, z: s.z, hx: fp.hx, hz: fp.hz, rot: s.rot });
  }

  // Lights
  for (const l of data.lights) {
    const light = new THREE.PointLight(l.color, l.intensity, l.range);
    light.position.set(l.x, l.y, l.z);
    scene.add(light);
    const lens = new THREE.MeshBasicMaterial({ color: l.color });
    addBox(scene, lens, l.x, l.y + 0.12, l.z, 0.74, 0.09, 0.18).castShadow = false;
    if (l.y < 3.6) addBox(scene, ceiling, l.x, l.y + 0.29, l.z, 0.86, 0.27, 0.25);
    else {
      const pole = new THREE.Mesh(sharedGeo.cyl, ceiling);
      pole.scale.set(0.065, l.y + 0.12, 0.065);
      pole.position.set(l.x, pole.scale.y / 2, l.z);
      scene.add(pole);
    }
    light.userData.lens = lens;
    {
      flickerLights.push({
        light,
        phase: Math.random() * Math.PI * 2,
        speed: l.flicker ? 6 + Math.random() * 6 : 0,
        baseIntensity: l.intensity,
        min: l.flicker ? l.intensity * 0.25 : l.intensity,
      });
    }
  }

  // Landmarks: radio tower + water tower
  const towerMat = new THREE.MeshLambertMaterial({ color: 0x4a4a52 });
  const rt = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(sharedGeo.box, towerMat);
    seg.position.set(0, 1 + i * 2.4, 0);
    seg.scale.set(0.5 - i * 0.06, 2.4, 0.5 - i * 0.06);
    rt.add(seg);
  }
  const beacon = new THREE.Mesh(sharedGeo.sphere, new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2222, emissiveIntensity: 1.5 }));
  beacon.position.set(0, 15.5, 0);
  beacon.scale.setScalar(0.35);
  beacon.name = 'beacon';
  rt.add(beacon);
  rt.position.set(40, 0, -32);
  scene.add(rt);

  const wt = new THREE.Group();
  const tank = new THREE.Mesh(sharedGeo.cyl, towerMat);
  tank.position.y = 6;
  tank.scale.set(3, 2.5, 3);
  wt.add(tank);
  for (let i = 0; i < 4; i++) {
    const leg = new THREE.Mesh(sharedGeo.box, towerMat);
    const a = (i / 4) * Math.PI * 2;
    leg.position.set(Math.cos(a) * 2.2, 2.4, Math.sin(a) * 2.2);
    leg.scale.set(0.3, 4.8, 0.3);
    wt.add(leg);
  }
  wt.position.set(-40, 0, 32);
  scene.add(wt);

  // Sky/fog
  scene.background = new THREE.Color(0x0a0d12);
  scene.fog = new THREE.FogExp2(0x0a0d12, 0.022);

  return { scene, panels, expansion, roofs, flickerLights, doorMeshes, barricadeMeshes, stationGroups, propColliders };
}

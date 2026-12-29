import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { floorAt } from '../world/Elevation';
import type { CollisionWorld, DynamicBox } from '../world/Collision';
import { BARRICADE_COST, type NavigationGrid } from './Navigation';

export type PropMaterial = 'glass' | 'metal' | 'plastic' | 'wood' | 'rubber';
export type PropKind =
  | 'chair' | 'hospital_bed' | 'wheelchair' | 'filing_cabinet' | 'desk'
  | 'metal_cabinet' | 'exam_table' | 'crate' | 'trash_can' | 'bottle'
  | 'lamp' | 'equipment' | 'trolley';

export interface PropKindDef {
  label: string;
  hx: number; hz: number; height: number;
  weight: number;          // kg — drives push speed and zombie push
  friction: number;        // velocity decay per second
  hp: number;              // durability
  material: PropMaterial;
  breakable: boolean;
  pushResistance: number;  // 0..1, higher = harder to shove
  carryable: boolean;
  throwable: boolean;
  toppleThreshold: number; // shove speed (m/s) that overturns it
  barricade: 'none' | 'cost' | 'solid'; // nav treatment when upright
  sound: string;           // Perception sound category for scraping / breaking
}

export const PROP_KINDS: Record<PropKind, PropKindDef> = {
  chair:          { label: 'office chair',    hx: .30, hz: .30, height: .95, weight: 6,  friction: 3.2, hp: 26, material: 'plastic', breakable: true,  pushResistance: .08, carryable: false, throwable: false, toppleThreshold: 1.1, barricade: 'cost',  sound: 'metal' },
  hospital_bed:   { label: 'hospital bed',    hx: .55, hz: 1.05, height: .95, weight: 82, friction: 1.6, hp: 130, material: 'metal',   breakable: false, pushResistance: .85, carryable: false, throwable: false, toppleThreshold: 2.6, barricade: 'solid', sound: 'metal' },
  wheelchair:     { label: 'wheelchair',      hx: .34, hz: .55, height: .85, weight: 18, friction: 2.6, hp: 34, material: 'metal',   breakable: true,  pushResistance: .22, carryable: false, throwable: false, toppleThreshold: 0.9, barricade: 'cost',  sound: 'metal' },
  filing_cabinet: { label: 'filing cabinet',  hx: .42, hz: .45, height: 1.3, weight: 62, friction: 1.8, hp: 120, material: 'metal',   breakable: false, pushResistance: .78, carryable: false, throwable: false, toppleThreshold: 2.8, barricade: 'solid', sound: 'metal' },
  desk:           { label: 'wooden desk',     hx: .75, hz: .38, height: .78, weight: 34, friction: 2.2, hp: 55, material: 'wood',    breakable: true,  pushResistance: .42, carryable: false, throwable: false, toppleThreshold: 1.5, barricade: 'cost',  sound: 'door' },
  metal_cabinet:  { label: 'metal cabinet',   hx: .5,  hz: .5,  height: 1.9, weight: 92, friction: 1.5, hp: 160, material: 'metal',   breakable: false, pushResistance: .92, carryable: false, throwable: false, toppleThreshold: 3.2, barricade: 'solid', sound: 'metal' },
  exam_table:     { label: 'examination table', hx: .5, hz: 1.0, height: .9, weight: 68, friction: 1.7, hp: 110, material: 'metal',   breakable: false, pushResistance: .82, carryable: false, throwable: false, toppleThreshold: 2.7, barricade: 'solid', sound: 'metal' },
  crate:          { label: 'storage crate',   hx: .42, hz: .42, height: .85, weight: 13, friction: 2.8, hp: 40, material: 'wood',    breakable: true,  pushResistance: .18, carryable: true,  throwable: false, toppleThreshold: 1.3, barricade: 'cost',  sound: 'door' },
  trash_can:      { label: 'trash can',       hx: .27, hz: .27, height: .62, weight: 5,  friction: 2.4, hp: 22, material: 'metal',   breakable: true,  pushResistance: .06, carryable: true,  throwable: true,  toppleThreshold: 0.8, barricade: 'none',  sound: 'metal' },
  bottle:         { label: 'bottle',          hx: .07, hz: .07, height: .26, weight: 0.8, friction: 3.0, hp: 3,  material: 'glass',   breakable: true,  pushResistance: .01, carryable: true,  throwable: true,  toppleThreshold: 0.4, barricade: 'none',  sound: 'radio' },
  lamp:           { label: 'portable lamp',   hx: .14, hz: .14, height: .55, weight: 3,  friction: 2.6, hp: 14, material: 'plastic', breakable: true,  pushResistance: .05, carryable: true,  throwable: true,  toppleThreshold: 0.7, barricade: 'none',  sound: 'radio' },
  equipment:      { label: 'small equipment', hx: .18, hz: .12, height: .14, weight: 4,  friction: 3.0, hp: 12, material: 'plastic', breakable: true,  pushResistance: .04, carryable: true,  throwable: true,  toppleThreshold: 0.5, barricade: 'none',  sound: 'radio' },
  trolley:        { label: 'medical trolley', hx: .35, hz: .7,  height: .9,  weight: 42, friction: 2.0, hp: 80, material: 'metal',   breakable: false, pushResistance: .55, carryable: false, throwable: false, toppleThreshold: 1.9, barricade: 'solid', sound: 'metal' },
};

export const MAX_PROPS = 40;
export const MAX_ACTIVE = 24;      // awake physics bodies
export const PHYSICS_RANGE = 30;   // beyond this, props sleep
const CARRY_POS = new THREE.Vector3(0.24, -0.2, -0.42);

export interface PropHost {
  onImpact(pos: THREE.Vector3, material: PropMaterial, speed: number, propId: string): void;
  onBreak(id: string, kind: PropKind, pos: THREE.Vector3): void;
  onNavDirty(): void;
}

export interface PropActor { x: number; z: number; yaw: number; }

export interface PropUpdate {
  px: number; pz: number; py: number; pyaw: number;
  /** player horizontal velocity (m/s) */
  pvx: number; pvz: number;
  actors: PropActor[];
  camera: THREE.PerspectiveCamera | null;
  /** hold F to drag the nearest pushable prop behind you */
  pulling: boolean;
  reducedMotion: boolean;
}

export interface PropSnapshot { id: string; kind: PropKind; x: number; z: number; yaw: number; hp: number; toppled: boolean; alive: boolean; }

export class PhysicalProp {
  readonly id: string;
  readonly kind: PropKind;
  readonly def: PropKindDef;
  mesh = new THREE.Group();
  readonly box: DynamicBox;
  x: number; z: number; y: number; yaw: number;
  vx = 0; vz = 0;
  hp: number;
  state: 'awake' | 'sleeping' | 'carried' | 'thrown' | 'toppled' | 'destroyed' = 'sleeping';
  toppled = false;
  alive = true;
  sleepTimer = 0;
  scrapeTimer = 0;
  throwVel = new THREE.Vector3();
  light?: THREE.PointLight;

  constructor(id: string, kind: PropKind, x: number, z: number, yaw: number, box: DynamicBox, light?: THREE.PointLight) {
    this.id = id; this.kind = kind; this.def = PROP_KINDS[kind];
    this.x = x; this.z = z; this.y = floorAt(x, z); this.yaw = yaw;
    this.box = box; this.hp = this.def.hp; this.light = light;
  }

  get speed(): number { return Math.hypot(this.vx, this.vz); }
  get maxHp(): number { return this.def.hp; }
  get radius(): number { return Math.max(this.def.hx, this.def.hz) * 0.78; }

  syncBox(): void {
    const h = this.toppled ? 0.32 : this.def.height;
    Object.assign(this.box, {
      minX: this.x - this.def.hx, maxX: this.x + this.def.hx,
      minZ: this.z - this.def.hz, maxZ: this.z + this.def.hz,
      minY: this.y, maxY: this.y + h, active: this.alive && this.state !== 'carried' && this.state !== 'thrown',
    });
  }

  applyPose(): void {
    this.mesh.position.set(this.x, this.y, this.z);
    this.mesh.rotation.set(0, this.yaw, 0);
    if (this.toppled) {
      // Overturned: roll the furniture onto its side.
      this.mesh.rotation.x = Math.PI / 2 - 0.06;
      this.mesh.position.y = this.y + this.def.hz;
      this.mesh.position.z -= this.def.height * .5;
    }
  }
}

const mat = (c: number, o: THREE.MeshLambertMaterialParameters = {}) =>
  new THREE.MeshLambertMaterial({ color: c, ...o });

// Batch rigid opaque parts once. Clones share buffers across deployments.
// Leave glass, working lamps and emissive displays on their own materials.
export function bakeHardware(group: THREE.Group): void {
  const parts: THREE.BufferGeometry[] = [];
  for (const child of [...group.children]) {
    if (!(child instanceof THREE.Mesh) || child.name) continue;
    const material = child.material;
    if (!(material instanceof THREE.MeshLambertMaterial) || material.transparent ||
        material.emissive.getHex() || material.side !== THREE.FrontSide) continue;
    child.updateMatrix();
    const geo = child.geometry.clone().applyMatrix4(child.matrix);
    const pos = geo.getAttribute('position'), normal = geo.getAttribute('normal');
    const colors = new Float32Array(pos.count*3);
    for(let i=0; i<pos.count; i++){
      const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i);
      const dust = .76 + .18*Math.min(1,y) + .12*normal.getY(i) + .07*Math.sin(43*x+27*y+59*z);
      material.color.toArray(colors,i*3);
      for(let c=0;c<3;c++)colors[3*i+c]*=dust;
    }
    geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
    parts.push(geo);
    group.remove(child);
  }
  if (!parts.length) return;
  const mesh = new THREE.Mesh(mergeGeometries(parts),new THREE.MeshLambertMaterial({vertexColors:true}));
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}

function buildPropMesh(kind: PropKind): { group: THREE.Group; light?: THREE.PointLight } {
  const g = new THREE.Group();
  const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z); mesh.castShadow = true; g.add(mesh); return mesh;
  };
  const cyl = (rt: number, rb: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 10), m);
    mesh.position.set(x, y, z); mesh.castShadow = true; g.add(mesh); return mesh;
  };
  const wood = mat(0x8a6b4a), darkWood = mat(0x5d4630), steel = mat(0x7d868c),
    grey = mat(0x6b7276), green = mat(0x4f6a52), red = mat(0x9c3a2e),
    enamel = mat(0xd8d2c2), plastic = mat(0x3e4a44), glass = mat(0x9fc4c9, { transparent: true, opacity: .55 });
  const rubber=mat(0x242321), brass=mat(0xb49460);
  const caster=(x:number,z:number)=>{
    cyl(.058,.058,.04,rubber,x,.058,z).rotation.z=Math.PI/2;
    box(.024,.105,.03,steel,x,.12,z);
  };
  switch (kind) {
    case 'chair': {
      box(.42, .06, .42, plastic, 0, .46, 0);
      box(.42,.29,.055,plastic,0,.8,.19).rotation.x=.11;
      for(const x of [-.16,.16])cyl(.018,.018,.4,steel,x,.63,.17);
      box(.38,.035,.38,green,0,.505,0);
      for (const [sx, sz] of [[-.17, -.17], [.17, -.17], [-.17, .17], [.17, .17]])
        cyl(.02, .02, .46, steel, sx, .23, sz);
      break;
    }
    case 'hospital_bed': case 'exam_table': {
      box(.9, .1, 2.0, kind === 'hospital_bed' ? enamel : steel, 0, .72, 0);
      box(.9, .08, .5, kind === 'hospital_bed' ? mat(0xb9bdb2) : enamel, 0, .8, -.75);
      for (const [sx, sz] of [[-.38, -.9], [.38, -.9], [-.38, .9], [.38, .9]])
        { cyl(.03,.03,.58,steel,sx,.43,sz); caster(sx,sz); }
      box(.85,.095,1.38,kind==='hospital_bed'?mat(0xb0aea1):plastic,0,.807,.22);
      for(const z of [-.94,.94]){
        for(const x of [-.4,.4])box(.034,.38,.035,steel,x,.92,z);
        box(.84,.044,.045,steel,0,1.11,z);
        box(.72,.13,.023,enamel,0,.98,z);
        box(.21,.055,.026,red,-.19,1,z);
      }
      for(const x of [-.38,.38])box(.035,.055,1.8,grey,x,.32,0);
      break;
    }
    case 'wheelchair': {
      box(.55, .07, .45, red, 0, .45, 0);
      box(.55, .55, .05, red, 0, .78, .2);
      for (const sx of [-.28, .28]) {
        const rim=new THREE.Mesh(new THREE.TorusGeometry(.263,.022,5,16),rubber);
        rim.rotation.y=Math.PI/2; rim.position.set(sx,.285,.08); g.add(rim);
        for(let k=0;k<6;k++)box(.011,.51,.009,steel,sx,.285,.08).rotation.x=k*Math.PI/6;
        cyl(.043,.043,.065,steel,sx,.285,.08).rotation.z=Math.PI/2;
        box(.026,.85,.03,steel,sx,.68,.19);
        box(.034,.035,.17,rubber,sx,1.08,.25);
        box(.041,.37,.04,steel,sx,.31,-.18);
        caster(sx,-.18);
        box(.048,.04,.42,plastic,sx,.68,0);
      }
      break;
    }
    case 'filing_cabinet': case 'metal_cabinet': {
      const h = kind === 'filing_cabinet' ? 1.3 : 1.9;
      box(.84, h, .9, kind === 'filing_cabinet' ? grey : steel, 0, h / 2, 0);
      for(let i=0;i<Math.floor(h/.4);i++){
        const y=.25+i*.4, z=i===1?.53:.45;
        box(.785,.37,.18,green,0,y,z-.07);
        box(.21,.072,.025,brass,0,y+.084,z+.03);
        box(.173,.045,.026,enamel,0,y+.084,z+.032);
        box(.24,.042,.064,rubber,0,y-.034,z+.044);
      }
      break;
    }
    case 'desk': {
      box(1.5, .06, .76, wood, 0, .74, 0);
      box(.08, .74, .7, darkWood, -.68, .37, 0);
      box(.08, .74, .7, darkWood, .68, .37, 0);
      box(.55,.43,.66,darkWood,-.34,.49,0);
      for(const y of [.39,.59]){
        box(.53,.18,.045,wood,-.34,y,.34);
        box(.18,.024,.056,brass,-.34,y,.38);
      }
      box(.21,.006,.29,enamel,.27,.774,.09).rotation.y=-.28;
      break;
    }
    case 'crate': {
      box(.84, .84, .84, wood, 0, .42, 0);
      for(const x of [-.29,.29])box(.06,.86,.86,darkWood,x,.43,0);
      box(.18,.11,.008,enamel,0,.53,.423);
      break;
    }
    case 'trash_can': {
      cyl(.26, .23, .62, green, 0, .31, 0);
      cyl(.28, .28, .04, green, 0, .64, 0);
      break;
    }
    case 'bottle': {
      cyl(.05, .06, .22, glass, 0, .11, 0);
      cyl(.02, .04, .07, glass, 0, .25, 0);
      break;
    }
    case 'lamp': {
      cyl(.1, .12, .03, grey, 0, .02, 0);
      cyl(.015, .015, .5, grey, 0, .28, 0);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(.13, .12, 12, 1, true), mat(0xe8d9a0, { side: THREE.DoubleSide }));
      shade.position.y = .56; g.add(shade);
      const light = new THREE.PointLight(0xffd9a0, 10, 7, 1.6);
      light.position.y = .52; g.add(light);
      return { group: g, light };
    }
    case 'equipment': {
      box(.36, .14, .24, plastic, 0, .07, 0);
      box(.2, .04, .14, mat(0x88ffcc, { emissive: 0x2a7a55 }), 0, .16, 0);
      break;
    }
    case 'trolley': {
      box(.7, .05, 1.4, enamel, 0, .82, 0);
      box(.7, .35, .3, enamel, 0, .65, .5);
      for (const [sx, sz] of [[-.3, -.6], [.3, -.6], [-.3, .6], [.3, .6]])
        { caster(sx,sz); box(.028,.72,.028,steel,sx,.49,sz); }
      box(.66,.038,1.32,grey,0,.26,0);
      for(const x of [-.33,.33])box(.02,.07,1.38,steel,x,.865,0);
      box(.25,.05,.15,red,.1,.867,-.2);
      break;
    }
  }
  return { group: g };
}

export class PhysicalProps {
  private props: PhysicalProp[] = [];
  private templates = new Map<PropKind,THREE.Group>();
  private plan: Array<{ kind: PropKind; x: number; z: number; yaw?: number }> = [];
  private debris: THREE.InstancedMesh;
  private shards: Array<{ pos: THREE.Vector3; vel: THREE.Vector3; life: number; spin: number }> = [];
  private shardIndex = 0;
  carried: PhysicalProp | null = null;
  /** Set when any prop moved; Game reindexes dynamics once per frame. */
  moved = false;
  private nextId = 0;

  constructor(
    private scene: THREE.Scene,
    private world: CollisionWorld,
    private host: PropHost,
  ) {
    this.debris = new THREE.InstancedMesh(
      new THREE.BoxGeometry(.07, .07, .07),
      new THREE.MeshLambertMaterial({ color: 0xffffff }),
      96,
    );
    this.debris.frustumCulled = false;
    this.debris.count = 0;
    this.scene.add(this.debris);
    for (let i = 0; i < 96; i++) this.shards.push({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, spin: 0 });
  }

  get all(): readonly PhysicalProp[] { return this.props; }

  spawn(kind: PropKind, x: number, z: number, yaw = 0): PhysicalProp | null {
    if (this.props.length >= MAX_PROPS) return null;
    const def = PROP_KINDS[kind];
    const id = 'prop:' + this.nextId++;
    const box: DynamicBox = { id, active: true, minX: x - def.hx, maxX: x + def.hx, minZ: z - def.hz, maxZ: z + def.hz, minY: floorAt(x, z), maxY: floorAt(x, z) + def.height };
    let template = this.templates.get(kind);
    if(!template){
      template = buildPropMesh(kind).group;
      bakeHardware(template);
      this.templates.set(kind,template);
    }
    const group = template.clone();
    const light = group.children.find((obj): obj is THREE.PointLight => obj instanceof THREE.PointLight);
    const prop = new PhysicalProp(id, kind, x, z, yaw, box, light);
    prop.mesh = group;
    this.scene.add(group);
    this.world.addDynamic(box);
    prop.syncBox(); prop.applyPose();
    this.props.push(prop);
    return prop;
  }

  /** Spawn a plan and remember it for reset(). */
  spawnPlan(plan: Array<{ kind: PropKind; x: number; z: number; yaw?: number }>): void {
    this.plan = plan.map(p => ({ ...p }));
    for (const p of plan) this.spawn(p.kind, p.x, p.z, p.yaw ?? 0);
  }

  /** Respawn from the plan, optionally skipping entries the host rejects
   *  (e.g. props that would land on top of a supply case). */
  reset(accept?: (kind: PropKind, x: number, z: number) => boolean): void {
    for (const p of this.props) {
      if (p.mesh.parent) p.mesh.parent.remove(p.mesh);
    }
    this.world.removeDynamics(new Set(this.props.map(p=>p.id)));
    this.props = [];
    this.carried = null;
    this.nextId = 0;
    this.shards.forEach(s => { s.life = 0; });
    this.debris.count = 0;
    for (const p of this.plan) if (!accept || accept(p.kind, p.x, p.z)) this.spawn(p.kind, p.x, p.z, p.yaw ?? 0);
  }

  /** Heavy upright props block navigation; light and toppled ones cost. */
  markNav(nav: NavigationGrid): void {
    for (const p of this.props) {
      if (!p.box.active) continue;
      if (p.toppled || p.def.barricade === 'cost') nav.markCost(p.box, BARRICADE_COST);
      else if (p.def.barricade === 'solid') nav.markSolid(p.box);
    }
  }

  barricadeEntries(): Array<{ id: string; box: DynamicBox; alive: boolean; hp: number; maxHp: number }> {
    return this.props.filter(p => p.box.active && p.def.height > .5);
  }

  /** Nearest interactable prop for prompts and F handling. */
  nearest(px: number, pz: number, pyaw: number): { prop: PhysicalProp; dist: number; action: 'pickup' | 'drag' | 'push'; prompt: string } | null {
    let best: PhysicalProp | null = null; let bestDist = Infinity;
    for (const p of this.props) {
      if (!p.alive || p.state === 'carried' || p.state === 'thrown') continue;
      const dx = p.x - px, dz = p.z - pz;
      const d = Math.hypot(dx, dz);
      if (d >= bestDist || d > 2.1 || -Math.sin(pyaw)*dx - Math.cos(pyaw)*dz < d*.25) continue;
      const y = floorAt(px,pz) + 1.35;
      const dir = new THREE.Vector3(dx, p.y + p.def.height*.55 - y, dz);
      const distance = dir.length();
      if (this.world.raycast({x:px,y,z:pz},dir.normalize(),distance,p.id).normal) continue;
      bestDist = d; best = p;
    }
    if (!best) return null;
    if (best.def.carryable) {
      return { prop: best, dist: bestDist, action: 'pickup', prompt: `[F] PICK UP ${best.def.label.toUpperCase()}` };
    }
    if (!best.toppled && best.def.barricade !== 'none') {
      return { prop: best, dist: bestDist, action: 'drag', prompt: `[F] DRAG ${best.def.label.toUpperCase()}` };
    }
    return { prop: best, dist: bestDist, action: 'push', prompt: `[F] PUSH ${best.def.label.toUpperCase()}` };
  }

  pickUp(prop: PhysicalProp, camera: THREE.PerspectiveCamera | null): boolean {
    if (!prop.def.carryable || !prop.alive || this.carried) return false;
    this.carried = prop;
    prop.toppled = false;
    prop.state = 'carried';
    this.host.onNavDirty();
    prop.vx = prop.vz = 0;
    prop.syncBox();
    if (camera) {
      camera.add(prop.mesh);
      prop.mesh.position.copy(CARRY_POS);
      // Keep the top edge below the reticle, even for a full-size crate.
      prop.mesh.position.y = -.095 - prop.def.height;
      prop.mesh.position.z -= prop.def.hz;
      prop.mesh.position.x += prop.def.hx*.55;
      prop.mesh.rotation.set(0, 0, 0);
    }
    return true;
  }

  drop(camera: THREE.PerspectiveCamera | null, world: CollisionWorld): boolean {
    const prop = this.carried;
    if (!prop || !camera) return false;
    const dir = camera.getWorldDirection(new THREE.Vector3());
    dir.y=0;
    dir.normalize();
    const radius=Math.max(prop.def.hx,prop.def.hz);
    const hit = world.raycast(camera.position,dir,1.1+radius);
    const dist = hit.normal ? hit.dist-radius-.04 : 1.1;
    if(dist<.36+radius)return false;
    const p = camera.position.clone().addScaledVector(dir,dist);
    const spot=world.resolve(p.x,floorAt(p.x,p.z),p.z,radius,prop.def.height,p.x,p.z);
    if(Math.hypot(spot.x-p.x,spot.z-p.z)>.02)return false;
    this.scene.add(prop.mesh);
    prop.x = p.x; prop.z = p.z; prop.y = floorAt(p.x, p.z);
    prop.yaw = Math.atan2(dir.x, dir.z) + Math.PI;
    prop.state = 'awake'; prop.sleepTimer = 0;
    prop.syncBox(); prop.applyPose();
    this.world.reindexDynamics();
    this.host.onNavDirty();
    this.carried = null;
    return true;
  }

  throwProp(camera: THREE.PerspectiveCamera): boolean {
    const prop = this.carried;
    if (!prop || !prop.def.throwable || !camera) return false;
    const dir = camera.getWorldDirection(new THREE.Vector3());
    const start= camera.position.clone();
    start.y-=.25;
    const reach=Math.max(0,this.world.raycast(start,dir,.5).dist-.05);
    prop.throwVel.copy(dir).multiplyScalar(11);
    prop.throwVel.y += 2.4;
    this.scene.add(prop.mesh);
    start.addScaledVector(dir,reach);
    prop.x=start.x; prop.y=start.y; prop.z=start.z;
    prop.state = 'thrown'; prop.sleepTimer = 0;
    this.world.setDynamicActive(prop.id, false); // thrown props fly through their own box
    prop.syncBox();
    this.carried = null;
    return true;
  }

  damage(id: string, dmg: number): boolean {
    const p = this.props.find(x => x.id === id);
    if (!p || !p.alive || p.state === 'carried') return false;
    if (!p.def.breakable) {
      // Heavy furniture scuffs instead of shattering, so no single oversized
      // hit destroys it — but repeated attacks still wear it down, so no
      // barricade is permanent.
      p.hp -= dmg * .25;
      if (p.hp > 0) return false;
    } else {
      p.hp -= dmg;
    }
    p.state = 'awake'; p.sleepTimer = 0;
    if (p.hp <= 0) { this.destroy(p); return true; }
    return false;
  }

  private destroy(p: PhysicalProp): void {
    p.alive = false; p.state = 'destroyed'; p.hp = 0;
    this.scene.remove(p.mesh);
    this.world.setDynamicActive(p.id, false);
    const pos = new THREE.Vector3(p.x, p.y + .4, p.z);
    const tint = p.def.material === 'glass' ? 0xb4d2d6 : p.def.material === 'metal' ? 0x9aa2a8 : p.def.material === 'wood' ? 0xa58a64 : 0x7a8a80;
    this.burst(pos, tint, p.def.material === 'glass' ? 14 : 9);
    this.host.onBreak(p.id, p.kind, pos);
    this.host.onNavDirty();
  }

  topple(p: PhysicalProp, dirX: number, dirZ: number): void {
    if (p.toppled || !p.alive || p.state === 'carried' || p.state === 'thrown') return;
    p.toppled = true;
    p.state = 'toppled';
    p.vx = dirX * .6; p.vz = dirZ * .6;
    p.hp = Math.max(1, p.hp - p.def.hp * .3);
    p.syncBox(); p.applyPose();
    this.host.onImpact(new THREE.Vector3(p.x, p.y + .4, p.z), p.def.material, 1.6, p.id);
    this.host.onNavDirty();
  }

  private burst(pos: THREE.Vector3, tint: number, count: number): void {
    const color = new THREE.Color(tint);
    for (let i = 0; i < count; i++) {
      const idx = this.shardIndex;
      this.shardIndex = (this.shardIndex + 1) % this.shards.length;
      const s = this.shards[idx];
      s.pos.copy(pos);
      s.vel.set((Math.random() - .5) * 3.2, 2 + Math.random() * 2.4, (Math.random() - .5) * 3.2);
      s.life = .55 + Math.random() * .35;
      s.spin = (Math.random() - .5) * 12;
      this.debris.setColorAt(idx, color);
    }
    if (this.debris.instanceColor) this.debris.instanceColor.needsUpdate = true;
  }

  /** Limited evidence for the Echo System: damaged/destroyed props near a death. */
  evidenceNear(x: number, z: number, max = 3): Array<{ x: number; z: number }> {
    return this.props
      .filter(p => !p.alive || p.hp < p.def.hp * .6)
      .filter(p => Math.hypot(p.x - x, p.z - z) < 12)
      .sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))
      .slice(0, max)
      .map(p => ({ x: p.x, z: p.z }));
  }

  snapshot(): PropSnapshot[] {
    return this.props.map(p => ({ id: p.id, kind: p.kind, x: p.x, z: p.z, yaw: p.yaw, hp: p.hp, toppled: p.toppled, alive: p.alive }));
  }

  restore(data: PropSnapshot[] | undefined): void {
    if (!data) return;
    this.carried = null;
    const byId = new Map(this.props.map(p => [p.id, p]));
    for (const d of data) {
      const p = byId.get(d.id);
      if (!p || p.kind !== d.kind) continue;
      p.x = d.x; p.z = d.z; p.y = floorAt(p.x,p.z); p.vx = p.vz = 0; p.yaw = d.yaw; p.hp = d.hp; p.toppled = d.toppled; p.alive = d.alive;
      p.state = p.alive ? (d.toppled ? 'toppled' : 'sleeping') : 'destroyed';
      if (!p.alive) { if (p.mesh.parent) p.mesh.parent.remove(p.mesh); this.world.setDynamicActive(p.id, false); }
      else { if (p.mesh.parent !== this.scene) this.scene.add(p.mesh); p.syncBox(); p.applyPose(); }
    }
    this.world.reindexDynamics();
    this.host.onNavDirty();
  }

  update(dt: number, ctx: PropUpdate): void {
    this.updateShards(dt);
    let awake = 0;
    // Drag only the furniture selected by the interaction prompt.
    if (ctx.pulling && !this.carried) {
      const target = this.nearest(ctx.px,ctx.pz,ctx.pyaw);
      const best = target?.action === 'drag' ? target.prop : null;
      if (best) {
        const d = Math.max(.001, Math.hypot(best.x - ctx.px, best.z - ctx.pz));
        const pull = 1.6 * (1 - best.def.pushResistance * .8);
        best.vx += (ctx.px - best.x) / d * pull * dt * 6;
        best.vz += (ctx.pz - best.z) / d * pull * dt * 6;
        best.state = 'awake';
      }
    }
    for (const p of this.props) {
      if (!p.alive || p.state === 'carried') continue;
      const distPlayer = Math.hypot(p.x - ctx.px, p.z - ctx.pz);
      if (p.state === 'sleeping' && distPlayer > PHYSICS_RANGE) continue;
      if (p.state === 'thrown') { this.updateThrown(p, dt); continue; }
      // Player pushes by walking into furniture.
      if (distPlayer < p.radius + .55 && (Math.hypot(ctx.pvx, ctx.pvz) > .4)) {
        const toP = Math.hypot(p.x - ctx.px, p.z - ctx.pz) || .001;
        const dot = ((p.x - ctx.px) / toP) * ctx.pvx + ((p.z - ctx.pz) / toP) * ctx.pvz;
        if (dot > .3) {
          const strength = (1 - p.def.pushResistance * .85) * Math.hypot(ctx.pvx, ctx.pvz) * 1.4;
          p.vx += (p.x - ctx.px) / toP * strength * dt * 3;
          p.vz += (p.z - ctx.pz) / toP * strength * dt * 3;
          p.state = 'awake';
          if (p.speed > p.def.toppleThreshold && !p.toppled) this.topple(p, p.x - ctx.px, p.z - ctx.pz);
        }
      }
      // Infected push light obstacles that block their advance.
      const reachSq = (p.radius + .6) ** 2;
      if (p.def.weight <= 18 && !p.toppled) for (const a of ctx.actors) {
        const sq = (p.x-a.x)**2 + (p.z-a.z)**2;
        if (sq > reachSq || sq < .000001) continue;
        const d = Math.sqrt(sq);
        const facing = Math.sin(a.yaw) * (p.x - a.x) / d + Math.cos(a.yaw) * (p.z - a.z) / d;
        if (facing > .6 && p.def.weight <= 18 && !p.toppled) {
          p.vx += Math.sin(a.yaw) * 1.1 * dt * 4;
          p.vz += Math.cos(a.yaw) * 1.1 * dt * 4;
          p.state = 'awake';
          if (p.speed > p.def.toppleThreshold) this.topple(p, Math.sin(a.yaw), Math.cos(a.yaw));
        }
      }
      if (p.state === 'sleeping' && p.speed > .1) p.state = 'awake';
      if (p.state === 'sleeping') continue;
      if (p.speed > p.def.toppleThreshold && !p.toppled) this.topple(p, p.vx, p.vz);
      awake++;
      if (awake > MAX_ACTIVE) { p.state = 'sleeping'; continue; }
      if (p.speed > .01) {
        const prevX = p.x, prevZ = p.z;
        p.x += p.vx * dt; p.z += p.vz * dt;
        // Deactivate the prop's own box while resolving against the world.
        this.world.setDynamicActive(p.id, false);
        const resolved = this.world.resolve(p.x, p.y, p.z, Math.max(p.def.hx, p.def.hz), p.def.height, prevX, prevZ);
        if (resolved.x !== p.x || resolved.z !== p.z) {
          const impact = Math.hypot(p.vx, p.vz);
          if (impact > 1.2) this.scrape(p, impact);
          p.vx *= .35; p.vz *= .35;
        }
        if (resolved.x !== prevX || resolved.z !== prevZ) {
          this.moved = true;
          p.y = floorAt(resolved.x,resolved.z);
          if (p.def.barricade !== 'none') this.host.onNavDirty();
        }
        p.x = resolved.x; p.z = resolved.z;
        this.world.setDynamicActive(p.id, p.alive);
        p.syncBox();
        const decay = Math.exp(-p.def.friction * dt);
        p.vx *= decay; p.vz *= decay;
        p.applyPose();
        if (p.light) p.light.visible = !p.toppled && distPlayer < 28;
        if (p.speed < .05) {
          p.sleepTimer += dt;
          if (p.sleepTimer > 1.2) p.state = 'sleeping';
        } else p.sleepTimer = 0;
      } else {
        p.state = 'sleeping';
      }
      if (p.speed > 1.2) {
        p.scrapeTimer -= dt;
        if (p.scrapeTimer <= 0) { p.scrapeTimer = .5; this.host.onImpact(new THREE.Vector3(p.x, p.y + .4, p.z), p.def.material, p.speed, p.id); }
      }
    }
  }

  private updateThrown(p: PhysicalProp, dt: number): void {
    p.throwVel.y -= 14 * dt;
    const step = 1 / 120;
    let remaining = dt;
    while (remaining > 0) {
      const h = Math.min(step, remaining);
      const next = new THREE.Vector3(p.x + p.throwVel.x * h, p.y + p.throwVel.y * h, p.z + p.throwVel.z * h);
      const from = new THREE.Vector3(p.x, p.y, p.z);
      const dir = next.clone().sub(from);
      const len = dir.length();
      if (len > .001) {
        const hit = this.world.raycast(from, dir.normalize(), len + .05);
        if (hit.normal) {
          this.onThrowImpact(p, Math.hypot(p.throwVel.x, p.throwVel.z, p.throwVel.y));
          return;
        }
      }
      p.x = next.x; p.z = next.z; p.y = next.y;
      if (p.y <= floorAt(p.x, p.z)) { this.onThrowImpact(p, Math.hypot(p.throwVel.x, p.throwVel.z, p.throwVel.y)); return; }
      remaining -= h;
    }
    p.mesh.position.set(p.x, p.y, p.z);
    p.mesh.rotation.x += dt * 6;
    p.syncBox();
  }

  private onThrowImpact(p: PhysicalProp, speed: number): void {
    const pos = new THREE.Vector3(p.x, p.y + .3, p.z);
    this.moved = true;
    this.host.onNavDirty();
    this.host.onImpact(pos, p.def.material, speed, p.id);
    // Plastic bounces once on a soft landing (vertical speed only — a
    // gentle lob keeps its horizontal speed); glass shatters on any hit.
    if (p.def.material === 'glass') { this.destroy(p); return; }
    if (p.def.material === 'plastic' && Math.abs(p.throwVel.y) < 5 && !p.toppled) {
      p.state = 'awake'; p.vx = p.throwVel.x * -.35; p.vz = p.throwVel.z * -.35;
      this.world.setDynamicActive(p.id, true);
      p.y = floorAt(p.x, p.z); p.syncBox(); p.applyPose();
      return;
    }
    if (p.def.breakable) {
      p.hp -= speed * 1.6;
      if (p.hp <= 0) { this.destroy(p); return; }
    }
    p.state = 'awake'; p.vx = 0; p.vz = 0; p.y = floorAt(p.x, p.z);
    p.sleepTimer = 0;
    this.world.setDynamicActive(p.id, p.alive);
    p.syncBox(); p.applyPose();
  }

  private scrape(p: PhysicalProp, impact: number): void {
    if (p.scrapeTimer > 0) return;
    p.scrapeTimer = .5;
    this.host.onImpact(new THREE.Vector3(p.x, p.y + .4, p.z), p.def.material, impact, p.id);
  }

  private updateShards(dt: number): void {
    const m = new THREE.Matrix4();
    let count = 0;
    for (const s of this.shards) {
      if (s.life <= 0) continue;
      s.life -= dt;
      s.vel.y -= 12 * dt;
      s.pos.addScaledVector(s.vel, dt);
      if (s.pos.y < .05) { s.pos.y = .05; s.vel.set(0, 0, 0); }
      m.makeRotationFromEuler(new THREE.Euler(s.spin * dt, s.spin * .7 * dt, 0));
      m.setPosition(s.pos.x, s.pos.y, s.pos.z);
      this.debris.setMatrixAt(count++, m);
    }
    this.debris.count = count;
    this.debris.instanceMatrix.needsUpdate = true;
  }
}

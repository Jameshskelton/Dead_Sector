import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {bladeShape,knifePalm,leatherCore,palmShape,phalanx,supportPalm} from './ViewmodelGeometry';
import {fingers} from './ReloadPose';
import {forearm,surface} from './Survivor';
import { handling } from './Handling';
import * as THREE from 'three';
import { patina } from '../render/Patina';
import type { WeaponModelKind } from './weapons';

export interface WeaponRig {
  group: THREE.Group;
  sight?: THREE.Group;
  muzzle: THREE.Object3D;
  slide: THREE.Object3D;
  mag: THREE.Object3D;
  handle: THREE.Object3D;
  glowParts: THREE.Mesh[];
  gripHand?:THREE.Group;
  support?:THREE.Group;
  shell?:THREE.Mesh;
}

const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 12),
  bevel: new RoundedBoxGeometry(1,1,1,1,.085),
  cushion: new RoundedBoxGeometry(1,1,1,2,.19),
};

function mat(color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, map:patina((opts.metalness??1)<0.2?'rubber':'gunmetal'), roughness:0.54, metalness:0.32, ...opts });
}

/** Polished steel: direct-light speculars sell the metal without an environment map. */
function steel(color = 0x8d9490, rough = 0.26): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, map:patina("gunmetal"), metalness:.43, roughness:rough+.09 });
}

/** Chrome: very high metalness, near-mirror roughness, near-white tint. */
function chrome(color = 0xf2f6f6, rough = 0.11): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, metalness:.64, roughness:rough+.11 });
}

function polymer(color = 0x2b2e29): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, map: patina('rubber'), metalness: 0.12, roughness: 0.68 });
}

function wood(color = 0x7a4e2e): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, map: patina('walnut'), metalness: 0.05, roughness: 0.55 });
}

function skinMaterial(color: number, roughness: number): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color, map:surface("hands"), roughness, metalness: 0,
    sheen: 0.12, sheenColor: new THREE.Color(0xff9a7a), sheenRoughness: 0.55,
    clearcoat: 0.025, clearcoatRoughness: 0.6,
  });
}

function part(parent: THREE.Object3D, material: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, name = ''): THREE.Mesh {
  const rounded=/^(grip|stock|handguard|front-grip|forend|pump|pommel|guard|buttpad|cheek-riser)$/.test(name);
  const m = new THREE.Mesh(rounded?G.cushion:name&&Math.min(w,h,d)>.012?G.bevel:G.box, material);
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  m.name = name;
  parent.add(m);
  return m;
}

function tube(parent: THREE.Object3D, material: THREE.Material, x: number, y: number, z: number, radius: number, length: number, axis: 'x' | 'z' = 'z'): THREE.Mesh {
  const m = new THREE.Mesh(G.cyl, material);
  m.position.set(x, y, z);
  m.scale.set(radius, length, radius);
  if (axis === 'z') m.rotation.x = Math.PI / 2;
  else m.rotation.z = Math.PI / 2;
  // Only z-axis tubes are barrels for muzzle detection (shells/feed tubes are not).
  if (axis === 'z') m.userData.barrel = true;
  parent.add(m);
  return m;
}

/** Transverse picatinny-style rail ribs across the top of a receiver. */
function rail(parent: THREE.Object3D, material: THREE.Material, y: number, zFrom: number, zTo: number, width = 0.08, step = 0.032): void {
  for (let z = zFrom; z <= zTo + 1e-4; z += step)
    part(parent, material, 0, y, z, width, 0.012, 0.018, 'rail-rib');
}

/** Small rivet rows along both sides of a receiver. */
function rivets(parent: THREE.Object3D, material: THREE.Material, y: number, zFrom: number, zTo: number, halfWidth: number, step = 0.09): void {
  for (const side of [-1, 1])
    for (let z = zFrom; z <= zTo + 1e-4; z += step)
      part(parent, material, side * halfWidth, y, z, 0.004, 0.012, 0.012, 'rivet');
}

// --- Procedural hands -------------------------------------------------------
const capsules=new Map<string,THREE.CapsuleGeometry>();
const creases=new Map<number,THREE.TorusGeometry>();
const G_SPHERE = new THREE.SphereGeometry(1, 14, 12);

/** Rounded blob (unit sphere scaled) — the hand's basic organic volume. */
function blob(parent: THREE.Object3D, material: THREE.Material, x: number, y: number, z: number,
  sx: number, sy: number, sz: number, name = ''): THREE.Mesh {
  const m = new THREE.Mesh(G_SPHERE, material);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.name = name;
  parent.add(m);
  return m;
}

/** Rounded segment along -Z (capsule, cylinder mid-length = len). */
function capsule(parent: THREE.Object3D, material: THREE.Material, x: number, y: number, z: number,
  radius: number, len: number, axis: 'x' | 'z' = 'z', name = ''): THREE.Mesh {
  const key=radius+'/'+len;
  let geometry=capsules.get(key);
  if(!geometry){
    geometry=new THREE.CapsuleGeometry(radius,len,4,12);
    capsules.set(key,geometry);
  }
  const m=new THREE.Mesh(geometry,material);
  m.position.set(x, y, z);
  m.name = name;
  if (axis === 'z') m.rotation.x = Math.PI / 2; else m.rotation.z = Math.PI / 2;
  parent.add(m);
  return m;
}

/** Thin darker ring around a segment — a knuckle/palm crease. */
function crease(parent: THREE.Object3D, material: THREE.Material, x: number, y: number, z: number,
  radius: number, axis: 'x' | 'z' = 'z'): void {
  let geometry=creases.get(radius);
  if(!geometry){
    geometry=new THREE.TorusGeometry(radius,.00075,4,12,Math.PI*1.2);
    creases.set(radius,geometry);
  }
  const ring=new THREE.Mesh(geometry,material);
  ring.position.set(x, y, z);
  ring.rotation.z=-.30;
  if (axis === 'x') ring.rotation.y = Math.PI / 2;
  ring.name = 'crease';
  parent.add(ring);
}

/**
 * A finger: capsule segments chained at spherical joints, tapering ~14% per
 * segment, with a crease ring at each joint and a flattened nail on the
 * dorsal face of the fingertip.
 */
function digit(parent: THREE.Object3D, material: THREE.Material, shadow: THREE.Material, nail: THREE.Material,
  ox: number, oy: number, oz: number, yaw: number, curls: number[], lens: number[], baseRadius: number): void {
  let joint = new THREE.Group();
  joint.position.set(ox, oy, oz);
  joint.name=lens.length===2?"thumb":"finger";
  joint.rotation.order="YZX";
  joint.rotation.y = yaw;
  joint.rotation.x = curls[0] ?? 0; // base pitch of the proximal phalanx
  parent.add(joint);
  const chain:THREE.Group[]=[];
  const digits=fingers.get(parent)??[];
  fingers.set(parent,digits);
  digits.push(chain);
  let radius = baseRadius;
  for (let i = 0; i < lens.length; i++) {
    joint.userData.restPitch=joint.rotation.x;
    chain.push(joint);
    blob(joint, material, 0, 0, 0, radius * 0.94, radius * 0.94, radius * 0.94, i === 0 ? 'knuckle' : 'joint');
    crease(joint, shadow, 0, 0, -radius * 0.4, radius * .91);
    const endRadius = radius * 0.86;
    const segment=new THREE.Mesh(phalanx,material);
    segment.name='phalanx';
    segment.scale.set(radius,radius,lens[i]);
    joint.add(segment);
    if (i === lens.length - 1) {
      const tip = blob(joint, material, 0, -0.001, -lens[i], endRadius * 0.95, endRadius * 0.82, endRadius * 1.15, 'fingertip');
      tip.scale.y *= 0.9;
      // Nail sits opposite the curl, recessed into the last phalanx.
      const back=curls[i]>0?-1:1;
      const nailMesh=blob(joint,nail,0,back*endRadius*.92,-lens[i]+endRadius*.42,
        endRadius*.73,endRadius*.17,endRadius*.91,'fingernail');
      nailMesh.rotation.x=back*.12;
      blob(joint,shadow,0,back*endRadius*.79,-lens[i]-endRadius*.43,
        endRadius*.58,endRadius*.096,endRadius*.115,'nail-edge');
    } else {
      const next = new THREE.Group();
      next.position.set(0, 0, -lens[i]);
      next.rotation.x = curls[i + 1] ?? 0; // incremental bend at this joint
      joint.add(next);
      joint = next;
    }
    radius = endRadius * 1.04; // next segment starts just inside the joint sphere
  }
}

/**
 * Human arm: capsule forearm → elbow blob → widening upper arm → dark sleeve
 * band at the far end, chained and pitched downward (positive angle dips -Y)
 * so the arm dives to the bottom corner of the frame instead of running
 * straight off the gun axis. 'z' arms run rearward (+Z), 'x' arms outward (-X).
 * Radii are [near joint, far end] per part; segments overlap at embedded
 * joint spheres so the arm reads as one smooth piece of flesh.
 */
function arm(parent: THREE.Object3D, ox: number, oy: number, oz: number, dir: 'z' | 'x',
  angles: [number,number], parts: Array<{ mat: THREE.Material; len: number; near: number; far: number; name: string }>): void {
  let joint = new THREE.Group();
  joint.position.set(ox, oy, oz);
  joint.name='wrist-pivot';
  joint.rotation.order='YZX';
  if(dir==='z')joint.rotation.set(angles[0],.42,0);
  else joint.rotation.set(0,.56,angles[0]);
  parent.add(joint);
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    blob(joint, p.mat, 0, 0, 0, p.near * 0.95, p.near * 0.95, p.near * 0.95, i === 0 ? 'wrist-joint' : 'joint');
    const rMid = (p.near + p.far) / 2;
    if(i===0){
      const muscle=forearm(dir==='x');
      if(dir==='x')muscle.rotation.y=-Math.PI/2;
      joint.add(muscle);
    }else if (dir === 'z') capsule(joint, p.mat, 0, 0, p.len / 2, rMid, p.len * 0.94, 'z', p.name);
    else capsule(joint, p.mat, -p.len / 2, 0, 0, rMid, p.len * 0.94, 'x', p.name);
    if (i < parts.length - 1) {
      const next = new THREE.Group();
      next.position.set(dir === 'z' ? 0 : -p.len, 0, dir === 'z' ? p.len : 0);
      // Only the elbow bends. Keep the cuff coaxial with the upper arm.
      if(i===0)next.rotation[dir==='z'?'x':'z']=angles[1]-angles[0];
      joint.add(next);
      joint = next;
      if (i === 0) blob(joint, parts[1].mat, 0, 0, 0, p.far, p.far, p.far * 0.92, 'elbow');
    }
  }
}

function wrist(hand:THREE.Group,skin:THREE.Material,shadow:THREE.Material,sleeve:THREE.Material,x:number,y:number,z:number){
  blob(hand,skin,x,y,z,.036,.032,.036,'wrist');
  crease(hand,shadow,x,y,z,.032);
  arm(hand,x,y,z,'z',[.5,.8],[
    {mat:skin,len:.26,near:.037,far:.05,name:'forearm'},
    {mat:skin,len:.13,near:.05,far:.066,name:'upper-arm'},
    {mat:sleeve,len:.09,near:.066,far:.07,name:'sleeve'}
  ]);
}

// Knife handle runs down Z. Curl each finger underneath it, opposing the
// thumb on the spine side. Keep the wrist offset clear of the pommel.
function buildKnifeHand(hand:THREE.Group,skin:THREE.Material,shadow:THREE.Material,nail:THREE.Material,sleeve:THREE.Material){
  const palm=new THREE.Mesh(knifePalm,skin);
  palm.name='palm';
  hand.add(palm);
  blob(hand,skin,.016,.018,.018,.029,.018,.036,'thenar');
  blob(hand,skin,.037,-.018,.035,.022,.024,.028,'hypothenar');
  blob(hand,skin,.042,-.009,.001,.013,.021,.041,'knuckle-bar');
  for(let i=0;i<4;i++){
    const scale=[.99,1,.99,.95][i];
    digit(hand,skin,shadow,nail,.033,.002,-.034+i*.023,Math.PI/2,
      [-1.11,1.09,1.33],[.039*scale,.042*scale,.029*scale],.0133*scale);
  }
  digit(hand,skin,shadow,nail,.012,.029,.043,.72,[.22,-.57],[.042,.035],.015);
  wrist(hand,skin,shadow,sleeve,.034,-.035,.068);
}

/**
 * Right hand built in the grip's own frame: the caller copies the grip mesh's
 * position and rake onto the hand group, so the palm sits on the grip axis and
 * the fingers wrap the grip cross-section (front-top edge → down the front
 * face → under), instead of floating above the grip.
 */
function buildGripHand(hand: THREE.Group, skin: THREE.Material, shadow: THREE.Material, nail: THREE.Material, sleeveMat: THREE.Material): void {
  const palm=new THREE.Mesh(palmShape,skin);
  palm.name='palm';
  hand.add(palm);
  blob(hand,skin,-.031,-.008,.025,.017,.032,.032,'thenar');
  blob(hand,skin,.031,-.043,.024,.023,.026,.03,'hypothenar');
  blob(hand,skin,.043,-.023,-.011,.011,.043,.016,'knuckle-bar');
  wrist(hand,skin,shadow,sleeveMat,.01,-.014,.069);
  // Stack the fingers down the handle. The index reaches forward to
  // the guard while the other three hook across the front of the grip.
  for(let i=0;i<4;i++){
    const f=i===0,scale=[.97,1,.94,.81][i];
    digit(hand,skin,shadow,nail,.042,.005-i*.021,-.009,0,
      f?[.14,1.28,.85]:[.24,1.18,1.04],[.036*scale,.033*scale,.024*scale],.012*scale);
    const base=hand.children[hand.children.length-1];
    base.rotation.z=Math.PI/2;
  }
  digit(hand,skin,shadow,nail,-.034,-.006,.022,0,[.02,.69],[.032,.028],.014);
  hand.children[hand.children.length-1].rotation.z=-Math.PI/2;
}

/** Left support hand in palm-centred local space; the caller places it on the foregrip. */
function buildSupportHand(support: THREE.Group, upright:boolean, skin: THREE.Material, shadow: THREE.Material, nail: THREE.Material, sleeveMat: THREE.Material): void {
  // Rotate the palm around the foregrip for vertical holds. The pivot
  // remains in weapon space so the reload can carry the entire hand.
  const palm=new THREE.Mesh(supportPalm,skin);
  palm.name='palm';
  support.add(palm);
  if(upright){
    palm.rotation.z=-Math.PI/2;
    palm.position.set(-.025,-.012,.003);
  }
  const x=upright?-.033:-.061,z=upright?.043:.02;
  blob(support,skin,x,-.008,z,.039,.032,.039,'wrist');
  crease(support,shadow,x,-.008,z,.032,'x');
  arm(support,x,-.008,z,'x',[.5,.8],[
    {mat:skin,len:.26,near:.038,far:.05,name:'forearm'},
    {mat:skin,len:.13,near:.05,far:.066,name:'upper-arm'},
    {mat:sleeveMat,len:.09,near:.066,far:.07,name:'sleeve'}
  ]);
  if(upright){
    for(let i=0;i<4;i++){
      const k=[.98,1,.94,.85][i];
      digit(support,skin,shadow,nail,-.032,.008-i*.021,-.029,0,
        [.19,1.21,1.14],[.032*k,.034*k,.027*k],.012*k);
      fingers.get(support)![i][0].rotation.z=-Math.PI/2;
    }
    blob(support,skin,-.033,.012,.018,.019,.025,.033,'thenar');
    digit(support,skin,shadow,nail,-.036,.022,.032,-.15,[.32,-.33],[.043,.035],.014);
    return;
  }
  blob(support,skin,.038,.008,-.006,.019,.018,.053,'knuckle-bar');
  blob(support,skin,-.039,.011,.023,.024,.024,.038,'thenar');
  // Fold upward around a horizontal handguard from the far edge.
  for(let i=0;i<4;i++){
    const scale=[.89,.96,1,.94][i];
    digit(support,skin,shadow,nail,.049,.008,-.039+i*.024,Math.PI/2,
      [1.69,-.90,-.96],[.038*scale,.032*scale,.024*scale],.0125*scale);
  }
  digit(support,skin,shadow,nail,-.046,.019,.042,.04,[.79,-.68],[.04,.032],.0145);
}

/**
 * Builds a first-person weapon rig. Weapon points down -Z (forward from camera).
 * Animated parts: slide (fires back / pumps), mag (drops on reload), handle (charges on reload).
 */
export function buildWeaponModel(kind: WeaponModelKind,id?:string,held=true): WeaponRig {
  const group = new THREE.Group();
  const glowParts: THREE.Mesh[] = [];
  const metal = mat(0x33362f);
  const dark = mat(0x1c1e1a);
  const gripMat = polymer(0x2e322a);
  const worn=steel(0x90968b,.42);
  const brass=mat(0xb48a46,{metalness:.48});

  let slide: THREE.Object3D;
  let mag: THREE.Object3D;
  let handle: THREE.Object3D;

  switch (kind) {
    case 'pistol': {
      const hammer = id === 'hammer';
      // Frame + beavertail, raked grip with finger grooves.
      part(group, metal, 0, -0.03, -0.02, hammer ? 0.088 : 0.07, 0.08, 0.27, 'frame');
      part(group, metal, 0, -0.055, 0.115, hammer ? 0.08 : 0.062, 0.03, 0.05, 'beavertail');
      const gripPart = part(group, hammer ? steel(0x555250, 0.35) : gripMat, 0, -0.12, 0.06, hammer ? 0.075 : 0.06, 0.17, 0.09, 'grip');
      gripPart.rotation.x = 0.28;
      for (let i = 0; i < 3; i++) {
        const groove = part(group, dark, 0, -0.095 - i * 0.04, 0.095 + i * 0.016, hammer ? 0.078 : 0.062, 0.008, 0.012, 'finger-groove');
        groove.rotation.x = 0.28;
      }
      // Trigger guard + trigger.
      part(group, dark, 0, -0.085, -0.03, 0.014, 0.05, 0.07, 'trigger-guard');
      part(group, dark, 0, -0.055, 0.015, 0.012, 0.035, 0.015, 'trigger');
      part(group, steel(0x6a706c), 0, -0.055, 0.085, 0.03, 0.014, 0.02, 'mag-release');

      slide = new THREE.Group();
      slide.name = 'slide-body';
      if (hammer) {
        // Desert Eagle: wide open slide, exposed barrel, top compensator.
        part(slide, steel(0x6e6a60, 0.3), -0.042, 0.05, -0.04, 0.016, 0.05, 0.32, 'slide-rail-l');
        part(slide, steel(0x6e6a60, 0.3), 0.042, 0.05, -0.04, 0.016, 0.05, 0.32, 'slide-rail-r');
        part(slide, steel(0x7a766c, 0.3), 0, 0.082, -0.04, 0.05, 0.012, 0.32, 'slide-top');
        tube(slide, steel(0x9aa09c, 0.22), 0, 0.05, -0.12, 0.015, 0.22); // exposed barrel
        tube(slide, steel(0x8d9490, 0.2), 0, 0.068, -0.245, 0.016, 0.1); // compensator
        for (const side of [-1, 1]) for (let i = 0; i < 3; i++)
          part(slide, dark, side * 0.017, 0.068, -0.285 + i * 0.028, 0.012, 0.012, 0.01, 'comp-vent');
        const spur = part(slide, dark, 0, 0.052, 0.13, 0.02, 0.025, 0.04, 'hammer-spur');
        spur.rotation.x = -0.5;
      } else {
        // Beretta 92: open-top slide, exposed barrel, external hammer.
        part(slide, metal, -0.034, 0.048, -0.04, 0.014, 0.045, 0.3, 'slide-rail-l');
        part(slide, metal, 0.034, 0.048, -0.04, 0.014, 0.045, 0.3, 'slide-rail-r');
        part(slide, metal, 0, 0.076, -0.04, 0.018, 0.01, 0.3, 'slide-top');
        tube(slide, steel(0x9aa09c, 0.22), 0, 0.048, -0.1, 0.011, 0.2); // exposed barrel
        for (let i = 0; i < 5; i++)
          part(slide, dark, -0.042, 0.048, 0.1 - i * 0.012, 0.003, 0.04, 0.005, 'serration');
        for (let i = 0; i < 5; i++)
          part(slide, dark, 0.042, 0.048, 0.1 - i * 0.012, 0.003, 0.04, 0.005, 'serration');
        const spur = part(slide, dark, 0, 0.07, 0.14, 0.018, 0.03, 0.045, 'hammer-spur');
        spur.rotation.x = -0.45;
      }
      // The breech bridges the rails. Keep the machined barrel fixed as
      // the open slide recoils over it.
      const width=hammer?.097:.08;
      part(slide,hammer?worn:metal,0,.043,.047,width,.064,.139,'breech');
      part(slide,dark,0,.042,.117,width*.68,.045,.008,'backplate');
      for(const side of [-1,1]){
        part(slide,worn,side*width*.39,.073,.052,.007,.004,.116,'worn-land');
        part(slide,dark,side*width*.5,.034,.07,.01,.014,.05,'safety').rotation.x=-.18;
      }
      for(const o of [...slide.children])if(o.userData.barrel||o.name==='comp-vent')group.add(o);
      part(group,metal,0,.013,-.036,width*.84,.025,.294,'dust-cover');
      group.add(slide);

      mag = new THREE.Group();
      const magBody = part(mag, dark, 0, -0.13, 0.05, hammer ? 0.064 : 0.05, 0.15, 0.072, 'mag-body');
      magBody.rotation.x = 0.28;
      const base = part(mag, metal, 0, -0.2, 0.075, hammer ? 0.08 : 0.064, 0.02, 0.09, 'mag-base');
      base.rotation.x = 0.28;
      group.add(mag);
      handle = mag;
      break;
    }
    case 'smg': {
      const viper = id === 'viper';
      if (viper) {
        // Viper-45: compact reflex PDW — slim receiver, extended straight mag, folding brace.
        part(group, polymer(0x2f3530), 0, 0, -0.03, 0.07, 0.095, 0.32, 'body');
        rail(group, dark, 0.056, -0.22, 0.08, 0.06);
        tube(group, steel(0x9aa09c, 0.25), 0, 0.028, -0.28, 0.012, 0.14); // short barrel
        tube(group, steel(0x6a706c, 0.3), 0, 0.028, -0.36, 0.016, 0.05); // muzzle brake
        for (const side of [-1, 1]) for (let i = 0; i < 4; i++)
          part(group, mat(0x289c89), side * 0.037, 0.028, -0.16 - i * 0.034, 0.006, 0.055, 0.012, 'cooling-fin');
        const gripPart = part(group, gripMat, 0, -0.11, 0.05, 0.06, 0.15, 0.085, 'grip');
        gripPart.rotation.x = 0.3;
        part(group, dark, 0, -0.08, -0.03, 0.012, 0.045, 0.06, 'trigger-guard');
        part(group, mat(0x289c89), 0.037, 0.02, -0.02, 0.006, 0.02, 0.05, 'side-mark');
        part(group,gripMat,0,-.019,-.169,.08,.071,.116,'forestock');
        part(group,metal,0,.04,.105,.079,.058,.04,'buffer-cap');
        // Folding brace instead of a full stock.
        part(group, dark, 0, 0.01, 0.2, 0.045, 0.05, 0.14, 'brace');
        part(group, gripMat, 0, -0.01, 0.285, 0.055, 0.09, 0.04, 'brace-pad');
        slide = new THREE.Group();
        part(slide, steel(0x7d837f, 0.3), 0, 0.05, -0.04, 0.072, 0.04, 0.3, 'slide-body');
        group.add(slide);
        mag = new THREE.Group();
        part(mag, dark, 0, -0.16, -0.03, 0.048, 0.26, 0.055, 'mag-body');
        part(mag, mat(0x289c89), 0, -0.16, -0.005, 0.052, 0.05, 0.008, 'mag-stripe');
        part(mag, metal, 0, -0.29, -0.03, 0.06, 0.02, 0.065, 'mag-base');
        group.add(mag);
        handle = new THREE.Group();
        part(handle, dark, 0.04, 0.045, -0.02, 0.03, 0.02, 0.06);
        group.add(handle);
      } else {
        // MP5: closed-top receiver, top cocking tube, vertical foregrip, folding stock.
        part(group, steel(0x6a706c, 0.32), 0, 0, -0.04, 0.075, 0.095, 0.36, 'body');
        tube(group, steel(0x8d9490, 0.28), 0, 0.062, -0.047, 0.013, 0.286); // cocking tube
        tube(group, steel(0x9aa09c, 0.22), 0, 0.028, -0.28, 0.011, 0.16); // barrel
        tube(group, steel(0x6a706c, 0.3), 0, 0.028, -0.37, 0.014, 0.05); // flash hider
        for (const side of [-1, 1]) for (let i = 0; i < 3; i++)
          part(group, dark, side * 0.039, 0.01, -0.12 - i * 0.07, 0.004, 0.06, 0.014, 'receiver-rib');
        const gripPart = part(group, gripMat, 0, -0.11, 0.06, 0.06, 0.15, 0.08, 'grip');
        gripPart.rotation.x = 0.22;
        part(group, gripMat, 0, -0.09, -0.24, 0.05, 0.13, 0.055, 'front-grip'); // vertical foregrip
        part(group, dark, 0, -0.08, -0.02, 0.012, 0.045, 0.06, 'trigger-guard');
        part(group,metal,0,.035,.099,.084,.069,.047,'end-cap');
        tube(group,worn,0,.037,.099,.008,.092,'x');
        // Retractable stock: buffer tube + side-folding arm + buttpad.
        tube(group, dark, 0, 0.02, 0.24, 0.013, 0.18);
        part(group, dark, 0, 0.02, 0.3, 0.04, 0.05, 0.12, 'stock-arm');
        part(group, gripMat, 0, 0.02, 0.38, 0.05, 0.1, 0.035, 'buttpad');
        slide = new THREE.Group();
        part(slide, steel(0x7d837f, 0.3), 0, 0.05, -0.06, 0.078, 0.04, 0.34, 'slide-body');
        group.add(slide);
        mag = new THREE.Group();
        const m1 = part(mag, dark, 0, -0.12, -0.03, 0.05, 0.15, 0.06, 'mag-1');
        m1.rotation.x = -0.12;
        const m2 = part(mag, dark, 0, -0.2, -0.05, 0.05, 0.12, 0.06, 'mag-2');
        m2.rotation.x = -0.42;
        group.add(mag);
        handle = new THREE.Group();
        part(handle, dark, 0.045, 0.03, -0.08, 0.03, 0.02, 0.06, 'charging-handle');
        group.add(handle);
      }
      break;
    }
    case 'rifle': {
      // M4A1: flat-top upper, rail, front-sight gas block, collapsible stock.
      part(group, steel(0x62665e, 0.34), 0, 0.045, -0.08, 0.075, 0.05, 0.44, 'upper-receiver');
      part(group, steel(0x565a52, 0.34), 0, -0.02, -0.08, 0.08, 0.07, 0.36, 'lower-receiver');
      rail(group, dark, 0.076, -0.26, 0.1, 0.07);
      part(group, dark, 0, 0.06, -0.33, 0.07, 0.07, 0.05, 'front-sight-block'); // gas block + post
      tube(group, steel(0x9aa09c, 0.25), 0, 0.035, -0.46, 0.012, 0.16); // barrel
      tube(group, steel(0x6a706c, 0.3), 0, 0.035, -0.58, 0.016, 0.07); // birdcage flash hider
      for (const side of [-1, 1]) for (let i = 0; i < 3; i++)
        part(group, dark, side * 0.017, 0.035, -0.6 + i * 0.02, 0.01, 0.02, 0.01, 'flash-slot');
      tube(group, dark, 0, -0.01, -0.32, 0.042, 0.05); // delta ring
      part(group, polymer(0x3a3d38), 0, -0.015, -0.34, 0.085, 0.07, 0.18, 'handguard'); // M4 handguard
      for (let i = 0; i < 3; i++) part(group, dark, 0, -0.05, -0.28 - i * 0.05, 0.07, 0.012, 0.012, 'handguard-slot');
      const gripPart = part(group, gripMat, 0, -0.11, 0.06, 0.06, 0.15, 0.08, 'grip');
      gripPart.rotation.x = 0.24;
      part(group, dark, 0, -0.08, -0.02, 0.014, 0.05, 0.07, 'trigger-guard');
      part(group, dark, 0.042, 0.0, 0.02, 0.006, 0.015, 0.05, 'selector');
      tube(group, dark, 0, 0.02, 0.24, 0.013, 0.18); // buffer tube
      part(group, polymer(0x3a3d38), 0, 0.01, 0.36, 0.08, 0.09, 0.18, 'stock');
      part(group, gripMat, 0, 0.01, 0.46, 0.085, 0.11, 0.035, 'buttpad');
      slide = new THREE.Group();
      part(slide, steel(0x6a706c, 0.32), 0, 0.045, -0.08, 0.078, 0.045, 0.435, 'slide-body');
      group.add(slide);
      mag = new THREE.Group();
      const m1 = part(mag, polymer(0x2e322c), 0, -0.12, -0.03, 0.05, 0.14, 0.06, 'mag-1');
      m1.rotation.x = -0.1;
      const m2 = part(mag, polymer(0x2e322c), 0, -0.2, -0.05, 0.05, 0.12, 0.06, 'mag-2');
      m2.rotation.x = -0.32;
      group.add(mag);
      handle = new THREE.Group();
      part(handle, dark, 0.045, 0.04, -0.1, 0.035, 0.02, 0.07, 'charging-handle');
      group.add(handle);
      break;
    }
    case 'ak': {
      // AK-47: stamped receiver, gas tube, wooden handguard/stock, curved bakelite mag.
      const bakelite = new THREE.MeshStandardMaterial({ color: 0x6e3a26, metalness: 0.2, roughness: 0.38 });
      part(group, steel(0x4c5248, 0.4), 0, 0, -0.06, 0.08, 0.1, 0.38, 'receiver');
      const rear = part(group, steel(0x4c5248, 0.4), 0, 0, 0.16, 0.08, 0.1, 0.08, 'receiver-rear');
      rear.rotation.x = 0.18; // slanted receiver rear
      rivets(group, dark, 0, -0.2, 0.1, 0.042);
      tube(group, steel(0x8d9490, 0.3), 0, 0.07, -0.24, 0.011, 0.26); // gas tube
      part(group, dark, 0, 0.07, -0.34, 0.055, 0.06, 0.04, 'gas-block');
      part(group, dark, 0, 0.075, -0.46, 0.055, 0.07, 0.04, 'front-sight-post');
      tube(group, steel(0x9aa09c, 0.25), 0, 0.035, -0.44, 0.012, 0.18); // barrel
      tube(group, steel(0x6a706c, 0.3), 0, 0.035, -0.56, 0.016, 0.06); // muzzle brake
      tube(group, steel(0x8d9490, 0.3), 0, -0.005, -0.4, 0.0035, 0.14); // cleaning rod
      part(group, wood(), 0, -0.02, -0.3, 0.09, 0.085, 0.22, 'handguard');
      part(group, wood(), 0, -0.01, 0.27, 0.09, 0.09, 0.26, 'stock');
      part(group, dark, 0, -0.01, 0.41, 0.095, 0.1, 0.03, 'buttplate');
      const gripPart = part(group, wood(), 0, -0.11, 0.06, 0.06, 0.15, 0.085, 'grip');
      gripPart.rotation.x = 0.32;
      part(group, dark, 0, -0.08, -0.02, 0.014, 0.05, 0.07, 'trigger-guard');
      part(group, dark, 0, 0.06, 0.08, 0.05, 0.03, 0.04, 'rear-sight-leaf');
      slide = new THREE.Group();
      part(slide, steel(0x565c50, 0.38), 0, 0.055, -0.06, 0.085, 0.045, 0.38, 'slide-body');
      group.add(slide);
      mag = new THREE.Group();
      const m1 = part(mag, bakelite, 0, -0.11, -0.02, 0.05, 0.13, 0.07, 'mag-1');
      m1.rotation.x = -0.32;
      const m2 = part(mag, bakelite, 0, -0.2, -0.06, 0.05, 0.13, 0.07, 'mag-2');
      m2.rotation.x = -0.68;
      const m3 = part(mag, bakelite, 0, -0.27, -0.1, 0.05, 0.09, 0.07, 'mag-3');
      m3.rotation.x = -1.0;
      group.add(mag);
      handle = new THREE.Group();
      part(handle, dark, 0.045, 0.03, -0.08, 0.03, 0.02, 0.07, 'charging-handle');
      group.add(handle);
      break;
    }
    case 'shotgun': {
      // SPAS-12: oversized receiver, external hammer, double heat shield, wooden furniture.
      part(group, steel(0x4e4a40, 0.36), 0, 0, -0.04, 0.085, 0.11, 0.42, 'receiver');
      part(group, dark, 0.043, 0.01, -0.12, 0.004, 0.046, 0.12, 'ejection-port'); // side plate
      const spur = part(group, dark, 0, 0.048, 0.15, 0.018, 0.025, 0.04, 'hammer-spur');
      spur.rotation.x = -0.5;
      const gripPart = part(group, wood(), 0, -0.11, 0.08, 0.06, 0.14, 0.08, 'grip');
      gripPart.rotation.x = 0.22;
      part(group, wood(), 0, 0.01, 0.26, 0.09, 0.1, 0.24, 'stock');
      part(group, dark, 0, 0.01, 0.39, 0.095, 0.11, 0.03, 'buttplate');
      part(group, dark, 0, -0.08, -0.02, 0.014, 0.05, 0.07, 'trigger-guard');
      tube(group, steel(0x9aa09c, 0.25), 0, 0.04, -0.46, 0.016, 0.2); // barrel
      for (const side of [-1, 1])
        part(group, steel(0x6a706c, 0.32), side * 0.045, 0.04, -0.38, 0.008, 0.09, 0.3, 'heat-shield');
      slide = new THREE.Group();
      part(slide, wood(), 0, -0.02, -0.3, 0.09, 0.08, 0.2, 'forend');
      for(let i=0;i<6;i++)part(slide,wood(0x4a3022),0,-.021,-.229-i*.027,.094,.082,.008,'pump-rib');
      for(let i=0;i<5;i++)part(group,dark,-.049,.052,-.28-i*.05,.004,.022,.029,'shield-slot');
      part(slide, dark, 0, -0.02, -0.42, 0.1, 0.055, 0.06, 'pump');
      group.add(slide);
      mag = new THREE.Group();
      tube(mag, steel(0x8d9490, 0.3), 0, -0.035, -0.1, 0.021, 0.2, 'z'); // magazine tube
      part(mag, dark, 0, -0.035, 0.02, 0.05, 0.04, 0.05, 'shell-carrier');
      group.add(mag);
      handle = slide;
      break;
    }
    case 'lmg': {
      // M249 SAW: boxy receiver, carry handle, bipod, side ammo box.
      part(group, steel(0x4e524a, 0.38), 0, 0.01, -0.06, 0.11, 0.13, 0.48, 'receiver');
      part(group, dark, -0.05, 0.11, -0.06, 0.03, 0.03, 0.3, 'carry-handle-post');
      part(group, dark, 0.05, 0.11, -0.06, 0.03, 0.03, 0.3, 'carry-handle-post');
      part(group, dark, 0, 0.125, -0.06, 0.13, 0.015, 0.3, 'carry-handle');
      part(group, polymer(0x3a3d38), 0, -0.01, -0.34, 0.1, 0.08, 0.2, 'heat-shield-handguard');
      for (let i = 0; i < 3; i++) part(group, dark, 0, -0.055, -0.28 - i * 0.05, 0.08, 0.012, 0.012, 'handguard-slot');
      tube(group, steel(0x9aa09c, 0.25), 0, 0.04, -0.52, 0.016, 0.2); // barrel
      tube(group, steel(0x6a706c, 0.3), 0, 0.04, -0.63, 0.019, 0.06); // muzzle brake
      for (const side of [-1, 1]) {
        const leg = part(group, dark, side * 0.055, -0.08, -0.42, 0.015, 0.14, 0.02, 'bipod-leg');
        leg.rotation.z = side * 0.28;
        part(group, dark, side * 0.055, -0.13, -0.42, 0.015, 0.02, 0.05, 'bipod-foot');
      }
      part(group, dark, 0, -0.04, -0.42, 0.12, 0.015, 0.015, 'bipod-crossbar');
      const gripPart = part(group, gripMat, 0, -0.11, 0.06, 0.07, 0.15, 0.09, 'grip');
      gripPart.rotation.x = 0.24;
      part(group, gripMat, 0, -0.1, -0.28, 0.055, 0.14, 0.06, 'front-grip');
      part(group, dark, 0, -0.08, -0.02, 0.014, 0.05, 0.07, 'trigger-guard');
      part(group, polymer(0x3a3d38), 0, 0.01, 0.26, 0.1, 0.1, 0.22, 'stock');
      part(group, gripMat, 0, 0.01, 0.38, 0.11, 0.12, 0.035, 'buttpad');
      slide = new THREE.Group();
      part(slide, steel(0x6a706c, 0.34), 0, 0.06, -0.06, 0.114, 0.06, 0.474, 'slide-body');
      group.add(slide);
      mag = new THREE.Group();
      for(let i=0;i<5;i++){
        const round=tube(mag,brass,.066+i*.019,.067,-.02,.008,.068);
        round.userData.barrel=false;
        round.name='linked-round';
      }
      // Ammo box on the right side, with feed tray and cover.
      part(mag, steel(0x5a5e54, 0.4), 0.13, -0.04, -0.02, 0.13, 0.17, 0.14, 'ammo-box');
      part(mag, dark, 0.13, 0.055, -0.02, 0.135, 0.02, 0.145, 'ammo-box-lid');
      part(mag, dark, 0.075, 0.0, -0.02, 0.05, 0.05, 0.09, 'feed-tray');
      group.add(mag);
      handle = new THREE.Group();
      part(handle, dark, 0.06, 0.04, -0.1, 0.035, 0.03, 0.09, 'charging-handle');
      group.add(handle);
      break;
    }
    case 'marksman': {
      part(group,wood(),0,-.016,-.263,.087,.068,.28,'forestock');
      // BAR-12: precision bolt-action — heavy fluted barrel, bolt handle, raised mounts, cheek riser.
      part(group, steel(0x565a52, 0.34), 0, 0.02, -0.08, 0.08, 0.09, 0.34, 'action');
      part(group, steel(0x565a52, 0.34), 0, 0.02, 0.14, 0.08, 0.09, 0.08, 'tang');
      tube(group, steel(0x9aa09c, 0.22), 0, 0.05, -0.42, 0.02, 0.36); // heavy barrel
      for (const side of [-1, 1]) for (let i = 0; i < 3; i++)
        part(group, dark, side * 0.021, 0.05, -0.24 - i * 0.11, 0.004, 0.03, 0.05, 'barrel-flute');
      tube(group, steel(0x6a706c, 0.3), 0, 0.05, -0.63, 0.024, 0.08); // muzzle brake
      for (const side of [-1, 1]) for (let i = 0; i < 3; i++)
        part(group, dark, side * 0.025, 0.05, -0.65 + i * 0.02, 0.01, 0.02, 0.01, 'brake-slot');
      for (const z of [-0.04, -0.17]) { // raised scope mounts
        part(group, dark, -0.028, 0.115, z, 0.014, 0.05, 0.03, 'scope-ring-post');
        part(group, dark, 0.028, 0.115, z, 0.014, 0.05, 0.03, 'scope-ring-post');
      }
      const gripPart = part(group, wood(), 0, -0.11, 0.08, 0.06, 0.15, 0.08, 'grip');
      gripPart.rotation.x = 0.22;
      part(group, wood(), 0, -0.02, 0.28, 0.09, 0.11, 0.26, 'stock');
      part(group, wood(), 0, 0.055, 0.22, 0.07, 0.03, 0.12, 'cheek-riser');
      part(group, dark, 0, -0.02, 0.42, 0.095, 0.12, 0.03, 'buttplate');
      part(group, dark, 0, -0.08, -0.02, 0.014, 0.05, 0.07, 'trigger-guard');
      slide = new THREE.Group();
      part(slide, steel(0x6a706c, 0.32), 0, 0.02, -0.08, 0.085, 0.08, 0.34, 'slide-body');
      group.add(slide);
      mag = new THREE.Group();
      const m = part(mag, dark, 0, -0.13, -0.02, 0.05, 0.16, 0.07, 'mag-body');
      m.rotation.x = -0.12;
      group.add(mag);
      handle = new THREE.Group(); // bolt handle, charged on reload
      part(handle, dark, 0.05, 0.055, -0.06, 0.1, 0.015, 0.015, 'bolt-arm');
      tube(handle, dark, 0.11, 0.055, -0.06, 0.016, 0.035, 'x'); // bolt knob
      group.add(handle);
      break;
    }
    case 'plasma': {
      // XPL-9: polished chrome bodywork, teal energy coils and cell.
      const energy = new THREE.MeshStandardMaterial({ color: 0x0a2a22, emissive: 0x44ffcc, emissiveIntensity: 1.6 });
      part(group, chrome(), 0, 0.01, -0.06, 0.1, 0.12, 0.42, 'body');
      rail(group, chrome(0xdfe7e7, 0.14), 0.075, -0.22, 0.1, 0.09);
      for (const side of [-1, 1]) for (let i = 0; i < 3; i++)
        part(group, dark, side * 0.052, 0.0, -0.12 - i * 0.07, 0.004, 0.07, 0.014, 'body-vent');
      const gripPart = part(group, chrome(0xc9d4d4, 0.2), 0, -0.11, 0.06, 0.07, 0.15, 0.09, 'grip');
      gripPart.rotation.x = 0.22;
      part(group, dark, 0, -0.08, -0.02, 0.014, 0.05, 0.07, 'trigger-guard');
      tube(group, chrome(0xdfe7e7, 0.13), 0, 0.05, -0.46, 0.02, 0.24); // chrome barrel
      for (const z of [-0.42, -0.47, -0.52]) {
        const coil = tube(group, energy, 0, 0.05, z, 0.033, 0.013);
        glowParts.push(coil);
      }
      tube(group, chrome(0xeef3f3, 0.09), 0, 0.05, -0.57, 0.03, 0.06); // chrome emitter
      part(group, chrome(), 0, 0.0, 0.24, 0.1, 0.1, 0.2, 'stock');
      part(group, energy, 0, 0.02, 0.24, 0.102, 0.012, 0.1, 'stock-inlay'); glowParts.push(group.children[group.children.length - 1] as THREE.Mesh);
      slide = new THREE.Group();
      part(slide, chrome(0xdfe7e7, 0.13), 0, 0.075, -0.06, 0.11, 0.045, 0.42, 'slide-body');
      group.add(slide);
      mag = new THREE.Group();
      part(mag, chrome(0xc9d4d4, 0.2), 0, -0.13, -0.02, 0.085, 0.16, 0.085, 'cell-frame');
      part(group,gripMat,0,-.005,-.285,.086,.087,.17,'forestock');
      tube(group,worn,0,.05,-.30,.029,.133);
      const cell = part(mag, energy, 0, -0.13, -0.02, 0.087, 0.121, 0.038, 'cell');
      glowParts.push(cell);
      group.add(mag);
      handle = new THREE.Group();
      part(handle, chrome(0xc9d4d4, 0.2), 0.06, 0.03, -0.1, 0.035, 0.03, 0.09, 'charging-handle');
      group.add(handle);
      break;
    }
    case 'knife': {
      const blade=new THREE.Mesh(bladeShape,new THREE.MeshStandardMaterial({
        vertexColors:true,roughness:.36,metalness:.38,side:THREE.DoubleSide,map:patina('gunmetal')
      }));
      blade.name='blade';
      group.add(blade);

      part(group,brass,0,.001,-.068,.049,.093,.016,'guard');
      part(group,dark,0,-.002,-.058,.046,.063,.009,'ferrule');
      for(let i=0;i<6;i++)part(group,dark,0,.031,-.092-i*.007,.014,.002,.003,'jimping');
      slide=new THREE.Group();
      const core=new THREE.Mesh(leatherCore,polymer(0x593f32));
      core.name='leather-grip';
      slide.add(core);
      for(const z of [-.051,-.043,.051,.06]){
        const ring=tube(slide,gripMat,0,0,z,.022,.005);
        ring.scale.z=.026;
        ring.userData.barrel=false;
      }
      part(slide,brass,0,0,.068,.044,.055,.006,'pommel-band');
      part(slide,steel(),0,0,.077,.048,.057,.017,'pommel');
      const pin=tube(slide,dark,0,.014,.077,.005,.05,'x');
      pin.name='lanyard-eye';
      group.add(slide);
      mag = slide;
      handle = slide;
      break;
    }
  }

  // Muzzle: furthest z-axis barrel tube, resolved in group space so barrels
  // nested inside animated slide groups still register correctly.
  const muzzle = new THREE.Object3D();
  group.updateMatrixWorld(true);
  let best = Infinity;
  group.traverse(o => {
    if (!(o instanceof THREE.Mesh) || !o.userData.barrel) return;
    const p = group.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
    const tip = p.z - Math.abs(o.scale.y) / 2;
    if (tip < best) { best = tip; muzzle.position.copy(p).setZ(tip); }
  });
  if(kind==='knife')muzzle.position.set(0,.012,-.344);
  else if (best === Infinity) muzzle.position.set(0, 0, -0.2);
  if(Number.isFinite(best)){
    const bore=tube(group,dark,muzzle.position.x,muzzle.position.y,best-.0005,
      kind==='shotgun'?.012:kind==='plasma'?.021:.008,.002);
    bore.userData.barrel=false;
    bore.name='bore';
  }
  group.add(muzzle);

  // Weak reflected sky on the held metalwork. Preserve hue separation in
  // unpowered rooms without adding dynamic lights to the world.
  if(held)group.traverse(node=>{
    if(!(node instanceof THREE.Mesh))return;
    const mat=node.material;
    if(!(mat instanceof THREE.MeshStandardMaterial)||mat.metalness<.3||mat.emissive.getHex())return;
    mat.emissive.copy(mat.color).multiply(new THREE.Color(0xbcd3eb));
    mat.emissiveIntensity=node.name==='blade'?.014:.036;
    mat.emissiveMap=mat.map;
  });

  const skin = skinMaterial(0xc18a68, 0.65);
  const skinShadow = skinMaterial(0x9a6a48, 0.62);
  const nailMat = new THREE.MeshPhysicalMaterial({ color: 0xd7ae93, map:surface("nail"), roughness: 0.48, metalness: 0, clearcoat: 0.16, clearcoatRoughness: 0.3 });
  const sleeveMat = mat(0x3d4238, { metalness: 0.05, roughness: 0.85 });
  const hand = new THREE.Group();
  const gripMesh = group.getObjectByName('grip') as THREE.Mesh | undefined;
  if (gripMesh) {
    // Lift slightly so the top of the hand stays in frame at hip height;
    // fingers then wrap the upper grip and the arm dives to the bottom corner.
    hand.position.set(gripMesh.position.x, gripMesh.position.y + 0.04, gripMesh.position.z - 0.01);
    hand.rotation.x = gripMesh.rotation.x;
  }
  if(held){
    if(kind==='knife')buildKnifeHand(hand,skin,skinShadow,nailMat,sleeveMat);
    else buildGripHand(hand,skin,skinShadow,nailMat,sleeveMat);
    group.add(hand);
  }
  let support:THREE.Group|undefined,shell:THREE.Mesh|undefined;
  if(kind!=='knife'){
    // Left receiver details stay visible from the shoulder. Vary the
    // hardware by frame width and keep controls off the moving bolt.
    const half=kind==='lmg'?.055:kind==='plasma'?.05:kind==='shotgun'?.0425:
      kind==='smg'?(id==='viper'?.035:.0375):kind==='pistol'?(id==='hammer'?.044:.035):.04;
    const y=kind==='pistol'?-.015:.004;
    part(group,dark,-half,y,.014,.007,.028,.081,'selector-plate');
    tube(group,worn,-half-.004,y,.035,.009,.009,'x');
    part(group,worn,-half-.009,y+.004,.016,.007,.011,.045,'selector-lever').rotation.x=.22;
    if(kind!=='pistol'){
      part(group,dark,-half,y,-.115,.005,.026,.105,'receiver-inset');
      part(group,worn,-half-.002,y+.014,-.115,.004,.003,.095,'wear-line');
      for(const z of [-.153,-.077])tube(group,metal,-half-.004,y,z,.006,.005,'x');
      part(group,dark,0,-.076,.008,.009,.039,.012,'trigger').rotation.x=-.28;
    }
    if(kind==='rifle'||kind==='ak'){
      const h=kind==='ak'?.079:.071;
      part(slide,metal,0,h-.006,.066,.08,.013,.117,'receiver-cap');
      for(const side of [-1,1])part(slide,worn,side*.035,h,.066,.004,.002,.107,'rail-wear');
      if(kind==='ak')part(group,wood(),0,.041,-.273,.066,.037,.125,'gas-tube-cover');
      else part(group,dark,0,.049,.146,.095,.015,.023,'charging-latch');
    }
    if(held){
      support=new THREE.Group();
      // Anchor to the foregrip/handguard mesh: palm below horizontal
      // handguards, behind vertical foregrips (MP5). Fall back to the
      // historical rest positions for pistols (no foregrip anchor).
      const fore = (group.getObjectByName('handguard') ?? group.getObjectByName('front-grip')
        ?? group.getObjectByName('forend') ?? group.getObjectByName('forestock')) as THREE.Mesh | undefined;
      if (fore && kind !== 'pistol') {
        const vertical = fore.name === 'front-grip';
        support.position.set(vertical?-.01:fore.position.x-.01, vertical ? fore.position.y + 0.018 : fore.position.y - 0.05,
          vertical ? fore.position.z + 0.021 : fore.position.z + 0.03);
      } else {
        if(kind==='pistol')support.position.set(-.029,-.105,.038);
        else support.position.set(-.038,-.064,kind==='smg'?-.185:-.264);
      }
      support.userData.rest=support.position.clone();
      if(kind==='shotgun'){
        shell=tube(support,mat(0xc23c26),.048,.047,0,.014,.076);
        const rim=tube(shell,brass,0,-.42,0,1.04,.16);
        rim.rotation.set(0,0,0);
        rim.userData.barrel=false;
        shell.visible=false;
      }
      support.userData.vertical=kind==='pistol'||fore?.name==='front-grip';
      buildSupportHand(support,support.userData.vertical, skin, skinShadow, nailMat, sleeveMat);
      group.add(support);
    }
  }
  let sight: THREE.Group | undefined;
  if (kind !== 'knife') {
    const { optic, height, rear, span } = handling(kind, id);
    sight = new THREE.Group();
    sight.position.set(0, height, rear);
    (kind==='pistol'?slide:group).add(sight);
    const front = new THREE.Group();
    front.position.z = -span;
    front.name = 'front-sight';
    sight.add(front);
    const luminous = new THREE.MeshBasicMaterial({color: kind === 'plasma' ? 0x50ffed : 0xff5031, toneMapped:false});
    const paint = new THREE.MeshBasicMaterial({color:0xbaffd6});
    if(optic==='notch'){
      part(sight,metal,0,-.029,0,.053,.014,.028,'sight-bridge');
    }else if(optic==='reflex'){
      part(sight,dark,0,-.055,-span*.5,.085,.024,span+.039,'optic-shoe');
      part(sight,metal,-.046,-.026,-span*.5,.022,.035,span,'battery');
      tube(sight,worn,-.058,-.026,-span*.5,.011,.008,'x');
    }
    if (optic === 'notch' || optic === 'ghost') {
      part(front,dark,0,-.022,0,.009,.044,.012);
      part(front,paint,0,-.003,.007,.005,.005,.002);
      if (optic === 'notch') {
        for (const side of [-1,1]) {
          part(sight,dark,side*.015,-.014,0,.015,.028,.019);
          part(sight,paint,side*.009,-.012,.01,.0016,.009,.002);
          part(sight,paint,side*.013,-.004,.01,.004,.004,.002);
        }
      } else {
        sight.add(new THREE.Mesh(new THREE.TorusGeometry(.023,.003,6,24),dark));
        part(sight,dark,0,-.034,0,.024,.024,.02);
      }
    } else {
      const scoped = optic === 'scope';
      const radius = scoped ? .058 : .042;
      for (const end of [sight,front]) {
        end.add(new THREE.Mesh(new THREE.TorusGeometry(radius,.006,8,32),dark));
        part(end,dark,0,-radius-.009,0,.052,.027,.032);
      }
      if (scoped) {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,span,32,1,true),mat(0x171918,{side:THREE.DoubleSide}));
        barrel.rotation.x = Math.PI/2;
        barrel.position.z = -span/2;
        sight.add(barrel);
        for(const z of [-.012,-.026,-span+.01]){
          const collar=new THREE.Mesh(new THREE.TorusGeometry(radius+.003,.004,6,24),metal);
          collar.position.z=z;
          sight.add(collar);
        }
        tube(sight,metal,-.063,0,-span/2,.017,.029,'x');
        tube(sight,worn,-.08,0,-span/2,.014,.005,'x');
        const ink = new THREE.MeshBasicMaterial({color:0x111211});
        for (const side of [-1,1]) {
          part(front,ink,side*.03,0,0,.052,.0009,.001);
          part(front,ink,0,side*.03,0,.0009,.052,.001);
          for(let i=1;i<=4;i++) part(front,ink,0,side*i*.01,0,.006,.001,.001);
        }
      }
      const dotRadius=scoped?.00085:.00165;
      const dot = new THREE.Mesh(new THREE.CircleGeometry(dotRadius,16),luminous);
      dot.name = 'aim-dot';
      // A dark bezel keeps the emitter legible against overexposed surfaces.
      const bezel=new THREE.Mesh(new THREE.RingGeometry(dotRadius*.98,dotRadius*1.52,16),
        new THREE.MeshBasicMaterial({color:0x180f0d,toneMapped:false}));
      bezel.position.z=-.0001;
      front.add(bezel,dot);
    }
  }
  return { group, sight, muzzle, slide, mag, handle, glowParts,gripHand:held?hand:undefined,support,shell };
}

export function applyReforgeGlow(rig: WeaponRig, tier: number, color?:number): void {
  const c = color ?? [0xffb02e,0xff4433,0x44ddff][tier-1];
  rig.group.traverse(o => {
    if (!(o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial)) return;
    // Weapon upgrades should never light up skin or the dressing.
    for(let parent=o.parent;parent;parent=parent.parent){
      if(parent===rig.gripHand||parent===rig.support)return;
    }
    const mat = o.material;
    if (!mat.userData.originalGlow)
      mat.userData.originalGlow = {hex:mat.emissive.getHex(), intensity:mat.emissiveIntensity};
    mat.emissive.setHex(tier ? c : mat.userData.originalGlow.hex);
    mat.emissiveIntensity = tier ? (rig.glowParts.includes(o) ? 2 : 0.05+tier*0.04)
      : mat.userData.originalGlow.intensity;
  });
}

// Tint the receiver and blade without changing sight contrast, hand materials,
// emissive upgrades or the underlying patina and blood maps.
export function setFinish(rig:WeaponRig,color:number){
  rig.group.traverse(o=>{
    if(!(o instanceof THREE.Mesh&&o.material instanceof THREE.MeshStandardMaterial))return;
    if(!/^(action$|tang$|slide-|receiver|upper-receiver|lower-receiver|breech|dust-cover|body$|blade$|handguard|guard$|stock$|pump$)/.test(o.name))return;
    const mat=o.material;
    mat.userData.issued??=mat.color.getHex();
    mat.color.setHex(color||mat.userData.issued);
  });
}

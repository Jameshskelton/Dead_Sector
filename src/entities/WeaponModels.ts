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
  support?:THREE.Group;
  shell?:THREE.Mesh;
}

const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 8),
};

function mat(color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, map:patina((opts.metalness??1)<0.2?'rubber':'gunmetal'), roughness:0.54, metalness:0.32, ...opts });
}

function part(parent: THREE.Object3D, material: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, name = ''): THREE.Mesh {
  const m = new THREE.Mesh(G.box, material);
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
  parent.add(m);
  return m;
}

/**
 * Builds a first-person weapon rig. Weapon points down -Z (forward from camera).
 * Animated parts: slide (fires back), mag (drops on reload), handle (charges on reload).
 */
export function buildWeaponModel(kind: WeaponModelKind,id?:string,held=true): WeaponRig {
  const group = new THREE.Group();
  const glowParts: THREE.Mesh[] = [];
  const metal = mat(0x33362f);
  const dark = mat(0x1c1e1a);
  const grip = mat(0x2e322a);

  let slide: THREE.Object3D;
  let mag: THREE.Object3D;
  let handle: THREE.Object3D;

  if(id==='hammer'){
    part(group,mat(0x966344),0,0.025,-0.19,0.092,0.084,0.16,'compensator');
    for(const side of [-1,1]) part(group,dark,side*0.047,0.045,-0.19,0.006,0.015,0.1,'vent');
  }
  if(id==='viper'){
    for(let i=0;i<5;i++) part(group,mat(0x289c89),0,0.02,-0.19-i*0.034,0.105,0.09,0.013,'cooling-fin');
  }
  switch (kind) {
    case 'pistol': {
      // Frame + grip
      part(group, metal, 0, -0.02, -0.02, 0.07, 0.09, 0.24, 'frame');
      const gripPart = part(group, grip, 0, -0.11, 0.06, 0.06, 0.16, 0.09, 'grip');
      gripPart.rotation.x = 0.25;
      // Slide (animated)
      slide = new THREE.Group();
      part(slide, metal, 0, 0.045, -0.03, 0.075, 0.05, 0.28, 'slide-body');
      group.add(slide);
      // Magazine (animated, inside grip)
      mag = new THREE.Group();
      const magBody = part(mag, dark, 0, -0.1, 0.05, 0.05, 0.14, 0.07, 'mag-body');
      magBody.rotation.x = 0.25;
      group.add(mag);
      // Barrel tip
      tube(group, dark, 0, 0.045, -0.18, 0.012, 0.04);
      handle = mag;
      break;
    }
    case 'smg': {
      part(group, metal, 0, 0, -0.05, 0.08, 0.1, 0.3, 'body');
      const gripPart = part(group, grip, 0, -0.1, 0.05, 0.06, 0.15, 0.08);
      gripPart.rotation.x = 0.2;
      slide = new THREE.Group();
      part(slide, metal, 0, 0.05, -0.06, 0.085, 0.05, 0.34, 'slide-body');
      group.add(slide);
      mag = new THREE.Group();
      part(mag, dark, 0, -0.13, -0.02, 0.05, 0.18, 0.06, 'mag-body');
      group.add(mag);
      tube(group, dark, 0, 0.03, -0.26, 0.013, 0.1);
      handle = new THREE.Group();
      part(handle, dark, 0.05, 0.02, -0.02, 0.03, 0.02, 0.06);
      group.add(handle);
      break;
    }
    case 'rifle':
    case 'ak': {
      const isAk = kind === 'ak';
      const bodyMat = isAk ? mat(0x3d4438) : mat(0x3a3f38);
      const woodMat = mat(0x6b4a2f, { metalness: 0.1 });
      part(group, bodyMat, 0, 0, -0.08, 0.08, 0.1, 0.42, 'body');
      const gripPart = part(group, isAk ? woodMat : grip, 0, -0.1, 0.06, 0.06, 0.15, 0.08);
      gripPart.rotation.x = 0.22;
      if (isAk) {
        // Wood handguard + curved mag
        part(group, woodMat, 0, -0.02, -0.32, 0.09, 0.08, 0.22, 'handguard');
        part(group, woodMat, 0, -0.02, 0.22, 0.09, 0.09, 0.2, 'stock');
      } else {
        part(group, bodyMat, 0, -0.02, -0.32, 0.09, 0.08, 0.22, 'handguard');
        part(group, bodyMat, 0, 0, 0.24, 0.08, 0.1, 0.24, 'stock');
      }
      slide = new THREE.Group();
      part(slide, bodyMat, 0, 0.055, -0.08, 0.085, 0.05, 0.46, 'slide-body');
      group.add(slide);
      mag = new THREE.Group();
      if (isAk) {
        // curved magazine: two angled segments
        const m1 = part(mag, mat(0x5a4632, { metalness: 0.3 }), 0, -0.12, -0.02, 0.05, 0.14, 0.07, 'mag-1');
        m1.rotation.x = -0.35;
        const m2 = part(mag, mat(0x5a4632, { metalness: 0.3 }), 0, -0.22, -0.06, 0.05, 0.12, 0.07, 'mag-2');
        m2.rotation.x = -0.8;
      } else {
        const m = part(mag, dark, 0, -0.14, -0.02, 0.05, 0.2, 0.06, 'mag-body');
        m.rotation.x = -0.15;
      }
      group.add(mag);
      tube(group, dark, 0, 0.035, -0.5, 0.013, 0.14);
      handle = new THREE.Group();
      part(handle, dark, 0.05, 0.03, -0.1, 0.03, 0.025, 0.08);
      group.add(handle);
      break;
    }
    case 'shotgun': {
      part(group, mat(0x35322c), 0, 0, -0.06, 0.08, 0.1, 0.4, 'body');
      const gripPart = part(group, grip, 0, -0.1, 0.08, 0.06, 0.14, 0.08);
      gripPart.rotation.x = 0.2;
      part(group, mat(0x5a4632, { metalness: 0.2 }), 0, 0.01, 0.24, 0.09, 0.09, 0.22, 'stock');
      slide = new THREE.Group();
      part(slide, mat(0x4a4438), 0, -0.02, -0.3, 0.09, 0.08, 0.2, 'pump');
      group.add(slide);
      mag = new THREE.Group();
      part(mag, dark, 0, -0.01, -0.1, 0.05, 0.06, 0.18, 'tube');
      group.add(mag);
      tube(group, dark, 0, 0.04, -0.5, 0.016, 0.12);
      handle = slide;
      break;
    }
    case 'lmg': {
      part(group, mat(0x3a3d36), 0, 0, -0.08, 0.1, 0.12, 0.44, 'body');
      const gripPart = part(group, grip, 0, -0.11, 0.06, 0.07, 0.15, 0.09);
      gripPart.rotation.x = 0.22;
      part(group, mat(0x2e322c), 0, 0.01, 0.26, 0.1, 0.1, 0.22, 'stock');
      slide = new THREE.Group();
      part(slide, mat(0x44483f), 0, 0.06, -0.08, 0.11, 0.06, 0.5, 'slide-body');
      group.add(slide);
      mag = new THREE.Group();
      // Belt box magazine
      part(mag, mat(0x555544), 0, -0.14, -0.02, 0.14, 0.16, 0.12, 'mag-box');
      group.add(mag);
      tube(group, dark, 0, 0.04, -0.56, 0.018, 0.16);
      handle = new THREE.Group();
      part(handle, dark, 0.06, 0.03, -0.12, 0.035, 0.03, 0.1);
      group.add(handle);
      break;
    }
    case 'marksman': {
      part(group, mat(0x44483e), 0, 0, -0.1, 0.08, 0.1, 0.5, 'body');
      const gripPart = part(group, grip, 0, -0.11, 0.08, 0.06, 0.15, 0.08);
      gripPart.rotation.x = 0.2;
      part(group, mat(0x44483e), 0, 0.0, 0.28, 0.08, 0.1, 0.24, 'stock');
      slide = new THREE.Group();
      part(slide, mat(0x3a3e36), 0, 0.055, -0.1, 0.09, 0.05, 0.52, 'slide-body');
      group.add(slide);
      mag = new THREE.Group();
      part(mag, dark, 0, -0.13, -0.02, 0.05, 0.16, 0.07, 'mag-body');
      group.add(mag);
      tube(group, dark, 0, 0.04, -0.56, 0.014, 0.14);
      handle = new THREE.Group();
      part(handle, dark, 0.055, 0.02, -0.14, 0.03, 0.025, 0.09);
      group.add(handle);
      break;
    }
    case 'plasma': {
      const base = mat(0x2a3a3a);
      part(group, base, 0, 0, -0.08, 0.1, 0.12, 0.4, 'body');
      const gripPart = part(group, grip, 0, -0.11, 0.06, 0.07, 0.15, 0.09);
      gripPart.rotation.x = 0.22;
      part(group, base, 0, 0.0, 0.24, 0.1, 0.1, 0.2, 'stock');
      slide = new THREE.Group();
      part(slide, mat(0x36484a), 0, 0.06, -0.08, 0.11, 0.06, 0.44, 'slide-body');
      group.add(slide);
      mag = new THREE.Group();
      // Glowing energy cell
      const cell = part(mag, new THREE.MeshStandardMaterial({ color: 0x0a2a22, emissive: 0x44ffcc, emissiveIntensity: 1.6 }), 0, -0.13, -0.02, 0.08, 0.16, 0.08, 'cell');
      glowParts.push(cell);
      group.add(mag);
      tube(group, new THREE.MeshStandardMaterial({ color: 0x1a2a2a, emissive: 0x33ddbb, emissiveIntensity: 0.9 }), 0, 0.04, -0.46, 0.02, 0.2);
      handle = new THREE.Group();
      part(handle, mat(0x334444), 0.06, 0.03, -0.1, 0.035, 0.03, 0.09);
      group.add(handle);
      break;
    }
    case 'knife': {
      // Blade
      const blade = part(group, mat(0x9aa3a8, { metalness: 0.9, roughness: 0.3 }), 0, 0, -0.18, 0.015, 0.05, 0.22, 'blade');
      blade.rotation.x = -0.1;
      // Edge highlight
      part(group, mat(0xd8dde0, { metalness: 0.95, roughness: 0.2 }), 0.012, 0, -0.18, 0.006, 0.045, 0.21);
      // Guard
      part(group, mat(0x3a3d38), 0, 0, -0.06, 0.06, 0.015, 0.02);
      // Handle
      slide = new THREE.Group();
      const handlePart = part(slide, grip, 0, -0.01, 0.02, 0.035, 0.05, 0.12);
      handlePart.rotation.x = -0.08;
      group.add(slide);
      mag = slide;
      handle = slide;
      break;
    }
  }

  const muzzle = new THREE.Object3D();
  // Find the furthest barrel tip once, so flash and tracer follow the animated rig.
  for (const child of group.children) {
    if (child instanceof THREE.Mesh && child.geometry === G.cyl) {
      const tip = child.position.z - child.scale.y / 2;
      if (tip < muzzle.position.z) muzzle.position.copy(child.position).setZ(tip);
    }
  }
  group.add(muzzle);
  const glove = mat(0x242827, { metalness: 0.05 });
  const cuff = mat(0x545843, { metalness: 0.08 });
  const hand = new THREE.Group();
  hand.position.set(0.015, kind === 'knife' ? -0.015 : -0.083, 0.065);
  part(hand, glove, 0.022, 0, 0.025, 0.077, 0.098, 0.105);
  for (let i = 0; i < 3; i++)
    part(hand, glove, -0.012, 0.019 - i * 0.026, -0.029, 0.095, 0.023, 0.038);
  part(hand, cuff, 0.047, -0.042, 0.14, 0.11, 0.12, 0.18).rotation.x = 0.36;
  if(held)group.add(hand);
  let support:THREE.Group|undefined,shell:THREE.Mesh|undefined;
  if(kind!=='knife'){
    const latch=mat(0xaa8146);
    for(let i=0;i<3;i++)
      part(group,latch,-.041,.01,-.058-i*.014,.006,.013,.008);
    if(held){
      support=new THREE.Group();
      support.position.set(-.038,-.064,kind==='pistol'?.025:kind==='smg'?-.185:-.264);
      support.userData.rest=support.position.clone();
      if(kind==='shotgun'){
        shell=tube(support,mat(0xc23c26),.048,.047,0,.014,.076);
        tube(shell,latch,0,-.42,0,1.04,.16,'x');
        shell.visible=false;
      }
      part(support,glove,-.014,-.018,0,.093,.07,.116);
      for(let i=0;i<4;i++)
        part(support,glove,.052,-.008,.037-i*.024,.058,.041,.021).rotation.z=.35;
      part(support,cuff,-.076,-.075,.078,.107,.104,.22).rotation.set(.46,-.47,0);
      if(held)group.add(support);
    }
  }
  let sight: THREE.Group | undefined;
  if (kind !== 'knife') {
    const { optic, height, rear, span } = handling(kind, id);
    sight = new THREE.Group();
    sight.position.set(0, height, rear);
    group.add(sight);
    const front = new THREE.Group();
    front.position.z = -span;
    front.name = 'front-sight';
    sight.add(front);
    const luminous = new THREE.MeshBasicMaterial({color: kind === 'plasma' ? 0x50ffed : 0xff5031, toneMapped:false});
    const paint = new THREE.MeshBasicMaterial({color:0xbaffd6});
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
  if (kind === 'pistol') {
    for (let i = 0; i < 5; i++)
      part(slide, dark, -0.038, 0.046, 0.012 + i * 0.012, 0.003, 0.035, 0.005);
  }
  return { group, sight, muzzle, slide, mag, handle, glowParts,support,shell };
}

export function applyReforgeGlow(rig: WeaponRig, tier: number, color?:number): void {
  const c = color ?? [0xffb02e,0xff4433,0x44ddff][tier-1];
  rig.group.traverse(o => {
    if (!(o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial)) return;
    const mat = o.material;
    if (!mat.userData.originalGlow)
      mat.userData.originalGlow = {hex:mat.emissive.getHex(), intensity:mat.emissiveIntensity};
    mat.emissive.setHex(tier ? c : mat.userData.originalGlow.hex);
    mat.emissiveIntensity = tier ? (rig.glowParts.includes(o) ? 2 : 0.05+tier*0.04)
      : mat.userData.originalGlow.intensity;
  });
}

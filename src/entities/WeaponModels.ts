import * as THREE from 'three';
import type { WeaponModelKind } from './weapons';

export interface WeaponRig {
  group: THREE.Group;
  slide: THREE.Object3D;
  mag: THREE.Object3D;
  handle: THREE.Object3D;
  glowParts: THREE.Mesh[];
}

const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 8),
};

function mat(color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.55, ...opts });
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
export function buildWeaponModel(kind: WeaponModelKind): WeaponRig {
  const group = new THREE.Group();
  const glowParts: THREE.Mesh[] = [];
  const metal = mat(0x33362f);
  const dark = mat(0x1c1e1a);
  const grip = mat(0x2e322a);

  let slide: THREE.Object3D;
  let mag: THREE.Object3D;
  let handle: THREE.Object3D;

  switch (kind) {
    case 'pistol': {
      // Frame + grip
      part(group, metal, 0, -0.02, -0.02, 0.07, 0.09, 0.24, 'frame');
      const gripPart = part(group, grip, 0, -0.11, 0.06, 0.06, 0.16, 0.09, 'grip');
      gripPart.rotation.x = 0.25;
      // Slide (animated)
      slide = new THREE.Group();
      part(slide, metal, 0, 0.045, -0.03, 0.075, 0.05, 0.28, 'slide-body');
      part(slide, dark, 0, 0.075, -0.14, 0.03, 0.02, 0.06, 'front-sight');
      part(slide, dark, 0, 0.075, 0.06, 0.04, 0.02, 0.05, 'rear-sight');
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
      part(slide, dark, 0, 0.08, -0.2, 0.03, 0.02, 0.05, 'front-sight');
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
      part(slide, dark, 0, 0.085, -0.28, 0.03, 0.025, 0.05, 'front-sight');
      if (!isAk) {
        part(slide, dark, 0, 0.09, 0.05, 0.05, 0.03, 0.1, 'rear-sight');
      }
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
      part(slide, dark, 0, 0.095, -0.3, 0.035, 0.03, 0.06, 'front-sight');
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
      // Scope
      const scope = tube(group, dark, 0, 0.11, -0.08, 0.02, 0.18);
      scope.name = 'scope';
      part(group, dark, 0, 0.11, -0.17, 0.03, 0.05, 0.02);
      part(group, dark, 0, 0.11, 0.01, 0.03, 0.05, 0.02);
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

  return { group, slide, mag, handle, glowParts };
}

export function applyReforgeGlow(rig: WeaponRig, tier: number): void {
  const colors = [0xffb02e, 0xff4433, 0x44ddff];
  const c = colors[Math.min(tier - 1, colors.length - 1)];
  const intensity = 0.25 + tier * 0.12;
  rig.group.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
      if (o.material.emissive.getHex() === 0) {
        o.material = o.material.clone();
        o.material.emissive = new THREE.Color(c);
        o.material.emissiveIntensity = intensity * 0.35;
      } else {
        o.material.emissiveIntensity = Math.max(o.material.emissiveIntensity, intensity);
      }
    }
  });
  for (const p of rig.glowParts) {
    if (p.material instanceof THREE.MeshStandardMaterial) {
      p.material.emissive = new THREE.Color(c);
      p.material.emissiveIntensity = 2.0;
    }
  }
}
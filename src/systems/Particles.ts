import { floorAt } from '../world/Elevation';
import * as THREE from 'three';
import { bloodDecalTexture } from '../world/Textures';

const MAX_PARTICLES = 600;
const MAX_TRACERS = 40;
const MAX_DECALS = 24;
const MAX_LIGHTS = 3;

interface Particle {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number; maxLife: number;
  size: number;
  r: number; g: number; b: number;
  gravity: number;
  additive: boolean;
  active: boolean;
}

interface Tracer {
  ax: number; ay: number; az: number;
  bx: number; by: number; bz: number;
  life: number; maxLife: number;
  r: number; g: number; b: number;
  active: boolean;
}

interface Decal {
  mesh: THREE.Mesh;
  life: number;
}

export class ParticleSystem {
  private additive: THREE.Points;
  private normal: THREE.Points;
  private additiveGeo: THREE.BufferGeometry;
  private normalGeo: THREE.BufferGeometry;
  private additivePositions: Float32Array;
  private normalPositions: Float32Array;
  private additiveColors: Float32Array;
  private normalColors: Float32Array;
  private additiveSizes: Float32Array;
  private normalSizes: Float32Array;
  private particles: Particle[] = [];
  private tracerMesh: THREE.LineSegments;
  private tracerGeo: THREE.BufferGeometry;
  private tracerPositions: Float32Array;
  private tracerColors: Float32Array;
  private tracers: Tracer[] = [];
  private decals: Decal[] = [];
  private decalPool: THREE.Mesh[] = [];
  private lightPool: Array<{ light: THREE.PointLight; life: number; maxLife: number; peak: number }> = [];
  private decalCap = 24;
  private decalTex: THREE.Texture;
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene, maxParticles = MAX_PARTICLES) {
    this.scene = scene;
    this.decalTex = bloodDecalTexture();

    // Additive particles (fire, sparks, glow)
    this.additiveGeo = new THREE.BufferGeometry();
    this.additivePositions = new Float32Array(maxParticles * 3);
    this.additiveColors = new Float32Array(maxParticles * 3);
    this.additiveSizes = new Float32Array(maxParticles);
    this.additiveGeo.setAttribute('position', new THREE.BufferAttribute(this.additivePositions, 3));
    this.additiveGeo.setAttribute('color', new THREE.BufferAttribute(this.additiveColors, 3));
    this.additiveGeo.setAttribute('size', new THREE.BufferAttribute(this.additiveSizes, 1));
    const additiveMat = new THREE.PointsMaterial({
      size: 0.15, vertexColors: true, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    });
    this.additive = new THREE.Points(this.additiveGeo, additiveMat);
    this.additive.frustumCulled = false;
    scene.add(this.additive);

    // Normal particles (blood, smoke, debris)
    this.normalGeo = new THREE.BufferGeometry();
    this.normalPositions = new Float32Array(maxParticles * 3);
    this.normalColors = new Float32Array(maxParticles * 3);
    this.normalSizes = new Float32Array(maxParticles);
    this.normalGeo.setAttribute('position', new THREE.BufferAttribute(this.normalPositions, 3));
    this.normalGeo.setAttribute('color', new THREE.BufferAttribute(this.normalColors, 3));
    this.normalGeo.setAttribute('size', new THREE.BufferAttribute(this.normalSizes, 1));
    const normalMat = new THREE.PointsMaterial({
      size: 0.12, vertexColors: true, transparent: true, opacity: 0.85,
      depthWrite: false, sizeAttenuation: true,
    });
    this.normal = new THREE.Points(this.normalGeo, normalMat);
    this.normal.frustumCulled = false;
    scene.add(this.normal);

    // Pre-allocate particle slots
    for (let i = 0; i < maxParticles; i++) {
      this.particles.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, size: 0, r: 1, g: 1, b: 1, gravity: 0, additive: false, active: false });
    }

    // Tracers
    this.tracerGeo = new THREE.BufferGeometry();
    this.tracerPositions = new Float32Array(MAX_TRACERS * 6);
    this.tracerColors = new Float32Array(MAX_TRACERS * 6);
    this.tracerGeo.setAttribute('position', new THREE.BufferAttribute(this.tracerPositions, 3));
    this.tracerGeo.setAttribute('color', new THREE.BufferAttribute(this.tracerColors, 3));
    const tracerMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    this.tracerMesh = new THREE.LineSegments(this.tracerGeo, tracerMat);
    this.tracerMesh.frustumCulled = false;
    scene.add(this.tracerMesh);
    for (let i = 0; i < MAX_TRACERS; i++) {
      this.tracers.push({ ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, life: 0, maxLife: 1, r: 1, g: 1, b: 1, active: false });
    }

    // Decal pool
    for (let i = 0; i < MAX_DECALS; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: this.decalTex, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      scene.add(mesh);
      this.decalPool.push(mesh);
    }

    // Light pool for explosions/muzzle flashes
    for (let i = 0; i < MAX_LIGHTS; i++) {
      const light = new THREE.PointLight(0xff8844, 0, 12, 2);
      // Keep the light count stable so shots do not force shader recompilation.
      scene.add(light);
      this.lightPool.push({ light, life: 0, maxLife: 1, peak: 0 });
    }
  }

  setDecalCap(cap: number): void {
    this.decalCap = cap;
  }

  get activeParticleCount(): number {
    let n = 0;
    for (const p of this.particles) if (p.active) n++;
    return n;
  }

  private freeParticle(): Particle | null {
    for (let i = 0; i < this.particles.length; i++) {
      if (!this.particles[i].active) return this.particles[i];
    }
    return null;
  }

  private spawn(type: 'add' | 'normal', x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, r: number, g: number, b: number, gravity = 0): void {
    const p = this.freeParticle();
    if (!p) return;
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.life = life; p.maxLife = life;
    p.size = size;
    p.r = r; p.g = g; p.b = b;
    p.gravity = gravity;
    p.additive = type === 'add';
    p.active = true;
  }

  // --- Public effects ---------------------------------------------------------

  muzzleFlash(x: number, y: number, z: number, dirX: number, dirY: number, dirZ: number, color: number): void {
    const c = new THREE.Color(color);
    // Flash particles
    for (let i = 0; i < 4; i++) {
      this.spawn('add', x + dirX * 0.1, y + dirY * 0.1, z + dirZ * 0.1,
        dirX * 2 + (Math.random() - 0.5) * 2, dirY * 2 + (Math.random() - 0.5) * 2, dirZ * 2 + (Math.random() - 0.5) * 2,
        0.05, 0.08, c.r, c.g, c.b);
    }
    this.spawn('normal', x, y, z, dirX * 0.45, 0.36, dirZ * 0.45,
      0.34, 0.045, 0.33, 0.34, 0.36);
    this.flashLight(x + dirX * 0.24, y + dirY * 0.24, z + dirZ * 0.24, color, 0.085, 6);
  }

  impactSparks(x: number, y: number, z: number, nx: number, ny: number, nz: number): void {
    for (let i = 0; i < 5; i++) {
      const vx = nx * 3 + (Math.random() - 0.5) * 4;
      const vy = ny * 3 + Math.random() * 3;
      const vz = nz * 3 + (Math.random() - 0.5) * 4;
      this.spawn('add', x, y, z, vx, vy, vz, 0.25 + Math.random() * 0.2, 0.04, 1, 0.85, 0.5, 9);
    }
    this.spawn('normal', x, y, z, nx, ny + 0.5, nz, 0.5, 0.06, 0.4, 0.38, 0.35, 2);
  }

  bloodBurst(x: number, y: number, z: number, isHead: boolean, direction?:THREE.Vector3): void {
    const count = isHead ? 14 : 8;
    for (let i = 0; i < count; i++) {
      const vx = (Math.random() - 0.5) * 4;
      const vy = Math.random() * 3;
      const vz = (Math.random() - 0.5) * 4;
      this.spawn('normal', x, y, z, vx+(direction?.x??0)*2, vy+(direction?.y??0)*2, vz+(direction?.z??0)*2, 0.4 + Math.random() * 0.3, 0.05, 0.55, 0.08, 0.08, 9);
    }
  }

  tracer(fromX: number, fromY: number, fromZ: number, toX: number, toY: number, toZ: number, color: number): void {
    const t = this.tracers.find((tr) => !tr.active);
    if (!t) return;
    const c = new THREE.Color(color);
    t.ax = fromX; t.ay = fromY; t.az = fromZ;
    t.bx = toX; t.by = toY; t.bz = toZ;
    t.life = 0.06; t.maxLife = 0.06;
    t.r = c.r; t.g = c.g; t.b = c.b;
    t.active = true;
  }

  explosion(x: number, y: number, z: number): void {
    // Fire + smoke burst
    for (let i = 0; i < 24; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      const speed = 3 + Math.random() * 6;
      const vx = Math.sin(phi) * Math.cos(theta) * speed;
      const vy = Math.abs(Math.cos(phi)) * speed * 0.8 + 2;
      const vz = Math.sin(phi) * Math.sin(theta) * speed;
      this.spawn('add', x, y, z, vx, vy, vz, 0.3 + Math.random() * 0.3, 0.2, 1, 0.5 + Math.random() * 0.3, 0.1, 6);
    }
    for (let i = 0; i < 12; i++) {
      this.spawn('normal', x + (Math.random() - 0.5) * 0.5, y + Math.random() * 0.5, z + (Math.random() - 0.5) * 0.5,
        (Math.random() - 0.5) * 1.5, 0.5 + Math.random() * 1.5, (Math.random() - 0.5) * 1.5,
        1.2 + Math.random() * 0.8, 0.25, 0.15, 0.13, 0.12, -0.5);
    }
    this.flashLight(x, y + 0.5, z, 0xff6622, 0.4, 25);
  }

  barrelExplosion(x: number, y: number, z: number): void {
    this.explosion(x, y, z);
    for (let i = 0; i < 16; i++) {
      const theta = Math.random() * Math.PI * 2;
      const speed = 4 + Math.random() * 5;
      this.spawn('normal', x, y, z, Math.cos(theta) * speed, 3 + Math.random() * 4, Math.sin(theta) * speed,
        0.8 + Math.random() * 0.5, 0.07, 0.3, 0.25, 0.2, 12);
    }
  }

  bloodDecal(x: number, z: number, size = 1): void {
    // Find a free decal
    let decal: Decal | null = null;
    for (let i = 0; i < this.decalPool.length; i++) {
      const mesh = this.decalPool[i];
      if (!mesh.visible) {
        decal = { mesh, life: 0 };
        break;
      }
    }
    if (!decal) {
      // Recycle oldest
      const oldest = this.decals[0];
      if (oldest) {
        decal = { mesh: oldest.mesh, life: 0 };
        this.decals.shift();
      } else return;
    }
    decal.mesh.position.set(x + (Math.random() - 0.5) * 0.5, floorAt(x,z) + 0.02, z + (Math.random() - 0.5) * 0.5);
    decal.mesh.rotation.z = Math.random() * Math.PI * 2;
    const s = size * (0.8 + Math.random() * 0.6);
    decal.mesh.scale.set(s, s, 1);
    decal.mesh.visible = true;
    (decal.mesh.material as THREE.MeshBasicMaterial).opacity = 0.7;
    this.decals.push(decal);
    // Enforce cap
    while (this.decals.length > this.decalCap) {
      const old = this.decals.shift()!;
      old.mesh.visible = false;
    }
  }

  shockwave(x: number, z: number): void {
    for (let i = 0; i < 40; i++) {
      const theta = Math.random() * Math.PI * 2;
      const speed = 8 + Math.random() * 8;
      this.spawn('add', x, 0.5, z, Math.cos(theta) * speed, 1 + Math.random() * 3, Math.sin(theta) * speed,
        0.4 + Math.random() * 0.3, 0.15, 0.4, 0.7, 1, 8);
    }
    this.flashLight(x, 1.5, z, 0x66aaff, 0.3, 20);
  }

  reducedFlashes=false;
  private flashLight(x: number, y: number, z: number, color: number, life: number, peak: number): void {
    if(this.reducedFlashes) return;
    const slot = this.lightPool.find((l) => l.life <= 0) ?? this.lightPool[0];
    slot.light.position.set(x, y, z);
    slot.light.color.setHex(color);
    slot.light.intensity = peak;
    slot.life = life;
    slot.maxLife = life;
    slot.peak = peak;
  }

  update(dt: number): void {
    // Particles
    let aCount = 0;
    let nCount = 0;
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const floor = floorAt(p.x,p.z) + 0.02;
      if (p.y < floor) {
        p.y = floor;
        p.vy *= -0.3;
        p.vx *= 0.8;
        p.vz *= 0.8;
      }
      const fade = p.life / p.maxLife;
      if (p.additive) {
        if (aCount >= MAX_PARTICLES) continue;
        this.additivePositions[aCount * 3] = p.x;
        this.additivePositions[aCount * 3 + 1] = p.y;
        this.additivePositions[aCount * 3 + 2] = p.z;
        this.additiveColors[aCount * 3] = p.r * fade;
        this.additiveColors[aCount * 3 + 1] = p.g * fade;
        this.additiveColors[aCount * 3 + 2] = p.b * fade;
        this.additiveSizes[aCount] = p.size * (0.5 + fade * 0.5);
        aCount++;
      } else {
        if (nCount >= MAX_PARTICLES) continue;
        this.normalPositions[nCount * 3] = p.x;
        this.normalPositions[nCount * 3 + 1] = p.y;
        this.normalPositions[nCount * 3 + 2] = p.z;
        this.normalColors[nCount * 3] = p.r;
        this.normalColors[nCount * 3 + 1] = p.g;
        this.normalColors[nCount * 3 + 2] = p.b;
        this.normalSizes[nCount] = p.size * (0.3 + fade * 0.7);
        nCount++;
      }
    }
    // Zero out unused slots
    for (let i = aCount; i < MAX_PARTICLES; i++) this.additiveSizes[i] = 0;
    for (let i = nCount; i < MAX_PARTICLES; i++) this.normalSizes[i] = 0;
    this.additiveGeo.attributes.position.needsUpdate = true;
    this.additiveGeo.attributes.color.needsUpdate = true;
    this.additiveGeo.attributes.size.needsUpdate = true;
    this.normalGeo.attributes.position.needsUpdate = true;
    this.normalGeo.attributes.color.needsUpdate = true;
    this.normalGeo.attributes.size.needsUpdate = true;

    // Tracers
    for (let i = 0; i < MAX_TRACERS; i++) {
      const t = this.tracers[i];
      const pi = i * 6;
      if (!t.active) {
        // Collapse
        this.tracerPositions[pi] = 0;
        this.tracerPositions[pi + 1] = 0;
        this.tracerPositions[pi + 2] = 0;
        this.tracerPositions[pi + 3] = 0;
        this.tracerPositions[pi + 4] = 0;
        this.tracerPositions[pi + 5] = 0;
        this.tracerColors[pi] = 0;
        this.tracerColors[pi + 1] = 0;
        this.tracerColors[pi + 2] = 0;
        this.tracerColors[pi + 3] = 0;
        this.tracerColors[pi + 4] = 0;
        this.tracerColors[pi + 5] = 0;
        continue;
      }
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        continue;
      }
      const fade = t.life / t.maxLife;
      this.tracerPositions[pi] = t.ax;
      this.tracerPositions[pi + 1] = t.ay;
      this.tracerPositions[pi + 2] = t.az;
      this.tracerPositions[pi + 3] = t.bx;
      this.tracerPositions[pi + 4] = t.by;
      this.tracerPositions[pi + 5] = t.bz;
      this.tracerColors[pi] = t.r * fade;
      this.tracerColors[pi + 1] = t.g * fade;
      this.tracerColors[pi + 2] = t.b * fade;
      this.tracerColors[pi + 3] = t.r * fade;
      this.tracerColors[pi + 4] = t.g * fade;
      this.tracerColors[pi + 5] = t.b * fade;
    }
    this.tracerGeo.attributes.position.needsUpdate = true;
    this.tracerGeo.attributes.color.needsUpdate = true;

    // Decals fade
    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      d.life += dt;
      if (d.life > 25) {
        d.mesh.visible = false;
        this.decals.splice(i, 1);
      } else if (d.life > 15) {
        (d.mesh.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - (d.life - 15) / 10);
      }
    }

    // Lights decay
    for (const slot of this.lightPool) {
      if (slot.life <= 0) continue;
      slot.life -= dt;
      if (slot.life <= 0) {
        slot.light.intensity = 0;
      } else {
        slot.light.intensity = slot.peak * (slot.life / slot.maxLife);
      }
    }
  }

  dispose(): void {
    this.scene.remove(this.additive, this.normal, this.tracerMesh);
    this.additiveGeo.dispose();
    this.normalGeo.dispose();
    this.tracerGeo.dispose();
    (this.additive.material as THREE.PointsMaterial).dispose();
    (this.normal.material as THREE.PointsMaterial).dispose();
    (this.tracerMesh.material as THREE.LineBasicMaterial).dispose();
    for (const d of this.decalPool) {
      (d.material as THREE.MeshBasicMaterial).dispose();
      (d.geometry as THREE.PlaneGeometry).dispose();
    }
    for (const slot of this.lightPool) slot.light.dispose();
  }
}
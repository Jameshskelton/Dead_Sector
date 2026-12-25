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

function particleGeometry(capacity:number){
  const geometry=new THREE.BufferGeometry();
  for(const [name,width] of [['position',3],['color',4],['diameter',1]] as const){
    const attribute=new THREE.BufferAttribute(new Float32Array(capacity*width),width);
    geometry.setAttribute(name,attribute.setUsage(THREE.DynamicDrawUsage));
  }
  geometry.setDrawRange(0,0);
  return geometry;
}

function particleMaterial(additive:boolean){
  const material=new THREE.PointsMaterial({
    vertexColors:true,transparent:true,opacity:additive?.9:.85,depthWrite:false,
    blending:additive?THREE.AdditiveBlending:THREE.NormalBlending,
  });
  // PointsMaterial normally uses one uniform size for the entire batch.
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float diameter;\n'+shader.vertexShader.replace('gl_PointSize = size;', 'gl_PointSize = diameter;');
  };
  return material;
}

// The GPU retains old positions beyond the live prefix. A zero draw range
// removes even the last point immediately, regardless of minimum point size.
function publish(geometry:THREE.BufferGeometry,count:number){
  geometry.setDrawRange(0,count);
  if(count)for(const key in geometry.attributes)geometry.attributes[key].needsUpdate=true;
}

export class ParticleSystem {
  private additive: THREE.Points;
  private normal: THREE.Points;
  private additiveGeo: THREE.BufferGeometry;
  private normalGeo: THREE.BufferGeometry;
  private particles: Particle[] = [];
  private live=0;
  private limit:number;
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
    this.limit=maxParticles;
    this.scene = scene;
    this.decalTex = bloodDecalTexture();

    this.additiveGeo = particleGeometry(maxParticles);
    this.normalGeo = particleGeometry(maxParticles);
    this.additive = new THREE.Points(this.additiveGeo,particleMaterial(true));
    this.normal = new THREE.Points(this.normalGeo,particleMaterial(false));
    this.additive.frustumCulled = this.normal.frustumCulled = false;
    scene.add(this.additive,this.normal);

    // Pre-allocate particle slots
    for (let i = 0; i < maxParticles; i++) {
      this.particles.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, size: 0, r: 1, g: 1, b: 1, gravity: 0, additive: false });
    }

    // Tracers
    this.tracerGeo = new THREE.BufferGeometry();
    this.tracerGeo.setDrawRange(0,0);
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

  reset():void {
    this.live=0;
    for(const t of this.tracers)t.active=false;
    for(const slot of this.lightPool)slot.life=slot.light.intensity=0;
    for(const d of this.decals)d.mesh.visible=false;
    this.decals.length=0;
    for(const geo of [this.normalGeo,this.additiveGeo,this.tracerGeo])publish(geo,0);
  }

  setDecalCap(cap: number): void {
    this.decalCap = Math.max(0,Math.min(MAX_DECALS,cap));
    while(this.decals.length>this.decalCap)this.decals.shift()!.mesh.visible=false;
  }

  get activeParticleCount(){return this.live;}

  setLimit(limit:number){
    this.limit=Math.min(this.particles.length,Math.max(0,Math.floor(limit)));
    if(this.live>this.limit){this.live=this.limit;this.update(0);}
  }

  private spawn(type: 'add' | 'normal', x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, r: number, g: number, b: number, gravity = 0): void {
    if(this.live>=this.limit)return;
    const p=this.particles[this.live++];
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.life = life; p.maxLife = life;
    p.size = size;
    p.r = r; p.g = g; p.b = b;
    p.gravity = gravity;
    p.additive = type === 'add';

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
    x+=(Math.random()-.5)*.5;
    z+=(Math.random()-.5)*.5;
    const slope=(floorAt(x+.05,z)-floorAt(x-.05,z))/.1;
    decal.mesh.position.set(x,floorAt(x,z)+.02,z);
    decal.mesh.rotation.set(-Math.PI/2,0,Math.atan(slope),'ZXY');
    decal.mesh.rotateZ(Math.random()*Math.PI*2);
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
    // The dense prefix holds only live particles. Revisit the swapped-in slot.
    for(let i=0;i<this.live;i++){
      const p=this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles[i--]=this.particles[--this.live];
        this.particles[this.live]=p;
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
      const attrs=(p.additive?this.additiveGeo:this.normalGeo).attributes;
      const index=p.additive?aCount++:nCount++;
      attrs.position.setXYZ(index,p.x,p.y,p.z);
      attrs.color.setXYZW(index,p.r,p.g,p.b,fade);
      attrs.diameter.setX(index,p.size*(.3+.7*fade));
    }
    publish(this.additiveGeo,aCount);
    publish(this.normalGeo,nCount);

    let lines=0;
    for(const t of this.tracers){
      if(!t.active)continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        continue;
      }
      const pi=6*lines++;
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
    publish(this.tracerGeo,lines*2);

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
    this.scene.remove(...this.decalPool);
    for (const slot of this.lightPool){
      this.scene.remove(slot.light);
      slot.light.dispose();
    }
  }
}
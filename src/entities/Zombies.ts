import { BossFight } from './BossFight';
import { bosses, type BossSpec } from '../systems/Bosses';
import { floorAt } from '../world/Elevation';
import * as THREE from 'three';
import type { CollisionWorld, AABB } from '../world/Collision';
import type { NavigationGrid } from '../systems/Navigation';
import type { HitboxEntry } from './WeaponSystem';

export interface ArchetypeDef {
  id: string;
  name: string;
  hp: number;
  speed: number;
  damage: number;
  attackRange: number;
  attackCooldown: number;
  scale: number;
  wave: number;
  armored?: boolean;
  isBoss?: boolean;
  isScreamer?: boolean;
  isCrawler?: boolean;
  staggerResist: number;
  elite?: boolean;
}

export const ARCHETYPES: Record<string, ArchetypeDef> = {
  shambler: { id: 'shambler', name: 'Shambler', hp: 100, speed: 1.5, damage: 12, attackRange: 1.5, attackCooldown: 1.2, scale: 1.0, wave: 1, staggerResist: 0.2, elite: false },
  runner: { id: 'runner', name: 'Runner', hp: 80, speed: 3.4, damage: 10, attackRange: 1.4, attackCooldown: 0.8, scale: 0.92, wave: 3, staggerResist: 0.15, elite: false },
  armored: { id: 'armored', name: 'Armored Soldier', hp: 300, speed: 1.35, damage: 18, attackRange: 1.6, attackCooldown: 1.4, scale: 1.08, wave: 5, armored: true, staggerResist: 0.55, elite: true },
  crawler: { id: 'crawler', name: 'Crawler', hp: 65, speed: 1.7, damage: 8, attackRange: 1.2, attackCooldown: 1.0, scale: 0.8, wave: 6, isCrawler: true, staggerResist: 0.1, elite: false },
  brute: { id: 'brute', name: 'Brute', hp: 900, speed: 1.0, damage: 45, attackRange: 2.0, attackCooldown: 2.0, scale: 1.5, wave: 8, staggerResist: 0.85, elite: true },
  screamer: { id: 'screamer', name: 'Screamer', hp: 200, speed: 1.5, damage: 10, attackRange: 1.5, attackCooldown: 1.2, scale: 0.95, wave: 10, isScreamer: true, staggerResist: 0.3, elite: true },
  boss: { id: 'boss', name: 'Breach boss', hp: 3500, speed: 1.2, damage: 60, attackRange: 2.6, attackCooldown: 2.6, scale: 1.6, wave: 5, isBoss: true, staggerResist: 1.0, elite: true },
};

export interface ZombieCallbacks {
  onAttackPlayer: (zombieId: number, damage: number, fromX: number, fromZ: number) => void;
  onZombieKilled: (zombieId: number, wasHeadshot: boolean, isMelee: boolean, pos: THREE.Vector3, archetype: string) => void;
  onBreakBarricade: (barricadeId: string, damage: number, zombieId: number) => void;
  onLink?: (nest: THREE.Vector3, boss: THREE.Vector3) => void;
  onSmash?: (pos: THREE.Vector3, radius:number, damage:number) => void;
  onSpit: (from: THREE.Vector3, to: THREE.Vector3) => void;
  onGroan: (pos: THREE.Vector3) => void;
  onFootstep: (pos: THREE.Vector3, sprint: boolean) => void;
  onBurn?: (pos:THREE.Vector3)=>void;
  onScream: (pos: THREE.Vector3) => void;
}

const SKIN_COLORS = [0xa8c890, 0xb8c8a8, 0x98b892, 0xc8b898, 0xa8b8a8, 0xb8b898];
const CLOTH_COLORS = [0x8a9a8a, 0x9a8a7a, 0x7a8a9a, 0xa8a898, 0x9a7a7a, 0x8a8a7a];

const UNIT = new THREE.BoxGeometry(1, 1, 1);
const HEAD_GEO = new THREE.SphereGeometry(1, 10, 8);
// Glowing eye band so humanoids read clearly in the dark.
const FACE_MAT = new THREE.MeshLambertMaterial({ color: 0x1a0505, emissive: 0xff2222, emissiveIntensity: 1.2 });

const materialCache = new Map<string, THREE.MeshLambertMaterial>();
function cachedMat(color: number): THREE.MeshLambertMaterial {
  const key = String(color);
  let m = materialCache.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color });
    materialCache.set(key, m);
  }
  return m;
}

interface PartRefs {
  root: THREE.Group;
  torso: THREE.Mesh;
  head: THREE.Mesh;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
}

function buildZombieBody(skinColor: number, clothColor: number, hasHelmet: boolean, bulk = 1): PartRefs {
  const root = new THREE.Group();
  const skinMat = cachedMat(skinColor);
  const clothMat = cachedMat(clothColor);
  const darkMat = cachedMat(0x2a2a24);

  // Torso: chest + belly stacked for a tapered humanoid silhouette.
  const torso = new THREE.Mesh(UNIT, clothMat);
  torso.scale.set(0.52 * bulk, 0.7, 0.32 * bulk);
  torso.position.y = 1.18;
  root.add(torso);
  const belly = new THREE.Mesh(UNIT, clothMat);
  belly.scale.set(0.42 * bulk, 0.3, 0.3 * bulk);
  belly.position.y = 0.82;
  root.add(belly);

  // Neck + rounded head + dark eye band for a readable face.
  const neck = new THREE.Mesh(UNIT, skinMat);
  neck.scale.set(0.14, 0.14, 0.14);
  neck.position.y = 1.62;
  root.add(neck);
  const head = new THREE.Mesh(HEAD_GEO, skinMat);
  head.scale.setScalar(0.18 * bulk);
  head.position.y = 1.8;
  root.add(head);
  const face = new THREE.Mesh(UNIT, FACE_MAT);
  face.scale.set(0.2, 0.05, 0.08);
  face.position.set(0, 1.82, 0.15);
  root.add(face);

  if (hasHelmet) {
    const helmet = new THREE.Mesh(UNIT, cachedMat(0x3a4034));
    helmet.scale.set(0.4 * bulk, 0.22, 0.42 * bulk);
    helmet.position.y = 1.94;
    root.add(helmet);
  }

  const makeArm = (side: number): THREE.Group => {
    const g = new THREE.Group();
    const upper = new THREE.Mesh(UNIT, clothMat);
    upper.scale.set(0.15, 0.42, 0.15); upper.position.y = -0.21; g.add(upper);
    const lower = new THREE.Mesh(UNIT, skinMat);
    lower.scale.set(0.13, 0.4, 0.13); lower.position.y = -0.62; g.add(lower);
    const hand = new THREE.Mesh(UNIT, skinMat);
    hand.scale.set(0.14, 0.14, 0.16); hand.position.y = -0.86; g.add(hand);
    g.position.set(side * 0.36 * bulk, 1.5, 0);
    root.add(g);
    return g;
  };

  const makeLeg = (side: number): THREE.Group => {
    const g = new THREE.Group();
    const thigh = new THREE.Mesh(UNIT, clothMat);
    thigh.scale.set(0.18, 0.42, 0.18); thigh.position.y = -0.21; g.add(thigh);
    const shin = new THREE.Mesh(UNIT, clothMat);
    shin.scale.set(0.15, 0.4, 0.15); shin.position.y = -0.62; g.add(shin);
    const foot = new THREE.Mesh(UNIT, darkMat);
    foot.scale.set(0.17, 0.12, 0.3); foot.position.set(0, -0.86, 0.07); g.add(foot);
    g.position.set(side * 0.17 * bulk, 0.78, 0);
    root.add(g);
    return g;
  };

  const armL = makeArm(-1);
  const armR = makeArm(1);
  return { root, torso, head, armL, armR, legL: makeLeg(-1), legR: makeLeg(1) };
}

export interface Zombie {
  id: number;
  def: ArchetypeDef;
  parts: PartRefs;
  pos: THREE.Vector3;
  prevPos: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  state: 'spawn' | 'pursue' | 'attack' | 'stagger' | 'dying' | 'climb' | 'search';
  stateTimer: number;
  animPhase: number;
  basePace: number;
  speedMod: number;
  speedModTimer: number;
  burns: {amount:number; remaining:number}[];
  flinch: number;
  deathTime: number;
  killByHeadshot: boolean;
  killByMelee: boolean;
  groanTimer: number;
  footTimer: number;
  screamTimer: number;
  attackCooldown: number;
  staggerVel: THREE.Vector3;
  active: boolean;
  hitbox: HitboxEntry;
  spawnY: number;
  hasHelmet: boolean;
}

const TMP = new THREE.Vector3();
const SEP_CELL = 1.2;

export class ZombieSystem {
  readonly fight: BossFight;
  private zombies: Zombie[] = [];
  private nextId = 1;
  private callbacks: ZombieCallbacks;
  private scene: THREE.Scene;
  private animDistance = 60;
  private buckets:Zombie[][]=[];
  private sepGrid = new Map<number, Zombie[]>();

  constructor(callbacks: ZombieCallbacks, scene: THREE.Scene) {
    this.callbacks = callbacks;
    this.scene = scene;
    this.fight = new BossFight(scene);
  }

  setAnimDistance(d: number): void {
    this.animDistance = d;
  }

  nearby(x:number,z:number,radius:number): number {
    let count = 0;
    for (const enemy of this.zombies) {
      if (!enemy.active || enemy.state === 'dying') continue;
      const dx = enemy.pos.x-x, dz = enemy.pos.z-z;
      if (dx*dx+dz*dz < radius*radius) count++;
    }
    return count;
  }

  get activeCount(): number {
    let n = 0;
    for (const z of this.zombies) if (z.active && z.state !== 'dying') n++;
    return n;
  }

  private acquire(def: ArchetypeDef, x: number, z: number): Zombie {
    // Reuse a dead/inactive zombie slot
    for (const zz of this.zombies) {
      if (!zz.active) {
        this.reconfigure(zz, def, x, z);
        return zz;
      }
    }
    const nz = this.makeZombie(def, x, z);
    this.zombies.push(nz);
    return nz;
  }

  private makeZombie(def: ArchetypeDef, x: number, z: number): Zombie {
    const skin = SKIN_COLORS[Math.floor(Math.random() * SKIN_COLORS.length)];
    const cloth = CLOTH_COLORS[Math.floor(Math.random() * CLOTH_COLORS.length)];
    const hasHelmet = !!(def.armored || def.isBoss);
    const bulk = def.isBoss ? 1.3 : def.elite ? 1.2 : def.id === 'crawler' ? 0.8 : 1;
    const parts = buildZombieBody(skin, cloth, hasHelmet, bulk);
    // Attach the visual to the scene — without this zombies are invisible
    // (hitboxes still exist, so they would be shootable but unseen).
    parts.root.scale.setScalar(def.scale);
    parts.root.position.set(x, 0, z);
    this.scene.add(parts.root);
    const id = this.nextId++;
    const hp = def.hp;
    return {
      id,
      def,
      parts,
      pos: new THREE.Vector3(x, 0, z),
      prevPos: new THREE.Vector3(x, 0, z),
      yaw: Math.random() * Math.PI * 2,
      hp,
      maxHp: hp,
      state: 'spawn',
      stateTimer: 0,
      animPhase: Math.random() * Math.PI * 2,
      basePace: 1,
      speedMod: 1,
      speedModTimer: 0,
      burns: [],
      flinch: 0,
      deathTime: 0,
      killByHeadshot: false,
      killByMelee: false,
      groanTimer: 1 + Math.random() * 4,
      footTimer: 0,
      screamTimer: 3 + Math.random() * 3,
      attackCooldown: 0,
      staggerVel: new THREE.Vector3(),
      active: true,
      hitbox: { id, head: { x, y: 1.72 * def.scale, z }, body: [{ x, y: 1.25 * def.scale, z }, { x, y: 0.95 * def.scale, z }, { x, y: 0.55 * def.scale, z }], radius: 0.3 * def.scale },
      spawnY: 0,
      hasHelmet,
    };
  }

  private reconfigure(z: Zombie, def: ArchetypeDef, x: number, z2: number): void {
    const rebuild = z.def.isBoss || def.isBoss || z.def.elite !== def.elite;
    z.def = def;
    z.pos.set(x, 0, z2);
    z.prevPos.set(x, 0, z2);
    z.yaw = Math.random() * Math.PI * 2;
    z.hp = def.hp;
    z.maxHp = def.hp;
    z.state = 'spawn';
    z.stateTimer = 0;
    z.animPhase = Math.random() * Math.PI * 2;
    z.speedMod = 1;
    z.speedModTimer = 0;
    z.burns.length = 0;
    z.flinch = 0;
    z.deathTime = 0;
    z.killByHeadshot = false;
    z.killByMelee = false;
    z.groanTimer = 1 + Math.random() * 4;
    z.footTimer = 0;
    z.screamTimer = 3 + Math.random() * 3;
    z.attackCooldown = 0;
    z.staggerVel.set(0, 0, 0);
    z.active = true;
    z.spawnY = 0;
    // Rebuild visual if helmet presence differs (swap the scene attachment too)
    const hasHelmet = !!(def.armored || def.isBoss);
    if (rebuild || hasHelmet !== z.hasHelmet) {
      this.scene.remove(z.parts.root);
      const skin = SKIN_COLORS[Math.floor(Math.random() * SKIN_COLORS.length)];
      const cloth = CLOTH_COLORS[Math.floor(Math.random() * CLOTH_COLORS.length)];
      z.parts = buildZombieBody(skin, cloth, hasHelmet,def.isBoss ? 1.3 : def.elite ? 1.2 : 1);
      z.hasHelmet = hasHelmet;
      this.scene.add(z.parts.root);
    }
    z.parts.root.scale.setScalar(def.scale);
    z.parts.root.visible = true;
  }

  spawn(archetypeId: string, x: number, z: number, hpScale = 1, speedScale = 1, spec:BossSpec = bosses[2]): Zombie | null {
    if (archetypeId==='boss' && this.fight.status) return null;
    const def = archetypeId==='boss' ? {...ARCHETYPES.boss,...spec} : ARCHETYPES[archetypeId];
    if (!def) return null;
    const zb = this.acquire(def, x, z);
    zb.pos.y = floorAt(x,z);
    if (hpScale !== 1) {
      zb.hp = Math.round(zb.hp * hpScale);
      zb.maxHp = zb.hp;
    }
    zb.basePace = speedScale;
    if (def.isBoss) this.fight.start(zb,spec);
    return zb;
  }

  ignite(id:number,amount:number) {
    const target = this.zombies.find(z=>z.active && z.id===id && z.state!=='dying');
    if (!target) return;
    const last = target.burns.at(-1);
    if (last && last.remaining === 3) last.amount += amount;
    else target.burns.push({amount,remaining:3});
  }

  /** Apply damage. Returns true if the zombie died from this hit. */
  damage(id: number, damage: number, isHead: boolean, fromX: number, fromZ: number, isMelee = false): boolean {
    const z = this.zombies.find((zz) => zz.id === id && zz.active && zz.state !== 'dying');
    if (!z) return false;

    let dmg = damage * this.fight.multiplier(z,isHead,fromX,fromZ);
    if (z.def.armored && !isHead) dmg *= 0.35; // armored: body shots heavily reduced
    if (isHead && !isMelee) dmg *= 1; // headshot multiplier already applied by WeaponSystem

    z.hp -= dmg;
    z.flinch = (isHead ? 0.32 : 0.17) * (1 - z.def.staggerResist);

    // Stagger chance based on damage and stagger resistance
    const staggerChance = Math.min(0.9, (dmg / z.maxHp) * 6) * (1 - z.def.staggerResist);
    if (z.hp > 0 && Math.random() < staggerChance) {
      z.state = 'stagger';
      z.stateTimer = 0.35 + Math.random() * 0.25;
      const dx = z.pos.x - fromX;
      const dz = z.pos.z - fromZ;
      const len = Math.hypot(dx, dz) || 1;
      z.staggerVel.set((dx / len) * 2.5, 0, (dz / len) * 2.5);
    }

    if (z.hp <= 0) {
      this.kill(z, isHead, isMelee);
      return true;
    }
    return false;
  }

  private kill(z: Zombie, wasHeadshot: boolean, isMelee: boolean): void {
    if (z.def.isBoss) this.fight.reset();
    z.state = 'dying';
    z.stateTimer = 0;
    z.deathTime = 0;
    z.killByHeadshot = wasHeadshot;
    z.killByMelee = isMelee;
    z.hp = 0;
    this.callbacks.onZombieKilled(z.id, wasHeadshot, isMelee, z.pos.clone(), z.def.id);
  }

  /** Shockwave power-up: kill all standard (non-boss) zombies. */
  killAllStandard(): number {
    let killed = 0;
    for (const z of this.zombies) {
      if (z.active && !z.def.isBoss && z.state !== 'dying') {
        this.kill(z, false, false);
        killed++;
      }
    }
    return killed;
  }

  clearAll(): void {
    this.fight.reset();
    for (const z of this.zombies) {
      z.active = false;
      z.parts.root.visible = false;
    }
    this.sepGrid.clear();
  }

  nearestVisible(p:THREE.Vector3,range:number,world:CollisionWorld,skipBoss:boolean) {
    let best:Zombie | undefined;
    for(const z of this.zombies) {
      if(!z.active || z.state==='dying' || (skipBoss && z.def.isBoss)) continue;
      const d=z.pos.distanceTo(p);
      if(d>=range || !world.clearSegment(p.x,p.y+0.85,p.z,z.pos.x-p.x,z.pos.y-p.y,z.pos.z-p.z)) continue;
      best=z;
      range=d;
    }
    return best;
  }

  getHitboxes(): HitboxEntry[] {
    const out: HitboxEntry[] = [];
    for (const z of this.zombies) {
      if (!z.active || z.state === 'dying') continue;
      out.push(z.hitbox);
    }
    return out;
  }

  /** Info for debug overlay. */
  debugInfo(): Array<{ id: number; def: string; hp: number; state: string; x: number; z: number }> {
    return this.zombies.filter((z) => z.active && z.state !== 'dying').map((z) => ({
      id: z.id, def: z.def.id, hp: z.hp, state: z.state, x: z.pos.x, z: z.pos.z,
    }));
  }

  update(dt: number, ctx: {
    playerX: number; playerZ: number; playerY?: number;
    velocity?: THREE.Vector3; siege?: boolean;
    nav: NavigationGrid;
    collision: CollisionWorld;
    barricadeBoxes: Array<{ id: string; box: AABB; alive: boolean }>;
    time: number;
  }): void {
    // Arena spans fewer than 1024 cells per axis. Pool occupied buckets
    // and store references so neighbor lookup never scans the entire horde.
    this.sepGrid.clear();
    let used=0;
    for(const z of this.zombies){
      if(!z.active || z.state==='dying') continue;
      const key=Math.floor(z.pos.x/SEP_CELL)+1024*Math.floor(z.pos.z/SEP_CELL);
      let bucket=this.sepGrid.get(key);
      if(!bucket){
        bucket=this.buckets[used++] ??= [];
        bucket.length=0;
        this.sepGrid.set(key,bucket);
      }
      bucket.push(z);
    }

    for (const z of this.zombies) {
      if (!z.active) {
        z.parts.root.visible = false;
        continue;
      }
      if (z.burns.length && z.state !== 'dying') {
        for (const burn of z.burns) {
          z.hp -= burn.amount*Math.min(dt,burn.remaining)/3;
          burn.remaining -= dt;
        }
        while (z.burns.length && z.burns[0].remaining <= 0) z.burns.shift();
        if (z.hp <= 0) this.kill(z,false,false);
        else if (Math.floor(ctx.time*6)!==Math.floor((ctx.time-dt)*6)) this.callbacks.onBurn?.(z.pos);
      }
      this.updateZombie(z, dt, ctx);
      z.parts.torso.rotation.x = -z.flinch;
      z.flinch *= Math.exp(-dt * 15);
    }
  }

  private updateZombie(z: Zombie, dt: number, ctx: {
    playerX: number; playerZ: number; playerY?: number;
    velocity?: THREE.Vector3; siege?: boolean;
    nav: NavigationGrid;
    collision: CollisionWorld;
    barricadeBoxes: Array<{ id: string; box: AABB; alive: boolean }>;
    time: number;
  }): void {
    const { playerX, playerZ, nav, collision, barricadeBoxes } = ctx;
    z.attackCooldown -= dt;
    z.speedModTimer -= dt;
    if (z.speedModTimer <= 0 && z.speedMod !== 1) z.speedMod = 1;

    // --- Spawn state: rise from ground ---
    if (z.state === 'spawn') {
      z.stateTimer += dt;
      const t = Math.min(1, z.stateTimer / 1.1);
      z.spawnY = -2.2 * (1 - t);
      z.parts.root.position.set(z.pos.x, z.pos.y + z.spawnY, z.pos.z);
      z.parts.root.rotation.set(0.4 * (1 - t), z.yaw, 0);
      this.updateHitbox(z);
      if (t >= 1) {
        z.state = 'pursue';
        z.spawnY = 0;
      }
      return;
    }

    // --- Dying state: fall + sink ---
    if (z.state === 'dying') {
      z.deathTime += dt;
      const t = Math.min(1, z.deathTime / 0.7);
      const ease = t * t;
      z.parts.root.rotation.set(-1.5 * ease, z.yaw, 0);
      z.parts.root.position.set(z.pos.x, z.pos.y - 0.15 * ease, z.pos.z);
      if (z.deathTime > 2.6) {
        z.parts.root.position.y -= (z.deathTime - 2.6) * 0.8;
        if (z.deathTime > 3.6) {
          z.active = false;
          z.parts.root.visible = false;
        }
      }
      return;
    }

    // --- Stagger state ---
    if (z.state === 'stagger') {
      z.stateTimer -= dt;
      z.pos.addScaledVector(z.staggerVel, dt);
      z.staggerVel.multiplyScalar(Math.max(0, 1 - dt * 4));
      this.resolveZombieCollision(z, collision);
      const wobble = Math.sin(z.stateTimer * 30) * 0.3;
      z.parts.root.rotation.set(wobble, z.yaw, z.stateTimer > 0 ? wobble * 0.5 : 0);
      z.parts.root.position.set(z.pos.x, z.pos.y, z.pos.z);
      if (z.stateTimer <= 0) z.state = 'pursue';
      this.updateHitbox(z);
      return;
    }

    // --- Distance to player ---
    const dxp = playerX - z.pos.x;
    const dzp = playerZ - z.pos.z;
    const elevation = (ctx.playerY ?? 0) - z.pos.y;
    const distToPlayer = Math.hypot(dxp, dzp);
    const inReach = Math.abs(elevation) < 1.4 && distToPlayer < z.def.attackRange &&
      this.clearPath(z, dxp, dzp, elevation, collision);

    // --- Screamer: periodic scream boosts nearby zombies ---
    if (z.def.isScreamer) {
      z.screamTimer -= dt;
      if (z.screamTimer <= 0) {
        z.screamTimer = 6 + Math.random() * 4;
        this.callbacks.onScream(z.pos.clone());
        for (const other of this.zombies) {
          if (!other.active || other === z || other.state === 'dying') continue;
          if (other.pos.distanceTo(z.pos) < 14) {
            other.speedMod = 1.5;
            other.speedModTimer = 4;
          }
        }
      }
    }

    if (z.def.isBoss && this.fight.update(dt,TMP.set(playerX,ctx.playerY ?? 0,playerZ),collision,this.callbacks)) {
      const action=this.fight.status?.action;
      this.animateWalk(z,dt,action==='charge'?4:0);
      z.parts.root.rotation.x=action==='stunned'?0.52:action==='aim'?0.24:0;
      if(action==='slam' || action==='aim') z.parts.armR.rotation.x=-2.8;
      if(action==='slam' || action==='seed') z.parts.armL.rotation.x=-2.8;
      if(action==='charge') {
        for(const other of this.zombies) {
          if(other.active && !other.def.isBoss && other.state!=='dying' && other.pos.distanceTo(z.pos)<1.1)
            this.damage(other.id,500,false,z.pos.x,z.pos.z);
        }
      }
      this.updateHitbox(z);
      return;
    }

    // --- Attack player ---
    if (inReach && z.state !== 'attack' && z.attackCooldown <= 0) {
      z.state = 'attack';
      z.stateTimer = 0;
    }

    if (z.state === 'attack') {
      z.stateTimer += dt;
      // Face the player
      z.yaw = Math.atan2(dxp, dzp);
      const windup = 0.35;
      if (z.stateTimer >= windup) {
        if (inReach) this.callbacks.onAttackPlayer(z.id, z.def.damage, z.pos.x, z.pos.z);
        z.attackCooldown = z.def.attackCooldown;
        z.state = 'pursue';
        z.stateTimer = 0;
      }
      // Lunge animation
      const lunge = Math.sin(Math.min(1, z.stateTimer / windup) * Math.PI) * 0.4;
      z.parts.root.rotation.set(0, z.yaw, 0);
      z.parts.root.position.set(z.pos.x + Math.sin(z.yaw) * lunge, z.pos.y, z.pos.z + Math.cos(z.yaw) * lunge);
      this.animateWalk(z, dt, 0);
      this.updateHitbox(z);
      return;
    }

    // --- Pursue: follow flow field ---
    z.state = 'pursue';
    let moveX = 0;
    let moveZ = 0;
    z.prevPos.copy(z.pos);

    const flow = nav.sample(z.pos.x, z.pos.z);
    // In open space, runners lead moving targets and the outer ranks fan out.
    // Keep the flow field at corners and doors instead of steering into cover.
    if (!inReach && distToPlayer > 0 && distToPlayer < 9 && !flow?.atBarricade &&
        Math.abs(elevation) < 1 && this.clearPath(z,dxp,dzp,elevation,collision)) {
      const lead = z.def.id === 'runner' ? Math.min(0.55,distToPlayer*0.065) : 0;
      const flank = z.def.id === 'shambler' ? (z.id%3-1)*Math.min(1.6,Math.max(0,distToPlayer-2)*0.38) : 0;
      const tx = dxp + (ctx.velocity?.x ?? 0)*lead - dzp/distToPlayer*flank;
      const tz = dzp + (ctx.velocity?.z ?? 0)*lead + dxp/distToPlayer*flank;
      if ((!lead && !flank) || this.clearPath(z,tx,tz,elevation,collision)) {
        moveX = tx;
        moveZ = tz;
      } else {
        moveX = dxp;
        moveZ = dzp;
      }
    } else if (flow && !inReach) {
      // If flow says we're at a barricade cell and close to one, break it instead of wedging
      let brokeBarricade = false;
      if (flow.atBarricade) {
        for (const bb of barricadeBoxes) {
          if (!bb.alive) continue;
          const cx = Math.max(bb.box.minX, Math.min(z.pos.x, bb.box.maxX));
          const cz = Math.max(bb.box.minZ, Math.min(z.pos.z, bb.box.maxZ));
          const d = Math.hypot(z.pos.x - cx, z.pos.z - cz);
          if (d < 1.5 && z.attackCooldown <= 0) {
            this.callbacks.onBreakBarricade(bb.id, z.def.damage * (ctx.siege ? 4 : 2.5), z.id);
            z.attackCooldown = 1.0;
            brokeBarricade = true;
            break;
          }
        }
      }
      if (!brokeBarricade) {
        moveX = flow.dx;
        moveZ = flow.dz;
      }
    } else if (inReach) {
      // Close enough: just face player, no movement
      z.yaw = Math.atan2(dxp, dzp);
    }

    // If no flow available (unreachable), wander toward player directly
    if (moveX === 0 && moveZ === 0 && !inReach) {
      const len = distToPlayer || 1;
      moveX = dxp / len;
      moveZ = dzp / len;
    }

    const desired = Math.hypot(moveX,moveZ);
    if (desired > 0) { moveX /= desired; moveZ /= desired; }

    // Separation from nearby zombies
    let sepX = 0;
    let sepZ = 0;
    const cx = Math.floor(z.pos.x / SEP_CELL);
    const cz = Math.floor(z.pos.z / SEP_CELL);
    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        const arr = this.sepGrid.get(cx+ox+1024*(cz+oz));
        if (!arr) continue;
        for (const other of arr) {
          if (other===z || !other.active || other.state==='dying') continue;
          const sx = z.pos.x - other.pos.x;
          const sz = z.pos.z - other.pos.z;
          const d2 = sx * sx + sz * sz;
          const minD = 0.85;
          if (d2 < minD * minD && d2 > 0.0001) {
            const d = Math.sqrt(d2);
            // Cap the push: separation must never outvote the flow field,
            // or stacked zombies deadlock against walls and props.
            const push = Math.min(minD - d, 0.6);
            sepX += (sx / d) * push;
            sepZ += (sz / d) * push;
          }
        }
      }
    }
    moveX += sepX * 1.0;
    moveZ += sepZ * 1.0;

    const mlen = Math.hypot(moveX, moveZ);
    const speed = z.def.speed * (z.def.isBoss && this.fight.status?.phase===3 ? 1.65 : 1) * z.basePace * z.speedMod * (z.def.isCrawler ? 1.15 : 1);
    if (mlen > 0.001) {
      const vx = (moveX / mlen) * speed;
      const vz = (moveZ / mlen) * speed;
      const beforeX = z.pos.x;
      const beforeZ = z.pos.z;
      z.pos.x += vx * dt;
      z.pos.z += vz * dt;
      this.resolveZombieCollision(z, collision);
      // Wedged fallback: if the flow move was mostly cancelled by
      // collision, pick the neighboring cell with the lowest flow dist
      // (scored BEFORE resolve — the resolved position stays in the
      // current cell, so scoring after resolve ties forever) and step
      // one frame toward it. Sliding along a face temporarily raises
      // nav.dist, so this must be a neighbor search, not a dist
      // comparison against the current cell.
      const moved = Math.hypot(z.pos.x - beforeX, z.pos.z - beforeZ);
      if (moved < speed * dt * 0.5) {
        const curIdx = nav.cellIndex(beforeX, beforeZ);
        if (curIdx >= 0) {
          const cx = curIdx % nav.cols;
          const cz = Math.floor(curIdx / nav.cols);
          const dirs: Array<[number, number]> = [
            [1, 0], [-1, 0], [0, 1], [0, -1],
            [1, 1], [-1, -1], [1, -1], [-1, 1],
          ];
          const scored: Array<{ dx: number; dz: number; d: number }> = [];
          for (const [dx, dz] of dirs) {
            const nx = cx + dx;
            const nz = cz + dz;
            if (nx < 0 || nx >= nav.cols || nz < 0 || nz >= nav.rows) continue;
            const ni = nz * nav.cols + nx;
            if (nav.blocked[ni] || nav.dist[ni] === 65535) continue;
            scored.push({ dx, dz, d: nav.dist[ni] });
          }
          scored.sort((a, b) => a.d - b.d);
          for (const cand of scored) {
            const len = Math.hypot(cand.dx, cand.dz) || 1;
            const savedX = z.pos.x;
            const savedZ = z.pos.z;
            z.pos.x = beforeX + (cand.dx / len) * speed * dt;
            z.pos.z = beforeZ + (cand.dz / len) * speed * dt;
            this.resolveZombieCollision(z, collision);
            if (Math.hypot(z.pos.x - beforeX, z.pos.z - beforeZ) > 0.001) break;
            z.pos.x = savedX;
            z.pos.z = savedZ;
          }
        }
      }
      // Smooth yaw toward movement direction
      const targetYaw = Math.atan2(vx, vz);
      let dy = targetYaw - z.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      z.yaw += dy * Math.min(1, dt * 8);

      // Footsteps
      z.footTimer -= dt;
      if (z.footTimer <= 0) {
        z.footTimer = 0.45 / (speed * 0.4);
        this.callbacks.onFootstep(z.pos, speed > 2.5);
      }
    }

    // Groans
    z.groanTimer -= dt;
    if (z.groanTimer <= 0) {
      z.groanTimer = 2.5 + Math.random() * 5;
      this.callbacks.onGroan(z.pos);
    }

    // Animation
    const animActive = z.pos.distanceTo(TMP.set(ctx.playerX, 0, ctx.playerZ)) < this.animDistance;
    this.animateWalk(z, dt, animActive ? speed : 0);
    this.updateHitbox(z);
  }

  private clearPath(z:Zombie,dx:number,dz:number,dy:number,world:CollisionWorld) {
    return world.clearSegment(z.pos.x,z.pos.y+0.85,z.pos.z,dx,dy,dz);
  }

  private resolveZombieCollision(z: Zombie, collision: CollisionWorld): void {
    const r = z.def.isBoss ? 0.38 : 0.38 * z.def.scale;
    const resolved = collision.resolve(z.pos.x, z.pos.y, z.pos.z, r, 1.6, z.prevPos.x, z.prevPos.z);
    z.pos.x = resolved.x;
    z.pos.z = resolved.z;
    z.pos.y = floorAt(z.pos.x, z.pos.z);
  }

  private updateHitbox(z: Zombie): void {
    const s = z.def.scale;
    const hb = z.hitbox;
    hb.id = z.id;
    hb.head.x = z.pos.x;
    hb.head.y = (1.72) * s + z.spawnY + z.pos.y;
    hb.head.z = z.pos.z;
    hb.body[0].x = z.pos.x;
    hb.body[0].y = (1.25) * s + z.spawnY + z.pos.y;
    hb.body[0].z = z.pos.z;
    hb.body[1].x = z.pos.x;
    hb.body[1].y = (0.95) * s + z.spawnY + z.pos.y;
    hb.body[1].z = z.pos.z;
    hb.body[2].x = z.pos.x;
    hb.body[2].y = (0.55) * s + z.spawnY + z.pos.y;
    hb.body[2].z = z.pos.z;
    hb.radius = 0.3 * s;
    // Keep the tall boss's head target aligned with its moving mesh,
    // particularly during the Butcher's deep stagger.
    if (z.def.isBoss) {
      const head=z.parts.head.getWorldPosition(TMP);
      hb.head.x=head.x;
      hb.head.y=head.y;
      hb.head.z=head.z;
    }
  }

  private animateWalk(z: Zombie, dt: number, speed: number): void {
    const root = z.parts.root;
    root.position.x = z.pos.x;
    root.position.z = z.pos.z;
    root.position.y = z.pos.y + z.spawnY;
    root.rotation.y = z.yaw;

    if (speed <= 0) {
      // Idle pose
      root.rotation.x = 0;
      z.parts.armL.rotation.x = -1.1;
      z.parts.armR.rotation.x = -1.1;
      z.parts.armL.rotation.z = 0.15;
      z.parts.armR.rotation.z = -0.15;
      return;
    }

    z.animPhase += dt * (3 + speed * 2.2);
    const phase = z.animPhase;
    const amp = Math.min(1, speed / 2.5);
    const swing = 0.55 * amp;

    // Legs
    z.parts.legL.rotation.x = Math.sin(phase) * swing;
    z.parts.legR.rotation.x = Math.sin(phase + Math.PI) * swing;

    // Arms: zombie pose (raised forward) with sway
    z.parts.armL.rotation.x = -1.15 + Math.sin(phase * 0.5) * 0.15;
    z.parts.armR.rotation.x = -1.15 + Math.sin(phase * 0.5 + Math.PI) * 0.15;
    z.parts.armL.rotation.z = 0.2 + Math.sin(phase) * 0.1;
    z.parts.armR.rotation.z = -0.2 + Math.sin(phase + Math.PI) * 0.1;

    // Torso lean + bob
    const lean = 0.18 + amp * 0.18;
    root.rotation.x = lean;
    root.position.y = z.pos.y + z.spawnY + Math.abs(Math.sin(phase)) * 0.04 * amp;

    // Crawler: low profile
    if (z.def.isCrawler) {
      root.rotation.x = 0.9;
      root.position.y = z.pos.y + z.spawnY - 0.35;
      z.parts.armL.rotation.x = -0.6 + Math.sin(phase) * 0.3;
      z.parts.armR.rotation.x = -0.6 + Math.sin(phase + Math.PI) * 0.3;
    }
  }
}
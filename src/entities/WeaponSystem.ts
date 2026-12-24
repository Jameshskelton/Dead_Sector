import * as THREE from 'three';
import type { InputState } from '../core/Input';
import type { CollisionWorld } from '../world/Collision';
import type { Player } from './Player';
import { WEAPONS, reforgeStats, type WeaponDef } from './weapons';
import { buildWeaponModel, applyReforgeGlow, type WeaponRig } from './WeaponModels';

export interface HitboxEntry {
  id: number;
  head: { x: number; y: number; z: number };
  body: Array<{ x: number; y: number; z: number }>;
  radius: number;
}

export interface WeaponEvents {
  onHit: (zombieId: number, damage: number, isHead: boolean, hitPoint: THREE.Vector3) => void;
  onFire: (soundId: string, origin: THREE.Vector3, dir: THREE.Vector3, weaponId: string) => void;
  onMuzzleFlash: (origin: THREE.Vector3, dir: THREE.Vector3, color: number) => void;
  onTracer: (from: THREE.Vector3, to: THREE.Vector3, color: number) => void;
  onShell: (pos: THREE.Vector3, vel: THREE.Vector3) => void;
  onWallImpact: (point: THREE.Vector3, normal: { x: number; y: number; z: number }) => void;
  onMeleeSwing: () => void;
  onMeleeHit: (zombieId: number, damage: number) => void;
  onGrenade: (pos: THREE.Vector3, vel: THREE.Vector3) => void;
  onEmptyClick: () => void;
  onReloadStart: (weaponId: string) => void;
  onShotgunEmpty: () => void;
}

interface OwnedWeapon {
  def: WeaponDef;
  mag: number;
  reserve: number;
  tier: number;
}

interface Projectile {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  active: boolean;
}

interface Grenade {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fuse: number;
  active: boolean;
}

const TMP_V1 = new THREE.Vector3();
const TMP_V2 = new THREE.Vector3();
const TMP_DIR = new THREE.Vector3();

function raySphere(ro: THREE.Vector3, rd: THREE.Vector3, center: THREE.Vector3, radius: number): number | null {
  TMP_V1.copy(center).sub(ro);
  const tca = TMP_V1.dot(rd);
  if (tca < 0) return null;
  const d2 = TMP_V1.lengthSq() - tca * tca;
  const r2 = radius * radius;
  if (d2 > r2) return null;
  const thc = Math.sqrt(r2 - d2);
  const t0 = tca - thc;
  return t0 >= 0 ? t0 : tca + thc;
}

export class WeaponSystem {
  readonly rigRoot: THREE.Group;
  private rigs = new Map<string, WeaponRig>();
  private owned: OwnedWeapon[] = [];
  private currentIndex = 0;
  private fireTimer = 0;
  private reloadTimer = 0;
  private switchTimer = 0;
  private adsT = 0;
  private adsTarget = 0;
  private swayX = 0;
  private swayY = 0;
  private kick = 0;
  private slideOffset = 0;
  private slideTarget = 0;
  private magDrop = 0;
  private handleOffset = 0;
  private meleeTimer = 0;
  private events: WeaponEvents;
  private projectiles: Projectile[] = [];
  private grenades: Grenade[] = [];
  reloadSpeedMult = 1;
  fireRateMult = 1;
  damageMult = 1;

  adsFovMult = 0.72;
  private playerRef: Player | null = null;
  private collisionRef: CollisionWorld | null = null;
  private getHitboxes: (() => HitboxEntry[]) | null = null;

  constructor(events: WeaponEvents) {
    this.events = events;
    this.rigRoot = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      this.projectiles.push({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, active: false });
    }
    for (let i = 0; i < 3; i++) {
      this.grenades.push({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), fuse: 0, active: false });
    }
  }

  get current(): OwnedWeapon | null {
    return this.owned[this.currentIndex] ?? null;
  }

  get ownedWeapons(): ReadonlyArray<OwnedWeapon> {
    return this.owned;
  }

  reset(player: Player, collision: CollisionWorld, getHitboxes: () => HitboxEntry[]): void {
    this.playerRef = player;
    this.collisionRef = collision;
    this.getHitboxes = getHitboxes;
    this.owned = [
      { def: WEAPONS.m9, mag: WEAPONS.m9.magSize, reserve: 60, tier: 0 },
      { def: WEAPONS.knife, mag: 0, reserve: 0, tier: 0 },
    ];
    this.currentIndex = 0;
    this.fireTimer = 0;
    this.reloadTimer = 0;
    this.switchTimer = 0;
    this.adsT = 0;
    this.adsTarget = 0;
    this.kick = 0;
    this.meleeTimer = 0;
    for (const p of this.projectiles) p.active = false;
    for (const g of this.grenades) g.active = false;
    this.attachRig(this.current!.def.id);
  }

  private attachRig(weaponId: string): void {
    // Remove old rig
    if (this.playerRef) {
      for (const [, rig] of this.rigs) {
        if (rig.group.parent === this.playerRef.camera) this.playerRef.camera.remove(rig.group);
      }
    }
    let rig = this.rigs.get(weaponId);
    if (!rig) {
      rig = buildWeaponModel(WEAPONS[weaponId].model);
      this.rigs.set(weaponId, rig);
    }
    const tier = this.owned.find((w) => w.def.id === weaponId)?.tier ?? 0;
    if (tier > 0) applyReforgeGlow(rig, tier);
    rig.group.position.set(0.16, -0.19, -0.32);
    rig.group.rotation.set(0, 0, 0);
    rig.group.visible = true;
    this.playerRef!.camera.add(rig.group);
  }

  switchTo(index: number): boolean {
    if (index < 0 || index >= this.owned.length || index === this.currentIndex) return false;
    this.currentIndex = index;
    this.switchTimer = 0.28;
    this.reloadTimer = 0;
    this.adsTarget = 0;
    this.attachRig(this.current!.def.id);
    return true;
  }

  cycleWeapon(dir: number): void {
    const n = this.owned.length;
    if (n < 2) return;
    const idx = (this.currentIndex + (dir > 0 ? 1 : n - 1)) % n;
    this.switchTo(idx);
  }

  /** Add a weapon to the player (wall buy / mystery crate). Returns true if new. */
  addWeapon(weaponId: string, tier = 0): boolean {
    const existing = this.owned.find((w) => w.def.id === weaponId);
    if (existing) {
      // Refill ammo instead
      existing.mag = this.scaledMagSize(existing);
      existing.reserve = Math.min(existing.def.reserveMax, existing.reserve + existing.def.magSize * 2);
      return false;
    }
    const def = WEAPONS[weaponId];
    if (!def) return false;
    this.owned.push({ def, mag: def.magSize, reserve: Math.floor(def.reserveMax * 0.5), tier });
    this.switchTo(this.owned.length - 1);
    return true;
  }

  private scaledMagSize(w: OwnedWeapon): number {
    const stats = reforgeStats(w.tier);
    return Math.ceil(w.def.magSize * (stats?.magMult ?? 1));
  }

  /** Full ammo resupply (power-up / ammo pack on all weapons). */
  resupplyAll(): void {
    for (const w of this.owned) {
      w.mag = this.scaledMagSize(w);
      w.reserve = w.def.reserveMax;
    }
  }

  /** Reforge the currently equipped weapon. Returns new tier or -1 if maxed/failed. */
  reforgeCurrent(): number {
    const w = this.current;
    if (!w || w.def.fireMode === 'melee') return -1;
    if (w.tier >= 3) return -1;
    const tier = w.tier + 1;
    w.tier = tier;
    // Reforge also tops up the mag
    w.mag = this.scaledMagSize(w);
    const rig = this.rigs.get(w.def.id);
    if (rig) applyReforgeGlow(rig, tier);
    return tier;
  }

  snapshot() {
    const w = this.current;
    if (!w) return null;
    const stats = reforgeStats(w.tier);
    return {
      name: stats ? `${w.def.name} ${stats.name}` : w.def.name,
      mag: w.mag,
      reserve: w.reserve,
      magMax: this.scaledMagSize(w),
      ads: this.adsT > 0.5,
      weaponId: w.def.id,
      tier: w.tier,
    };
  }

  update(dt: number, input: InputState, player: Player, collision: CollisionWorld): void {
    this.playerRef = player;
    this.collisionRef = collision;
    const w = this.current;
    if (!w) return;

    // --- ADS ---
    this.adsTarget = input.mouse.right && w.def.fireMode !== 'melee' ? 1 : 0;
    this.adsT += (this.adsTarget - this.adsT) * Math.min(1, dt * 12);

    // --- FOV ---
    const baseFov = player.camera.userData.baseFov ?? 80;
    const targetFov = baseFov * (1 - (1 - this.adsFovMult) * this.adsT);
    if (Math.abs(player.camera.fov - targetFov) > 0.01) {
      player.camera.fov += (targetFov - player.camera.fov) * Math.min(1, dt * 12);
      player.camera.updateProjectionMatrix();
    }

    // --- Timers ---
    this.fireTimer -= dt;
    this.switchTimer -= dt;
    this.meleeTimer -= dt;
    this.slideTarget *= Math.max(0, 1 - dt * 14);
    this.kick *= Math.max(0, 1 - dt * 10);

    // --- Reload animation state ---
    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      const t = 1 - this.reloadTimer / w.def.reloadTime;
      // Mag drops out then back in; handle cycles
      if (t < 0.45) this.magDrop = t / 0.45;
      else if (t < 0.7) this.magDrop = 1 - (t - 0.45) / 0.25;
      else this.magDrop = 0;
      this.handleOffset = Math.sin(t * Math.PI) * 0.03;
      if (this.reloadTimer <= 0) {
        this.magDrop = 0;
        this.handleOffset = 0;
        this.finishReload();
      }
    }

    // --- Input: reload ---
    if (input.pressed('KeyR') && w.def.fireMode !== 'melee' && this.reloadTimer <= 0 && this.switchTimer <= 0) {
      this.startReload();
    }

    // --- Input: melee ---
    if (input.pressed('KeyV') && w.def.fireMode === 'melee' && this.meleeTimer <= 0 && this.switchTimer <= 0) {
      this.performMelee();
    }

    // --- Input: grenade ---
    if (input.pressed('KeyG') && this.switchTimer <= 0) {
      this.throwGrenade();
    }

    // --- Input: fire ---
    if (w.def.fireMode === 'hitscan' && input.mouse.left && this.fireTimer <= 0 && this.reloadTimer <= 0 && this.switchTimer <= 0) {
      this.fireHitscan();
    }
    if (w.def.fireMode === 'projectile' && input.mouse.left && this.fireTimer <= 0 && this.reloadTimer <= 0 && this.switchTimer <= 0) {
      this.fireProjectile();
    }

    // --- Update grenades ---
    this.updateGrenades(dt);

    // --- Update projectiles ---
    this.updateProjectiles(dt, collision);

    // --- Update rig animation ---
    this.updateRig(dt, input, player, w);
  }

  private startReload(): void {
    const w = this.current!;
    if (w.mag >= this.scaledMagSize(w) || w.reserve <= 0) return;
    this.reloadTimer = w.def.reloadTime * this.reloadSpeedMult;
    this.events.onReloadStart(w.def.id);
  }

  private finishReload(): void {
    const w = this.current!;
    const magMax = this.scaledMagSize(w);
    const needed = magMax - w.mag;
    const take = Math.min(needed, w.reserve);
    w.mag += take;
    w.reserve -= take;
  }

  private getSpread(w: OwnedWeapon): number {
    const spread = this.adsT > 0.5 ? w.def.spreadAds : w.def.spreadHip;
    const moving = this.playerRef && Math.hypot(this.playerRef.vel?.x ?? 0, this.playerRef.vel?.z ?? 0) > 1 ? 1.4 : 1;
    return spread * moving;
  }

  private fireHitscan(): void {
    const w = this.current!;
    if (w.mag <= 0) {
      this.fireTimer = 0.25;
      this.events.onEmptyClick();
      return;
    }
    w.mag--;
    const stats = reforgeStats(w.tier);
    const dmgMult = (stats?.damageMult ?? 1) * this.damageMult;
    const fireInterval = 60 / (w.def.rpm * this.fireRateMult);
    this.fireTimer = fireInterval;

    const cam = this.playerRef!.camera;
    const origin = cam.getWorldPosition(new THREE.Vector3());
    const baseDir = cam.getWorldDirection(new THREE.Vector3());
    const spread = this.getSpread(w);

    const muzzle = origin.clone().add(baseDir.clone().multiplyScalar(0.5)).add(new THREE.Vector3(0.1, -0.08, 0).applyQuaternion(cam.quaternion));

    this.events.onFire(w.def.soundId, origin, baseDir, w.def.id);
    this.events.onMuzzleFlash(muzzle, baseDir, w.def.tracerColor);

    // Recoil: pitch up + random yaw
    this.playerRef!.applyRecoil(w.def.recoilKick, (Math.random() - 0.5) * 2 * w.def.recoilSide);
    this.kick = Math.min(1, this.kick + 0.5);
    this.slideTarget = 1;

    for (let p = 0; p < w.def.pellets; p++) {
      const dir = baseDir.clone();
      if (spread > 0) {
        const theta = Math.random() * Math.PI * 2;
        const r = spread * (0.3 + Math.random() * 0.7);
        const right = new THREE.Vector3().crossVectors(baseDir, new THREE.Vector3(0, 1, 0)).normalize();
        const up = new THREE.Vector3().crossVectors(right, baseDir).normalize();
        dir.addScaledVector(right, Math.cos(theta) * r).addScaledVector(up, Math.sin(theta) * r).normalize();
      }
      this.traceShot(origin, dir, w, dmgMult, muzzle);
    }

    // Shell casing
    const right = new THREE.Vector3().crossVectors(baseDir, new THREE.Vector3(0, 1, 0)).normalize();
    this.events.onShell(
      muzzle.clone().addScaledVector(right, 0.15),
      right.clone().multiplyScalar(2.5).add(new THREE.Vector3(0, 1.5, 0)).add(baseDir.clone().multiplyScalar(-0.5)),
    );

    if (w.mag === 0 && w.def.id === 'shotgun') this.events.onShotgunEmpty();
  }

  private traceShot(origin: THREE.Vector3, dir: THREE.Vector3, w: OwnedWeapon, dmgMult: number, muzzle: THREE.Vector3): void {
    const collision = this.collisionRef!;
    const wallHit = collision.raycast(origin, dir, 200);
    const maxDist = wallHit.dist;

    // Check zombie hitboxes
    let bestT = maxDist;
    let bestHit: { id: number; isHead: boolean } | null = null;
    const hitboxes = this.getHitboxes!();
    for (const hb of hitboxes) {
      const headT = raySphere(origin, dir, TMP_V2.set(hb.head.x, hb.head.y, hb.head.z), 0.24);
      if (headT !== null && headT < bestT) {
        bestT = headT;
        bestHit = { id: hb.id, isHead: true };
      }
      for (const b of hb.body) {
        const t = raySphere(origin, dir, TMP_V2.set(b.x, b.y, b.z), hb.radius);
        if (t !== null && t < bestT) {
          bestT = t;
          bestHit = { id: hb.id, isHead: false };
        }
      }
    }

    const end = origin.clone().addScaledVector(dir, bestT);
    this.events.onTracer(muzzle, end, w.def.tracerColor);

    if (bestHit && bestT < maxDist) {
      const damage = w.def.damage * dmgMult * (bestHit.isHead ? w.def.headshotMult : 1);
      this.events.onHit(bestHit.id, damage, bestHit.isHead, end);
    } else {
      const normal = wallHit.normal ?? new THREE.Vector3(0, 0, 1);
      this.events.onWallImpact(end, normal);
    }
  }

  private fireProjectile(): void {
    const w = this.current!;
    if (w.mag <= 0) {
      this.fireTimer = 0.25;
      this.events.onEmptyClick();
      return;
    }
    w.mag--;
    const fireInterval = 60 / (w.def.rpm * this.fireRateMult);
    this.fireTimer = fireInterval;
    const cam = this.playerRef!.camera;
    const origin = cam.getWorldPosition(new THREE.Vector3());
    const dir = cam.getWorldDirection(new THREE.Vector3());
    const muzzle = origin.clone().add(dir.clone().multiplyScalar(0.6));

    const proj = this.projectiles.find((p) => !p.active);
    if (proj) {
      proj.active = true;
      proj.pos.copy(muzzle);
      proj.vel.copy(dir).multiplyScalar(w.def.projectileSpeed!);
      proj.life = 3;
    }

    this.events.onFire(w.def.soundId, origin, dir, w.def.id);
    this.events.onMuzzleFlash(muzzle, dir, w.def.tracerColor);
    this.playerRef!.applyRecoil(w.def.recoilKick * 0.6, (Math.random() - 0.5) * 2 * w.def.recoilSide);
    this.kick = Math.min(1, this.kick + 0.35);
    this.slideTarget = 1;
  }

  private updateProjectiles(dt: number, collision: CollisionWorld): void {
    const w = this.current!;
    const stats = reforgeStats(w.tier);
    const dmgMult = (stats?.damageMult ?? 1) * this.damageMult;
    for (const proj of this.projectiles) {
      if (!proj.active) continue;
      proj.life -= dt;
      if (proj.life <= 0) {
        proj.active = false;
        continue;
      }
      const step = proj.vel.length() * dt;
      const dir = TMP_DIR.copy(proj.vel).normalize();
      const wallHit = collision.raycast(proj.pos, dir, step + 0.1);
      if (wallHit.dist <= step + 0.05) {
        proj.active = false;
        const normal = wallHit.normal ?? new THREE.Vector3(0, 0, 1);
        this.events.onWallImpact(proj.pos.clone(), normal);
        continue;
      }
      proj.pos.addScaledVector(proj.vel, dt);
      // Check zombie collision
      const hitboxes = this.getHitboxes!();
      for (const hb of hitboxes) {
        let hitPart: 'head' | 'body' | null = null;
        const headDist = proj.pos.distanceTo(TMP_V2.set(hb.head.x, hb.head.y, hb.head.z));
        if (headDist < 0.24 + 0.15) hitPart = 'head';
        else {
          for (const b of hb.body) {
            const d = proj.pos.distanceTo(TMP_V2.set(b.x, b.y, b.z));
            if (d < hb.radius + 0.15) { hitPart = 'body'; break; }
          }
        }
        if (hitPart) {
          proj.active = false;
          const damage = w.def.damage * dmgMult * (hitPart === 'head' ? w.def.headshotMult : 1);
          this.events.onHit(hb.id, damage, hitPart === 'head', proj.pos.clone());
          this.events.onWallImpact(proj.pos.clone(), new THREE.Vector3(0, 1, 0));
          break;
        }
      }
    }
  }

  private performMelee(): void {
    const w = this.current!;
    this.meleeTimer = w.def.meleeCooldown!;
    this.events.onMeleeSwing();
    this.kick = Math.min(1, this.kick + 0.6);

    const cam = this.playerRef!.camera;
    const origin = cam.getWorldPosition(new THREE.Vector3());
    const dir = cam.getWorldDirection(new THREE.Vector3());
    const range = w.def.meleeRange!;

    let best: { id: number; t: number } | null = null;
    const hitboxes = this.getHitboxes!();
    for (const hb of hitboxes) {
      for (const b of [hb.head, ...hb.body]) {
        TMP_V1.copy(b).sub(origin);
        const t = TMP_V1.dot(dir);
        if (t < 0 || t > range) continue;
        const perpSq = TMP_V1.lengthSq() - t * t;
        const r = hb.radius + 0.1;
        if (perpSq < r * r && (best === null || t < best.t)) {
          best = { id: hb.id, t };
        }
      }
    }
    if (best) {
      this.events.onMeleeHit(best.id, w.def.damage * this.damageMult);
    }
  }

  private throwGrenade(): void {
    const player = this.playerRef!;
    if (player.grenades <= 0) return;
    player.grenades--;
    const cam = player.camera;
    const origin = cam.getWorldPosition(new THREE.Vector3());
    const dir = cam.getWorldDirection(new THREE.Vector3());
    const gren = this.grenades.find((g) => !g.active);
    if (gren) {
      gren.active = true;
      gren.pos.copy(origin).addScaledVector(dir, 0.4);
      gren.vel.copy(dir).multiplyScalar(14).add(new THREE.Vector3(0, 4, 0));
      gren.fuse = 1.6;
    }
  }

  private updateGrenades(dt: number): void {
    for (const g of this.grenades) {
      if (!g.active) continue;
      g.fuse -= dt;
      g.vel.y -= 20 * dt;
      g.pos.addScaledVector(g.vel, dt);
      if (g.pos.y < 0.1) {
        g.pos.y = 0.1;
        g.vel.y *= -0.35;
        g.vel.x *= 0.7;
        g.vel.z *= 0.7;
      }
      if (g.fuse <= 0) {
        g.active = false;
        this.events.onGrenade(g.pos.clone(), new THREE.Vector3(0, 0, 0));
      }
    }
  }

  private updateRig(dt: number, input: InputState, player: Player, w: OwnedWeapon): void {
    const rig = this.rigs.get(w.def.id);
    if (!rig) return;

    // Sway from mouse movement
    this.swayX += (THREE.MathUtils.clamp(-input.mouse.dx * 0.0012, -0.03, 0.03) - this.swayX) * Math.min(1, dt * 8);
    this.swayY += (THREE.MathUtils.clamp(-input.mouse.dy * 0.0012, -0.03, 0.03) - this.swayY) * Math.min(1, dt * 8);

    // Bob from movement
    const speed = Math.hypot(player.vel.x, player.vel.z);
    const bob = player.grounded ? Math.sin(performance.now() * 0.012 * (1 + speed * 0.3)) * 0.004 * Math.min(1, speed / 5) : 0;

    // Position: hip vs ADS
    const hipPos = new THREE.Vector3(0.16, -0.19, -0.32);
    const adsPos = new THREE.Vector3(0, -0.115, -0.24);
    const pos = hipPos.lerp(adsPos, this.adsT);
    pos.x += this.swayX * (1 - this.adsT * 0.7);
    pos.y += this.swayY * (1 - this.adsT * 0.7) + bob;
    pos.z += this.kick * 0.06;

    // Switch animation: dip down
    if (this.switchTimer > 0) {
      const t = 1 - this.switchTimer / 0.28;
      pos.y -= Math.sin(t * Math.PI) * 0.12;
    }

    rig.group.position.copy(pos);
    rig.group.rotation.set(
      this.kick * 0.12 + this.swayY * 0.5,
      -this.swayX * 0.6,
      this.swayX * 0.3,
    );

    // Slide animation
    this.slideOffset += (this.slideTarget - this.slideOffset) * Math.min(1, dt * 25);
    if (rig.slide && w.def.fireMode !== 'melee') {
      rig.slide.position.z = this.slideOffset * 0.05;
    }

    // Mag drop animation during reload
    if (rig.mag && this.magDrop > 0 && w.def.fireMode !== 'melee') {
      rig.mag.position.y = -this.magDrop * 0.14;
      rig.mag.visible = this.magDrop < 0.85;
    } else if (rig.mag) {
      rig.mag.position.y = 0;
      rig.mag.visible = true;
    }

    // Handle animation
    if (rig.handle && this.handleOffset !== 0 && w.def.fireMode !== 'melee' && rig.handle !== rig.slide) {
      rig.handle.position.z = -this.handleOffset;
    }
  }
}
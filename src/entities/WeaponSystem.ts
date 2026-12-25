import {continuation,rangeFactor} from '../combat/Ballistics';
import { attachments, branches, branchColor, type Attachment, type Branch } from '../systems/Progression';
import { floorAt } from '../world/Elevation';
import * as THREE from 'three';
import type { InputState } from '../core/Input';
import type { CollisionWorld } from '../world/Collision';
import type { Player } from './Player';
import { WEAPONS, reforgeStats, type WeaponDef } from './weapons';
import { buildWeaponModel, applyReforgeGlow, type WeaponRig } from './WeaponModels';

export interface HitboxEntry {
  model?: THREE.Object3D;
  id: number;
  head: { x: number; y: number; z: number };
  body: Array<{ x: number; y: number; z: number }>;
  radius: number;
}

export interface WeaponEvents {
  onHit: (zombieId: number, damage: number, isHead: boolean, hitPoint: THREE.Vector3, shot: Shot) => void;
  onFire: (soundId: string, origin: THREE.Vector3, dir: THREE.Vector3, weaponId: string) => void;
  onMuzzleFlash: (origin: THREE.Vector3, dir: THREE.Vector3, color: number) => void;
  onTracer: (from: THREE.Vector3, to: THREE.Vector3, color: number) => void;
  onShell: (pos: THREE.Vector3, vel: THREE.Vector3) => void;
  onCoverHit?: (id:string,damage:number) => void;
  onWallImpact: (point: THREE.Vector3, normal: { x: number; y: number; z: number },permanent?:boolean) => void;
  onMeleeSwing: () => void;
  onMeleeHit: (zombieId: number, damage: number, shot:Shot) => void;
  onGrenade: (pos: THREE.Vector3, vel: THREE.Vector3) => void;
  onEmptyClick: () => void;
  onReloadStart: (weaponId: string) => void;
  onReloadAction?: (action:'shell'|'insert'|'bolt')=>void;
  onShotgunEmpty: () => void;
}

export interface Shot {
  point?:THREE.Vector3;
  blast?:boolean;
  surface?:THREE.Object3D;
  branch?: Branch;
  low: boolean;
  dir: THREE.Vector3;
}

interface OwnedWeapon {
  attachment?: Attachment;
  branch?: Branch;
  def: WeaponDef;
  mag: number;
  reserve: number;
  tier: number;
}

interface Projectile {
  impact?: {shot:Shot; damage:number; head:number};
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

const MELEE_UP=new THREE.Vector3(0,1,0);
const modelRay = new THREE.Raycaster();
const surfaces: THREE.Intersection[] = [];

// Broad phase rejects distant actors before updating their animated transforms.
// The visible meshes decide which surface the crosshair actually intersects.
export function firstImpact(origin:THREE.Vector3,dir:THREE.Vector3,limit:number,targets:HitboxEntry[]) {
  let nearest=limit;
  let hit: {id:number;isHead:boolean;distance:number;surface?:THREE.Object3D}|null=null;
  modelRay.set(origin,dir);
  for(const target of targets){
    const model=target.model;
    if(model){
      if(!model.visible) continue;
      const bound=3*model.scale.y;
      if(modelRay.ray.distanceSqToPoint(model.position)>bound*bound ||
          model.position.distanceToSquared(origin)>(nearest+bound)**2) continue;
      model.updateWorldMatrix(true,true);
      modelRay.far=nearest;
      surfaces.length=0;
      model.traverseVisible(part=>{
        if(part instanceof THREE.Mesh && !part.userData.ignoreShots) part.raycast(modelRay,surfaces);
      });
      for(const surface of surfaces){
        if(surface.distance>=nearest) continue;
        nearest=surface.distance;
        hit={id:target.id,surface:surface.object,isHead:surface.object.userData.headshot===true,distance:nearest};
      }
      surfaces.length=0;
      continue;
    }
    // Legacy targets without a model still use their sphere volumes.
    for(const center of [target.head,...target.body]){
      const t=raySphere(origin,dir,TMP_V2.copy(center),center===target.head?0.24:target.radius);
      if(t===null || t>=nearest) continue;
      nearest=t;
      hit={id:target.id,isHead:center===target.head,distance:t};
    }
  }
  return hit;
}

export class WeaponSystem {
  readonly rigRoot: THREE.Group;
  private rigs = new Map<string, WeaponRig>();
  private owned: OwnedWeapon[] = [];
  private currentIndex = 0;
  private fireTimer = 0;
  private reloadTimer = 0;
  private reloadDuration = 1;
  private burst = 0;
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
  private swingDuration=.45;
  private inspect=0;
  private stride=0;
  private lowered=0;
  private heavy=false;
  private events: WeaponEvents;
  private projectiles: Projectile[] = [];
  private grenades: Grenade[] = [];
  reloadSpeedMult = 1;
  fireRateMult = 1;
  damageMult = 1;
  recoilMult = 1;

  adsFovMult = 0.72;
  private playerRef: Player | null = null;
  private collisionRef: CollisionWorld | null = null;
  private getHitboxes: (() => HitboxEntry[]) | null = null;

  constructor(events: WeaponEvents, private random = Math.random) {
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

  loadout(){
    return {index:this.currentIndex,guns:this.owned.map(({def,...gun})=>({...gun,id:def.id}))};
  }

  restoreLoadout(data:ReturnType<WeaponSystem['loadout']>){
    this.owned=data.guns.map(({id,...gun})=>({...gun,def:WEAPONS[id]}));
    this.currentIndex=data.index;
    this.attachRig(this.current!.def.id);
  }

  get ownedWeapons(): ReadonlyArray<OwnedWeapon> {
    return this.owned;
  }

  reset(player: Player, collision: CollisionWorld, getHitboxes: () => HitboxEntry[], start = 'm9'): void {
    this.playerRef = player;
    this.collisionRef = collision;
    this.getHitboxes = getHitboxes;
    for (const rig of this.rigs.values()) applyReforgeGlow(rig,0);
    this.recoilMult = 1;
    const initial = WEAPONS[start];
    this.owned = [
      { def: initial, mag: initial.magSize, reserve: start==='hammer'?18:start==='viper'?96:start === 'mp5' ? 30 : start === 'shotgun' ? 16 : 60, tier: 0 },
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
    this.swayX=this.swayY=this.stride=this.lowered=0;
    for (const p of this.projectiles) p.active = false;
    for (const g of this.grenades) g.active = false;
    this.attachRig(this.current!.def.id);
  }

  private attachRig(weaponId: string): void {
    this.magDrop = this.handleOffset = this.slideOffset = this.slideTarget = 0;
    this.burst = this.kick = this.inspect = 0;
    // Remove old rig
    if (this.playerRef) {
      for (const [, rig] of this.rigs) {
        if (rig.group.parent === this.playerRef.camera) this.playerRef.camera.remove(rig.group);
      }
    }
    let rig = this.rigs.get(weaponId);
    if (!rig) {
      rig = buildWeaponModel(WEAPONS[weaponId].model,weaponId);
      this.rigs.set(weaponId, rig);
    }

    const gun=this.current!;
    applyReforgeGlow(rig,gun.tier,gun.branch && branchColor(gun.branch));
    rig.group.position.set(0.16, -0.19, -0.32);
    rig.group.rotation.set(0, 0, 0);
    rig.group.visible = true;
    this.playerRef!.camera.add(rig.group);
  }

  switchTo(index: number): boolean {
    if (index < 0 || index >= this.owned.length || index === this.currentIndex) return false;
    this.currentIndex = index;
    this.switchTimer = 0.28;
    this.adsT=0;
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

  recoverAmmo() {
    const w = this.current?.def.magSize ? this.current : this.owned.find(g => g.def.magSize);
    if(!w || w.reserve>=w.def.reserveMax)return false;
    w.reserve = Math.min(w.def.reserveMax,w.reserve + Math.ceil(this.scaledMagSize(w)/2));
    return true;
  }

  private scaledMagSize(w: OwnedWeapon): number {
    const stats = reforgeStats(w.tier);
    return Math.ceil(w.def.magSize * (stats?.magMult ?? 1) * (w.attachment === 'mag' ? 1.3 : 1));
  }

  /** Full ammo resupply (power-up / ammo pack on all weapons). */
  resupplyAll(): void {
    for (const w of this.owned) {
      w.mag = this.scaledMagSize(w);
      w.reserve = w.def.reserveMax;
    }
  }

  /** Reforge the currently equipped weapon. Returns new tier or -1 if maxed/failed. */
  reforgeCurrent(choice?: Attachment | Branch): number {
    const w = this.current;
    if (!w || w.def.fireMode === 'melee') return -1;
    if (w.tier >= 3) return -1;
    const tier = w.tier + 1;
    if (tier === 1) {
      if (!choice || !(choice in attachments)) return -1;
      w.attachment = choice as Attachment;
    } else if (tier === 3) {
      if (!choice || !(choice in branches)) return -1;
      w.branch = choice as Branch;
    } else if (choice) return -1;
    w.tier = tier;
    // Reforge also tops up the mag
    w.mag = this.scaledMagSize(w);
    const rig = this.rigs.get(w.def.id);
    if (rig) applyReforgeGlow(rig,tier,w.branch && branchColor(w.branch));
    return tier;
  }

  snapshot() {
    const w = this.current;
    if (!w) return null;
    const stats = reforgeStats(w.tier);
    return {
      name: w.branch ? `${w.def.name} · ${branches[w.branch].name}` :
        stats ? `${w.def.name} · ${stats.name}` : w.def.name,
      mag: w.mag,
      reserve: w.reserve,
      magMax: this.scaledMagSize(w),
      reloading:this.reloadTimer>0,
      ads: this.adsT > 0.5,
      weaponId: w.def.id,
      tier: w.tier,
    };
  }

  update(dt: number, input: InputState, player: Player, collision: CollisionWorld): void {
    this.playerRef = player;
    this.collisionRef = collision;
    if (input.wheel?.delta) this.cycleWeapon(Math.sign(input.wheel.delta));
    for (let i=0;i<this.owned.length;i++) {
      if (input.pressed(i===10?'Minus':'Digit'+((i+1)%10))) this.switchTo(i);
    }
    const w = this.current;
    if (!w) return;

    this.inspect=Math.max(0,this.inspect-dt);
    if(input.pressed('KeyH') && this.reloadTimer<=0 && this.switchTimer<=0)this.inspect=1.55;
    if(input.mouse.left||input.mouse.right||input.pressed('KeyR')||input.pressed('KeyV')||player.isSprinting)this.inspect=0;
    // --- ADS ---
    this.adsTarget = input.mouse.right && this.reloadTimer <= 0 && w.def.fireMode !== 'melee' ? 1 : 0;
    const aimRate = w.def.model==='lmg'?8:w.def.model==='marksman'?10:w.def.model==='pistol'?17:14;
    this.adsT=THREE.MathUtils.damp(this.adsT,this.adsTarget,aimRate,dt);

    // --- FOV ---
    const baseFov = player.camera.userData.baseFov ?? 80;
    const targetFov = baseFov * (1 - (1 - (w.def.model==='marksman'?0.55:this.adsFovMult)) * this.adsT);
    if (Math.abs(player.camera.fov - targetFov) > 0.01) {
      player.camera.fov += (targetFov - player.camera.fov) * Math.min(1, dt * 12);
      player.camera.updateProjectionMatrix();
    }

    // --- Timers ---
    this.fireTimer -= dt;
    this.switchTimer -= dt;
    this.meleeTimer -= dt;
    if (!input.mouse.left) this.burst = 0;
    this.slideTarget *= Math.max(0, 1 - dt * 14);
    this.kick *= Math.max(0, 1 - dt * 10);

    // A loaded shell can be fired without finishing the entire tube.
    const tube=w.def.model==='shotgun';
    if(tube && input.mouse.left && w.mag>0) this.reloadTimer=0;
    // --- Reload animation state ---
    if (this.reloadTimer > 0) {
      const previous=1-this.reloadTimer/this.reloadDuration;
      this.reloadTimer -= dt;
      const t = Math.min(1, 1 - this.reloadTimer / this.reloadDuration);
      // Trigger on animation crossings so switching weapons cancels future sounds.
      if(!tube && previous<.63 && t>=.63)this.events.onReloadAction?.('insert');
      if(!tube && w.mag===0 && previous<.83 && t>=.83)this.events.onReloadAction?.('bolt');
      // Mag drops out then back in; handle cycles
      this.magDrop=tube?0:THREE.MathUtils.smoothstep(t,0.08,0.36)-THREE.MathUtils.smoothstep(t,0.48,0.73);
      this.handleOffset = w.mag === 0 && t > 0.7 ? Math.sin((t - 0.7) / 0.3 * Math.PI) * 0.045 : 0;
      if (this.reloadTimer <= 0) {
        this.magDrop = 0;
        this.handleOffset = 0;
        if(tube)this.events.onReloadAction?.('shell');
        this.finishReload();
        if(tube && !input.mouse.left && w.reserve>0 && w.mag<this.scaledMagSize(w))
          this.reloadTimer=this.reloadDuration;
      }
    }

    // --- Input: reload ---
    if (input.pressed('KeyR') && w.def.fireMode !== 'melee' && this.reloadTimer <= 0 && this.switchTimer <= 0) {
      this.startReload();
    }

    // --- Input: melee ---
    const knife=w.def.fireMode==='melee';
    const melee=input.pressed('KeyV') || (knife && (input.mouse.left || input.mouse.right));
    if(melee && this.fireTimer<=0 && this.meleeTimer<=0 && this.switchTimer<=0 && this.reloadTimer<=0){
      const heavy=knife && input.mouse.right;
      const cost=heavy?28:knife?0:16;
      if(!cost||player.spendStamina(cost))this.performMelee(heavy);
      else {this.fireTimer=.25;this.events.onEmptyClick();}
    }

    // --- Input: grenade ---
    if (input.pressed('KeyG') && this.switchTimer <= 0) {
      this.throwGrenade();
    }

    // --- Input: fire ---
    if (this.meleeTimer<=0 && w.def.fireMode === 'hitscan' && input.mouse.left && this.fireTimer <= 0 && this.reloadTimer <= 0 && this.switchTimer <= 0) {
      this.fireHitscan();
    }
    if (this.meleeTimer<=0 && w.def.fireMode === 'projectile' && input.mouse.left && this.fireTimer <= 0 && this.reloadTimer <= 0 && this.switchTimer <= 0) {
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
    this.reloadDuration = w.def.reloadTime * this.reloadSpeedMult * (w.attachment === 'loader' ? 0.75 : 1) * (w.mag > 0 ? 0.8 : 1);
    if(w.def.model==='shotgun') this.reloadDuration/=w.def.magSize;
    this.reloadTimer = this.reloadDuration;
    this.events.onReloadStart(w.def.id);
  }

  private finishReload(): void {
    const w = this.current!;
    const magMax = this.scaledMagSize(w);
    const needed = magMax - w.mag;
    const take = Math.min(needed, w.reserve,w.def.model==='shotgun'?1:Infinity);
    w.mag += take;
    w.reserve -= take;
  }

  private getSpread(w: OwnedWeapon): number {
    if(this.adsT>=0.95 && this.burst===0 && w.def.pellets===1 && this.playerRef!.grounded &&
       Math.hypot(this.playerRef!.vel.x,this.playerRef!.vel.z)<0.2) return 0;
    const spread=THREE.MathUtils.lerp(w.def.spreadHip,w.def.spreadAds,this.adsT)
      * (this.playerRef!.isCrouching?0.8:1) * (1+Math.min(8,this.burst)*0.04);
    const moving = this.playerRef && Math.hypot(this.playerRef.vel?.x ?? 0, this.playerRef.vel?.z ?? 0) > 1 ? 1.4 : 1;
    return spread * moving * (w.attachment === 'brake' ? 0.8 : 1);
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

    const rig = this.rigs.get(w.def.id)!;
    const muzzle = rig.muzzle.getWorldPosition(new THREE.Vector3());
    this.events.onFire(w.def.soundId, origin, baseDir, w.def.id);
    this.events.onMuzzleFlash(muzzle, baseDir, (w.branch ? branchColor(w.branch) : w.def.tracerColor));

    // Sustained bursts climb and drift, with tighter control through the sights.
    const control = (this.playerRef!.isCrouching?0.8:1) * this.recoilMult * (w.attachment === 'brake' ? 0.65 : 1) * (1 - this.adsT * 0.25) * (1 + Math.min(this.burst, 8) * 0.035);
    const drift = Math.sin(this.burst++ * 0.85) * 0.7 + (this.random() - 0.5) * 0.6;
    this.playerRef!.applyRecoil(w.def.recoilKick * control, drift * w.def.recoilSide * control);
    this.kick = Math.min(1, this.kick + (0.24 + w.def.recoilKick * 0.15) * control);
    this.slideTarget = 1;

    for (let p = 0; p < w.def.pellets; p++) {
      const dir = baseDir.clone();
      if (spread > 0) {
        const theta = this.random() * Math.PI * 2;
        const r = spread * Math.sqrt(this.random());
        const right = new THREE.Vector3().crossVectors(baseDir, new THREE.Vector3(0, 1, 0)).normalize();
        const up = new THREE.Vector3().crossVectors(right, baseDir).normalize();
        dir.addScaledVector(right, Math.cos(theta) * r).addScaledVector(up, Math.sin(theta) * r).normalize();
      }
      this.traceShot(origin, dir, w, dmgMult, muzzle);
    }

    // Shell casing
    const right = new THREE.Vector3().crossVectors(baseDir, new THREE.Vector3(0, 1, 0)).normalize();
    this.events.onShell(
      rig.group.localToWorld(new THREE.Vector3(0.045, 0.045, -0.07)),
      right.clone().multiplyScalar(1.65).add(new THREE.Vector3(0, 1.5, 0)).addScaledVector(baseDir, 0.55),
    );

    if (w.mag === 0 && w.def.id === 'shotgun') this.events.onShotgunEmpty();
  }

  private traceShot(origin: THREE.Vector3, dir: THREE.Vector3, w: OwnedWeapon, dmgMult: number, muzzle: THREE.Vector3,travel=0,ignore?:string): void {
    const collision = this.collisionRef!;
    const wallHit = collision.raycast(origin, dir, 200-travel,ignore);
    const maxDist = wallHit.dist;

    const bestHit=firstImpact(origin,dir,maxDist,this.getHitboxes!());
    const bestT=bestHit?.distance ?? maxDist;
    const end = origin.clone().addScaledVector(dir, bestT);
    this.events.onTracer(muzzle, end, (w.branch ? branchColor(w.branch) : w.def.tracerColor));

    if (bestHit && bestT < maxDist) {
      const damage = w.def.damage * dmgMult * rangeFactor(w.def.model,travel+bestT) * (bestHit.isHead ? w.def.headshotMult : 1);
      this.events.onHit(bestHit.id, damage, bestHit.isHead, end,
        {point:end,surface:bestHit.surface,branch:w.branch,low:w.mag < this.scaledMagSize(w)/4,dir});
    } else {
      if(!wallHit.normal)return;
      const normal=wallHit.normal;
      const next=travel===0?continuation(w.def.model,wallHit,dir):undefined;
      if (wallHit.id) this.events.onCoverHit?.(wallHit.id,w.def.damage*dmgMult);
      // Prop collision boxes can extend well beyond their visible mesh.
      // Only structural walls have reliable surfaces for persistent decals.
      const wall=!wallHit.id && (wallHit.material==='metal'||wallHit.material==='masonry');
      this.events.onWallImpact(end,normal,wall);
      if(next && bestT<199){
        const start=end.clone().addScaledVector(next.dir,.004);
        this.traceShot(start,next.dir,w,dmgMult*next.energy,end,bestT+.004,next.ignore);
      }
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


    const proj = this.projectiles.find((p) => !p.active);
    if (proj) {
      proj.active = true;
      proj.pos.copy(origin);
      proj.vel.copy(dir).multiplyScalar(w.def.projectileSpeed!);
      proj.life = 3;
      proj.impact = {
        shot:{branch:w.branch,low:w.mag < this.scaledMagSize(w)/4,dir},
        damage:w.def.damage*(reforgeStats(w.tier)?.damageMult ?? 1)*this.damageMult,
        head:w.def.headshotMult,
      };
    }

    this.events.onFire(w.def.soundId, origin, dir, w.def.id);
    this.events.onMuzzleFlash(this.rigs.get(w.def.id)!.muzzle.getWorldPosition(new THREE.Vector3()), dir, (w.branch ? branchColor(w.branch) : w.def.tracerColor));
    const control = (this.playerRef!.isCrouching?0.8:1) * this.recoilMult * (w.attachment === 'brake' ? 0.65 : 1);
    this.playerRef!.applyRecoil(w.def.recoilKick * 0.6 * control, control * (this.random() - 0.5) * 2 * w.def.recoilSide);
    this.kick = Math.min(1, this.kick + 0.35);
    this.slideTarget = 1;
  }

  private updateProjectiles(dt: number, collision: CollisionWorld): void {
    for (const proj of this.projectiles) {
      if (!proj.active) continue;
      proj.life -= dt;
      if (proj.life <= 0) {
        proj.active = false;
        continue;
      }
      const step = proj.vel.length() * dt;
      const dir = TMP_DIR.copy(proj.vel).normalize();
      const wall=collision.raycast(proj.pos,dir,step);
      const hit=firstImpact(proj.pos,dir,wall.dist,this.getHitboxes!());
      proj.pos.addScaledVector(dir,hit?.distance ?? wall.dist);
      if(!hit && !wall.normal) continue;
      proj.active=false;
      const impact=proj.impact!;
      if(hit){
        this.events.onHit(hit.id,impact.damage*(hit.isHead?impact.head:1),hit.isHead,proj.pos.clone(),{...impact.shot,point:proj.pos,surface:hit.surface});
      } else if(wall.id) this.events.onCoverHit?.(wall.id,impact.damage);
      this.events.onWallImpact(proj.pos.clone(),hit?new THREE.Vector3(0,1,0):wall.normal!);
    }
  }

  private performMelee(heavy:boolean): void {
    const w = this.current!;
    const knife=w.def.fireMode==='melee';
    this.heavy=heavy;
    this.swingDuration=heavy?.83:knife?w.def.meleeCooldown!:.58;
    this.meleeTimer=this.swingDuration;
    this.fireTimer=Math.max(this.fireTimer,this.swingDuration*.8);
    const damage=(knife?w.def.damage*(heavy?1.85:1):42)*this.damageMult;
    const reach=knife?w.def.meleeRange!:1.65;
    this.events.onMeleeSwing();
    this.kick = Math.min(1, this.kick + 0.6);

    const cam = this.playerRef!.camera;
    const origin = cam.getWorldPosition(new THREE.Vector3());
    const dir = cam.getWorldDirection(new THREE.Vector3());
    const obstruction = this.collisionRef!.raycast(origin,dir,reach);
    const range = obstruction.dist;

    const hitboxes = this.getHitboxes!();
    // Sweep a short fan. All contacts still need a clear path to a visible mesh.
    for(const angle of [0,-.095,.095]){
      const sweep=dir.clone().applyAxisAngle(MELEE_UP,angle);
      const limit=angle===0?range:this.collisionRef!.raycast(origin,sweep,reach).dist;
      const hit=firstImpact(origin,sweep,limit,hitboxes);
      if(!hit)continue;
      const point=origin.clone().addScaledVector(sweep,hit.distance);
      this.events.onMeleeHit(hit.id,damage,{point,surface:hit.surface,low:false,dir:sweep});
      return;
    }
    if (obstruction.id) this.events.onCoverHit?.(obstruction.id,damage);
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
      const floor = floorAt(g.pos.x,g.pos.z) + 0.1;
      if (g.pos.y < floor) {
        g.pos.y = floor;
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
    if(player.reducedMotion) this.swayX=this.swayY=0;
    this.stride+=dt*speed*2.55;
    const bob = player.grounded && !player.reducedMotion ? Math.sin(this.stride) * 0.004 * Math.min(1, speed / 5) : 0;

    // Position: hip vs ADS
    const hipPos = new THREE.Vector3(0.16, -0.19, -0.32);
    const adsPos = new THREE.Vector3(0, w.def.model === 'marksman' ? -0.15 : -0.115, -0.29);
    const pos = hipPos.lerp(adsPos, this.adsT);
    const sway=1-this.adsT*0.95;
    pos.x += this.swayX*sway;
    pos.y += (this.swayY+bob)*sway;
    pos.z += this.kick * 0.06;

    // Switch animation: dip down
    if (this.switchTimer > 0) {
      const t = 1 - this.switchTimer / 0.28;
      pos.y -= Math.sin(t * Math.PI) * 0.12;
    }

    const progress = 1 - Math.max(0, this.reloadTimer) / this.reloadDuration;
    const tilt = Math.sin(Math.PI * progress)*(player.reducedMotion?0.3:1)*(w.def.model==='shotgun'?0.22:1);
    const seat=THREE.MathUtils.smoothstep(progress,0.65,0.73)-THREE.MathUtils.smoothstep(progress,0.73,0.84);
    if(!player.reducedMotion) pos.y+=seat*0.022;
    const knife=w.def.fireMode==='melee';
    const slash=this.meleeTimer>0 ? Math.sin(Math.PI*this.meleeTimer/this.swingDuration)*(knife?this.heavy?1.28:1:.54):0;
    const forward=player.camera.getWorldDirection(TMP_V1);
    const near=this.collisionRef!.clearSegment(player.x,player.camera.position.y,player.z,
      forward.x*.84,forward.y*.84,forward.z*.84)?0:1;
    const sprint=player.isSprinting&&!input.mouse.left;
    this.lowered=THREE.MathUtils.damp(this.lowered,sprint?1:near*.84,15,dt);
    const motion=player.reducedMotion?.28:1;
    const lower=this.lowered*(1-this.adsT)*motion;
    const check=Math.sin(this.inspect/1.55*Math.PI)*motion;
    pos.x-=check*.135+lower*.045;
    pos.y+=check*.063-lower*.066;
    pos.z+=lower*.082-check*.08;
    if(sprint)pos.x+=Math.cos(this.stride*.5)*.023*motion;
    pos.x -= tilt * 0.055 + slash * 0.24;
    pos.y += tilt * 0.058 + slash * 0.09;
    pos.z -= tilt * 0.08 + slash * 0.14;
    rig.group.position.copy(pos);
    rig.group.rotation.set(
      check*.19-lower*.51+this.kick * 0.16 + this.swayY * 0.5 + tilt * 0.23,
      check*.79+lower*.57-this.swayX * 0.6 + tilt * 0.36 + slash * 0.8,
      -check*.68+lower*.31+this.swayX * 0.3 - tilt * 0.83 - slash * 1.1,
    );

    // Slide animation
    this.slideOffset += (this.slideTarget - this.slideOffset) * Math.min(1, dt * 25);
    if (rig.slide && w.def.fireMode !== 'melee') {
      rig.slide.position.z = this.slideOffset * 0.05 + (rig.handle === rig.mag ? this.handleOffset : 0);
    }

    // Mag drop animation during reload
    if (rig.mag && this.magDrop > 0 && w.def.fireMode !== 'melee') {
      rig.mag.position.y = -this.magDrop * 0.2;
      rig.mag.rotation.z = this.magDrop*0.33;
      rig.mag.position.x = this.magDrop*0.055;
      rig.mag.visible = this.magDrop < 0.85;
    } else if (rig.mag) {
      rig.mag.position.y = rig.mag.position.x = rig.mag.rotation.z = 0;
      rig.mag.visible = true;
    }

    if(rig.support){
      const hand=rig.support;
      hand.position.copy(hand.userData.rest);
      const tube=w.def.model==='shotgun';
      if(tube)hand.position.z+=rig.slide.position.z;
      const grasp=THREE.MathUtils.smoothstep(progress,0,.19)-THREE.MathUtils.smoothstep(progress,.66,.94);
      hand.position.lerp(TMP_V1.set(-.053+this.magDrop*.043,-.138-this.magDrop*.19,
        w.def.model==='pistol'?.054:-.096),grasp);
      hand.rotation.z=-grasp*.58;
      if(rig.shell)rig.shell.visible=progress>.16 && progress<.72;
      if(!tube && this.handleOffset>0)
        hand.position.lerp(TMP_V1.set(-.072,.035,.034),this.handleOffset/.045);
    }

    // Handle animation
    if (rig.handle && rig.handle !== rig.mag && w.def.fireMode !== 'melee' && rig.handle !== rig.slide) {
      rig.handle.position.z = this.handleOffset;
    }
  }
}
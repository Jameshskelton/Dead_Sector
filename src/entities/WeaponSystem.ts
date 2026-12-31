import {Armory,finishes} from '../systems/Armory';
import {ContactStains} from './ContactStains';
import {poseReload} from './ReloadPose';
import { handling } from './Handling';
import {continuation,rangeFactor} from '../combat/Ballistics';
import { kits, attachments, branches, branchColor, type Attachment, type Branch } from '../systems/Progression';
import { floorAt } from '../world/Elevation';
import * as THREE from 'three';
import type { InputState } from '../core/Input';
import type { CollisionWorld, AABB } from '../world/Collision';
import type { Player } from './Player';
import { WEAPONS, reforgeStats, type WeaponDef } from './weapons';
import { setFinish, buildWeaponModel, applyReforgeGlow, type WeaponRig } from './WeaponModels';

// Lateral travel, lift, depth, yaw and roll. Keep long stocks behind
// the shoulder while presenting the weapon's distinctive working side.
const inspection:Record<string,number[]>={
  m9:[.115,.066,.073,.78,-.61],hammer:[.125,.074,.099,.68,-.8],
  mp5:[.143,.054,.111,.72,-.51],viper:[.101,.058,.09,.83,-.69],
  m4:[.139,.061,.115,.64,-.57],ak47:[.124,.063,.124,.57,-.83],
  shotgun:[.143,.059,.11,.67,-.44],lmg:[.152,.035,.16,-.37,.64],
  marksman:[.11,.048,.15,.48,-.62],plasma:[.146,.042,.13,.65,-.7],
  knife:[.135,.063,.08,.79,-.68]
};

// Rig-space pose the support hand reaches for when grabbing the radio
// from the left hip: left of the gun, low and forward of the belt.
const GRAB_POS = new THREE.Vector3(-0.295, -0.135, -0.21);
// Camera-space belt pose the radio returns to when the hand releases it.
// Low enough that only the top edge of the housing clips the frame;
// the antenna rises ~0.35 m above the housing and stays visible.
const WAIST_POS = new THREE.Vector3(-0.34, -0.45, -0.44);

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
  onWallImpact: (point: THREE.Vector3, normal: { x: number; y: number; z: number },permanent?:boolean,
    material?:AABB['material'], deflected?:boolean) => void;
  onHandling?: (action:'shoulder'|'draw'|'release',id:string)=>void;
  onMeleeSwing: () => void;
  onMeleeHit: (zombieId: number, damage: number, shot:Shot) => void;
  onGrenade: (pos: THREE.Vector3, vel: THREE.Vector3) => void;
  onEmptyClick: () => void;
  onReloadStart: (weaponId: string) => void;
  onReloadAction?: (action:'shell'|'insert'|'bolt')=>void;
  onShotgunEmpty: () => void;
}

export interface Shot {
  round?:{hit:boolean};
  point?:THREE.Vector3;
  blast?:boolean;
  weapon?:string;
  aimed?:boolean;
  range?:number;
  cut?:'slash'|'thrust';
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
  impact?: {origin:THREE.Vector3;shot:Shot; damage:number; head:number};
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
  readonly armory=new Armory();
  fit(field:'tune'|'finish',index:number){
    const id=this.current?.def.id;
    if(!id||!this.armory.fit(id,field,index))return false;
    const rig=this.rigs.get(id);
    if(rig)setFinish(rig,finishes[this.armory.finish(id)].color);
    return true;
  }
  private stains=new ContactStains();
  private strainClock=0;
  clearStains(){this.stains.clear();}
  splash(id:string){
    const rig=this.rigs.get(id);
    if(rig)this.stains.splash(rig);
  }
  private fireTimer = 0;
  private round={hit:false};
  private reloadTimer = 0;
  private reloadDuration = 1;
  private burst = 0;
  private switchTimer = 0;
  private drawDuration = .28;
  private adsT = 0;
  private aimProgress = 0;
  private swayX = 0;
  private swayY = 0;
  private kick = 0;
  private slideOffset = 0;
  private slideTarget = 0;
  private consecutiveShell=false;
  private meleeTimer = 0;
  private contactPending=false;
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
  supplyScale=1;
  /** Set by Game while the portable radio is raised: the left hand grabs
   *  it and reloads are blocked (one-handed carry only). */
  radioRaised = false;
  /** True while the radio model is parented under the support palm. */
  radioHeld = false;
  private radioModel: THREE.Object3D | null = null;
  private radioGrab = 0;
  setRadioModel(model: THREE.Object3D | null): void { this.radioModel = model; }
  cancelReload(): void { this.reloadTimer = 0; this.consecutiveShell = false; }
  private supply(rounds:number){return Math.round(rounds*this.supplyScale);}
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
    this.radioRaised = this.radioHeld = false;
    this.radioGrab = 0;
    if(this.radioModel){
      player.camera.add(this.radioModel);
      this.radioModel.position.copy(WAIST_POS);
      this.radioModel.rotation.set(.1,-.25,.15);
    }
    this.playerRef = player;
    this.collisionRef = collision;
    this.getHitboxes = getHitboxes;
    for (const rig of this.rigs.values()) applyReforgeGlow(rig,0);
    this.recoilMult = 1;
    const initial = WEAPONS[start];
    this.owned = [
      { def: initial, mag: initial.magSize, reserve: this.supply(kits.find(k=>k.weapon===start)?.rounds??60), tier: 0 },
      { def: WEAPONS.knife, mag: 0, reserve: 0, tier: 0 },
    ];
    this.currentIndex = 0;
    this.strainClock=0;
    this.clearStains();
    this.fireTimer = 0;
    this.reloadTimer = 0;
    this.switchTimer = 0;
    this.adsT = 0;
    this.aimProgress = 0;
    this.kick = 0;
    this.meleeTimer = 0;
    this.swayX=this.swayY=this.stride=this.lowered=0;
    for (const p of this.projectiles) p.active = false;
    for (const g of this.grenades) g.active = false;
    this.attachRig(this.current!.def.id);
  }

  private attachRig(weaponId: string): void {
    this.contactPending=false;
    this.meleeTimer=0;
    this.consecutiveShell=false;
    this.slideOffset = this.slideTarget = 0;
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
    this.stains.equip(rig);
    setFinish(rig,finishes[this.armory.finish(weaponId)].color);
    applyReforgeGlow(rig,gun.tier,gun.branch && branchColor(gun.branch));
    rig.group.position.set(0.16, -0.19, -0.32);
    rig.group.rotation.set(0, 0, 0);
    rig.group.visible = true;
    this.playerRef!.camera.add(rig.group);
  }

  switchTo(index: number): boolean {
    if (index < 0 || index >= this.owned.length || index === this.currentIndex) return false;
    const emergency = this.reloadTimer > 0 || this.current?.mag === 0;
    this.currentIndex = index;
    this.drawDuration = emergency && this.current!.def.model === 'pistol' ? .14 : emergency ? .21 : .28;
    this.switchTimer = this.drawDuration;
    this.contactPending = false;
    this.meleeTimer = 0;
    this.adsT=0;
    this.reloadTimer = 0;
    this.aimProgress = 0;
    this.attachRig(this.current!.def.id);
    this.events.onHandling?.('draw',this.current!.def.id);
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
      existing.reserve = Math.min(this.supply(existing.def.reserveMax), existing.reserve + this.supply(existing.def.magSize*2*this.rarity(existing.def.id)));
      return false;
    }
    const def = WEAPONS[weaponId];
    if (!def) return false;
    this.owned.push({ def, mag: def.magSize, reserve: this.supply(Math.floor(def.reserveMax * .5*this.rarity(def.id))), tier });
    this.switchTo(this.owned.length - 1);
    return true;
  }

  canRecoverEcho(id:string,rounds:number,attachment?:Attachment){
    const gun=this.owned.find(w=>w.def.id===id);
    return !gun || (!!attachment&&!gun.attachment) || (rounds>0&&gun.reserve<this.supply(gun.def.reserveMax));
  }

  recoverEcho(id:string,rounds:number,attachment?:Attachment){
    if(attachment&&!Object.hasOwn(attachments,attachment))return false;
    const def=WEAPONS[id];
    if(!Object.hasOwn(WEAPONS,id)||!def.magSize||!Number.isSafeInteger(rounds)||rounds<0)return false;
    const gun=this.owned.find(w=>w.def.id===id);
    if(gun){
      const amount=Math.min(rounds,this.supply(def.reserveMax)-gun.reserve);
      if(amount<=0&&(!attachment||gun.attachment))return false;
      gun.reserve+=Math.max(0,amount);
      // Never overwrite a player's new build, refill or grant branch tiers.
      if(attachment&&!gun.attachment){
        gun.attachment=attachment;
        gun.tier=Math.max(1,gun.tier);
      }
    }else{
      // Preserve the old magazine capacity without issuing shop ammunition.
      const mag=Math.min(rounds,Math.ceil(def.magSize*(attachment==='mag'?1.3:1)));
      this.owned.push({def,mag,reserve:Math.min(rounds-mag,this.supply(def.reserveMax)),tier:attachment?1:0,attachment});
      this.switchTo(this.owned.length-1);
    }
    return true;
  }

  private rarity(id:string){
    return ['plasma','marksman','lmg','hammer'].includes(id)?.35:id==='shotgun'?.67:1;
  }

  // Issue loose reserves, never bypass a magazine change.
  issue(magazines:number,selectedOnly=false){
    const w=this.current?.def.magSize?this.current:selectedOnly?undefined:this.owned.find(g=>g.def.magSize);
    if(!w)return 0;
    const room=this.supply(w.def.reserveMax)-w.reserve;
    const rounds=Math.min(room,Math.max(1,this.supply(w.def.magSize*magazines*this.rarity(w.def.id))));
    if(rounds<=0)return 0;
    w.reserve+=rounds;
    return rounds;
  }

  get canIssue(){
    const w=this.current;
    return !!w&&w.def.magSize>0&&w.reserve<this.supply(w.def.reserveMax);
  }

  recoverAmmo() {
    return this.issue(.5)>0;
  }

  private scaledMagSize(w: OwnedWeapon): number {
    const stats = reforgeStats(w.tier);
    return Math.ceil(w.def.magSize * (stats?.magMult ?? 1) * (w.attachment === 'mag' ? 1.3 : 1));
  }

  /** Full ammo resupply (power-up / ammo pack on all weapons). */
  get needsAmmo(){
    return this.owned.some(w=>w.def.magSize>0&&
      (w.mag<this.scaledMagSize(w)||w.reserve<this.supply(w.def.reserveMax)));
  }

  resupplyAll(): void {
    for (const w of this.owned) {
      w.mag = this.scaledMagSize(w);
      w.reserve = this.supply(w.def.reserveMax);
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
      ads: this.adsT >= .9,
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
    if(input.pressed('KeyH') && this.meleeTimer<=0 && this.reloadTimer<=0 && this.switchTimer<=0)this.inspect=1.55;
    if(input.mouse.left||input.aiming||input.pressed('KeyR')||input.pressed('KeyV')||player.isSprinting)this.inspect=0;
    // --- ADS ---
    const profile = handling(w.def.model,w.def.id);
    const aiming = !this.radioRaised && input.aiming && this.reloadTimer <= 0 && this.switchTimer <= 0 &&
      this.meleeTimer <= 0 && w.def.fireMode !== 'melee';
    const tune=this.armory.tune(w.def.id);
    const step = dt / (profile.raise*(tune===1?.8:tune===2?1.18:1));
    this.aimProgress = THREE.MathUtils.clamp(this.aimProgress + (aiming ? step : -step*1.45),0,1);
    if(this.adsT<.5 && this.aimProgress>=.5)this.events.onHandling?.('shoulder',w.def.id);
    player.aim = this.adsT = THREE.MathUtils.smoothstep(this.aimProgress,0,1);

    const baseFov = player.camera.userData.baseFov ?? 80;
    const zoom = profile.optic === 'scope' ? .45 : this.adsFovMult;
    const targetFov = baseFov * (1 - (1 - zoom) * this.adsT);
    if (player.camera.fov !== targetFov) player.setFOV(targetFov);

    // --- Timers ---
    this.fireTimer -= dt;
    this.switchTimer -= dt;
    this.meleeTimer -= dt;
    if(this.contactPending&&this.meleeTimer<=this.swingDuration*(this.heavy?.61:.72)){
      this.contactPending=false;
      this.meleeContact();
    }
    if (!input.mouse.left) this.burst = 0;
    this.slideTarget = Math.max(0,this.slideTarget-dt*12);
    this.kick *= Math.exp(-dt * profile.recovery);

    // A loaded shell can be fired without finishing the entire tube.
    const tube=w.def.model==='shotgun';
    if (this.reloadTimer > 0 && (input.pressed('KeyV') || (input.mouse.left && w.mag > 0))) {
      this.cancelReload();
    }
    // --- Reload animation state ---
    if (this.reloadTimer > 0) {
      const previous=1-this.reloadTimer/this.reloadDuration;
      this.reloadTimer -= dt;
      const t = Math.min(1, 1 - this.reloadTimer / this.reloadDuration);
      // Trigger on animation crossings so switching weapons cancels future sounds.
      if(!tube && previous<.16 && t>=.16)this.events.onHandling?.('release',w.def.id);
      if(!tube && previous<.63 && t>=.63)this.events.onReloadAction?.('insert');
      if(!tube && w.mag===0 && previous<.83 && t>=.83)this.events.onReloadAction?.('bolt');
      if(tube&&previous<.78&&t>=.78)this.events.onReloadAction?.('shell');
      if (this.reloadTimer <= 0) {
        this.finishReload();
        if(tube && !input.mouse.left && w.reserve>0 && w.mag<this.scaledMagSize(w)){
          this.consecutiveShell=true;
          this.reloadTimer+=this.reloadDuration;
        }
      }
    }

    // --- Input: reload --- (blocked while the radio is raised: one hand
    // holds the gun, the other holds the receiver)
    if (input.pressed('KeyR') && !this.radioRaised && w.def.fireMode !== 'melee' && this.reloadTimer <= 0 && this.switchTimer <= 0) {
      this.startReload();
    }

    // --- Input: melee ---
    const knife=w.def.fireMode==='melee';
    const heavy=knife && !input.pressed('KeyV') && (input.mouse.right || input.pressed('KeyZ'));
    const melee=input.pressed('KeyV') || (knife && input.mouse.left) || heavy;
    if(melee && this.fireTimer<=0 && this.meleeTimer<=0 && this.switchTimer<=0 && this.reloadTimer<=0){
      const cost=heavy?[28,34,20,32][tune]:knife?0:16;
      if(!cost||player.spendStamina(cost))this.performMelee(heavy,input.pressed('KeyV'));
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
    if (this.radioRaised) return;
    const w = this.current!;
    if (w.mag >= this.scaledMagSize(w) || w.reserve <= 0) return;
    this.reloadDuration = w.def.reloadTime * (this.armory.tune(w.def.id)===3?.85:1) * this.reloadSpeedMult * (w.attachment === 'loader' ? 0.75 : 1) * (w.mag > 0 ? 0.8 : 1);
    if(w.def.model==='shotgun') this.reloadDuration/=w.def.magSize;
    this.consecutiveShell=false;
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
    if(this.adsT===1 && this.burst===0 && w.def.pellets===1 && this.playerRef!.grounded &&
       Math.hypot(this.playerRef!.vel.x,this.playerRef!.vel.z)<0.2) return 0;
    const spread=THREE.MathUtils.lerp(w.def.spreadHip,w.def.spreadAds,this.adsT)
      * (this.playerRef!.isCrouching?0.8:1) * (1+Math.min(8,this.burst)*0.04);
    const moving = this.playerRef && Math.hypot(this.playerRef.vel?.x ?? 0, this.playerRef.vel?.z ?? 0) > 1 ? 1.4 : 1;
    return spread * (this.armory.tune(w.def.id)===3?1+.2*(1-this.adsT):1) * moving * (w.attachment === 'brake' ? 0.8 : 1);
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
    this.round={hit:false};
    this.events.onFire(w.def.soundId, origin, baseDir, w.def.id);
    this.events.onMuzzleFlash(muzzle, baseDir, (w.branch ? branchColor(w.branch) : w.def.tracerColor));

    this.recoil(w);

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
        {weapon:w.def.id,aimed:this.adsT>=.9,range:travel+bestT,round:this.round,point:end,surface:bestHit.surface,branch:w.branch,low:w.mag < this.scaledMagSize(w)/4,dir});
    } else {
      if(!wallHit.normal)return;
      const normal=wallHit.normal;
      const next=travel===0?continuation(w.def.model,wallHit,dir):undefined;
      if (wallHit.id) this.events.onCoverHit?.(wallHit.id,w.def.damage*dmgMult);
      // Prop collision boxes can extend well beyond their visible mesh.
      // Only structural walls have reliable surfaces for persistent decals.
      const wall=!wallHit.id && (wallHit.material==='metal'||wallHit.material==='masonry');
      this.events.onWallImpact(end,normal,wall,wallHit.material,!!next && wallHit.material==='metal');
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
        origin,shot:{weapon:w.def.id,aimed:this.adsT>=.9,round:{hit:false},branch:w.branch,low:w.mag < this.scaledMagSize(w)/4,dir},
        damage:w.def.damage*(reforgeStats(w.tier)?.damageMult ?? 1)*this.damageMult,
        head:w.def.headshotMult,
      };
    }

    this.events.onFire(w.def.soundId, origin, dir, w.def.id);
    this.events.onMuzzleFlash(this.rigs.get(w.def.id)!.muzzle.getWorldPosition(new THREE.Vector3()), dir, (w.branch ? branchColor(w.branch) : w.def.tracerColor));
    this.recoil(w);
  }

  private recoil(w: OwnedWeapon): void {
    const profile = handling(w.def.model,w.def.id);
    const tune=this.armory.tune(w.def.id);
    const control = (tune===1?1.15:tune===2?.8:1) * (this.playerRef!.isCrouching?0.8:1) * this.recoilMult * (w.attachment === 'brake' ? 0.65 : 1) * (1 - this.adsT * 0.25) * (1 + Math.min(this.burst, 8) * 0.035);
    const drift = profile.drift[this.burst++ % profile.drift.length] + (this.random() - .5) * .18;
    const impulse = w.def.recoilKick * control * (w.def.model === 'plasma' ? .6 : 1);
    this.playerRef!.applyRecoil(impulse, drift * w.def.recoilSide * control, profile.recovery);
    this.kick = Math.min(1, this.kick + .17 + impulse*.17);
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
        this.events.onHit(hit.id,impact.damage*(hit.isHead?impact.head:1),hit.isHead,proj.pos.clone(),{...impact.shot,range:impact.origin.distanceTo(proj.pos),point:proj.pos,surface:hit.surface});
      } else if(wall.id) this.events.onCoverHit?.(wall.id,impact.damage);
      if(!hit)this.events.onWallImpact(proj.pos.clone(),wall.normal!,false,wall.material);
    }
  }

  private performMelee(heavy:boolean,quick:boolean): void {
    const w = this.current!;
    const knife=w.def.fireMode==='melee';
    this.inspect=0;
    this.heavy=heavy;
    this.swingDuration=heavy?.83:knife?w.def.meleeCooldown!:.58;
    const tune=this.armory.tune(w.def.id);
    if(knife)this.swingDuration*=tune===1?.85:tune===2?1.12:1;
    this.meleeTimer=this.swingDuration;
    this.fireTimer=Math.max(this.fireTimer,this.swingDuration*.8);
    this.events.onMeleeSwing();
    // Quick escape and butt strikes stay immediate. A full knife stroke
    // samples the target and obstruction at contact, after the wind-up.
    this.contactPending=knife&&!quick;
    if(!this.contactPending)this.meleeContact();
  }

  private meleeContact(){
    const w=this.current!;
    const knife=w.def.fireMode==='melee';
    const damage=(knife?w.def.damage*(this.heavy?1.85:1):42)*this.damageMult;
    const reach=knife?w.def.meleeRange!:1.65;
    this.kick = Math.min(1, this.kick + .14);

    const cam = this.playerRef!.camera;
    const origin = cam.getWorldPosition(new THREE.Vector3());
    const dir = cam.getWorldDirection(new THREE.Vector3());
    const obstruction = this.collisionRef!.raycast(origin,dir,reach);
    const range = obstruction.dist;

    const hitboxes = this.getHitboxes!();
    // Sweep a short fan. All contacts still need a clear path to a visible mesh.
    const angleStep=knife&&!this.heavy&&this.armory.tune(w.def.id)===3?.114:.095;
    for(const angle of [0,-angleStep,angleStep]){
      const sweep=dir.clone().applyAxisAngle(MELEE_UP,angle);
      const limit=angle===0?range:this.collisionRef!.raycast(origin,sweep,reach).dist;
      const hit=firstImpact(origin,sweep,limit,hitboxes);
      if(!hit)continue;
      const point=origin.clone().addScaledVector(sweep,hit.distance);
      this.kick = this.heavy ? 1 : .78;
      this.events.onMeleeHit(hit.id,damage,{weapon:w.def.id,cut:knife?(this.heavy?'thrust':'slash'):undefined,point,surface:hit.surface,low:false,dir:sweep});
      return;
    }
    if (obstruction.normal) this.kick = .9;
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

  /** Raised radio: the left hand leaves the foregrip and pulls the
   *  receiver up from the belt. The radio is parented under the support
   *  palm so it rides the hand instead of floating through the gun. */
  private updateRadioGrab(dt: number, rig: WeaponRig): void {
    const hand = rig.support;
    if (!hand || !this.radioModel) {
      if (this.radioHeld && this.radioModel && this.playerRef) {
        this.playerRef.camera.add(this.radioModel);
        this.radioModel.position.copy(WAIST_POS);
        this.radioHeld = false;
      }
      return;
    }
    this.radioGrab = THREE.MathUtils.damp(this.radioGrab, this.radioRaised ? 1 : 0, 6, dt);
    if (this.radioGrab > 0.02 && this.radioModel.parent !== hand) {
      hand.add(this.radioModel);
      this.radioHeld = true;
    }
    if (this.radioHeld && this.radioModel.parent === hand) {
      this.radioModel.position.set(0, -0.078, 0.006);
      this.radioModel.rotation.set(0.12, 0, -0.06);
    }
    if (this.radioGrab <= 0.02 && this.radioHeld && this.playerRef) {
      this.playerRef.camera.add(this.radioModel);
      this.radioModel.position.copy(WAIST_POS);
      this.radioModel.rotation.set(0.1, -0.25, 0.15);
      this.radioHeld = false;
    }
    if (this.radioGrab > 0) {
      hand.position.lerp(GRAB_POS, this.radioGrab);
      hand.rotation.set(
        THREE.MathUtils.lerp(hand.rotation.x, 0.15, this.radioGrab),
        THREE.MathUtils.lerp(hand.rotation.y, -0.25, this.radioGrab),
        THREE.MathUtils.lerp(hand.rotation.z, -0.35, this.radioGrab));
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
    const knife=w.def.fireMode==='melee';
    const compact=w.def.model==='pistol';
    const hipPos = knife?new THREE.Vector3(.214,-.157,-.382):compact?new THREE.Vector3(.149,-.119,-.389):new THREE.Vector3(.165,-.166,-.345);
    const profile = handling(w.def.model,w.def.id);
    // Translate the optical axis onto the camera ray. Aimed kick travels along it.
    const adsPos = new THREE.Vector3(0,0,-profile.eye);
    if (rig.sight) adsPos.sub(rig.sight.position);
    const pos = hipPos.lerp(adsPos,this.adsT);
    const sway = 1 - this.adsT;
    pos.x += this.swayX*sway;
    pos.y += (this.swayY+bob)*sway;
    const kick = this.kick * (1.13-.37*Math.sin(Math.PI*this.kick)) * (player.reducedMotion ? .3 : 1);
    pos.z += kick * .045;

    // Switch animation: dip down
    if (this.switchTimer > 0) {
      const t = 1 - this.switchTimer / this.drawDuration;
      pos.y -= (1-THREE.MathUtils.smoothstep(t,0,1)) * .18;
    }

    const progress = 1 - Math.max(0, this.reloadTimer) / this.reloadDuration;
    const smooth = THREE.MathUtils.smoothstep;
    const tube=w.def.model==='shotgun';
    const more=tube&&this.reloadTimer>0&&!input.mouse.left&&w.reserve>1&&w.mag+1<this.scaledMagSize(w);
    const repeat=tube&&this.reloadTimer>0&&this.consecutiveShell;
    const up=repeat?1:smooth(progress,0,tube?.23:.205);
    const down=more?0:smooth(progress,tube?.76:w.mag===0?.84:.69,1);
    const motion=player.reducedMotion?.28:1;
    const tilt=(up-down)*motion*(tube?.48:w.def.model==='lmg'?.81:1);
    const seatAt=tube?.78:.63;
    const seat=(smooth(progress,seatAt-.06,seatAt)-smooth(progress,seatAt,seatAt+.085))*motion;
    const pull=(smooth(progress,.16,.27)-smooth(progress,.27,.42))*motion*(tube?0:1);
    pos.y+=seat*.017-pull*.015;
    pos.z-=seat*.012;
    const slash=!knife&&this.meleeTimer>0 ? Math.sin(Math.PI*this.meleeTimer/this.swingDuration)*.54*motion:0;
    const forward=player.camera.getWorldDirection(TMP_V1);
    const reach = knife ? .46 : w.def.model === 'pistol' ? .58 : .96;
    const origin = player.camera.getWorldPosition(new THREE.Vector3());
    const clearance = this.collisionRef!.raycast(origin, forward, reach).dist;
    const near = 1 - smooth(clearance, .16, reach);
    const sprint=player.isSprinting&&!input.mouse.left;
    this.lowered=THREE.MathUtils.damp(this.lowered,sprint?1:near*.84,1.9/profile.raise,dt);
    const lower=this.lowered*(1-this.adsT)*motion;
    const check=Math.sin(this.inspect/1.55*Math.PI)*motion;
    const [across,lift,depth,yaw,roll]=inspection[w.def.id]??inspection.m4;
    const turn=Math.sin(this.inspect/1.55*Math.PI*2)*check;
    pos.x-=check*across+lower*.045;
    pos.y+=check*lift-lower*.066;
    pos.z+=lower*.135-check*depth;
    pos.x+=Math.cos(this.stride*.5)*.023*lower;
    pos.x -= tilt * 0.055 + slash * 0.24;
    pos.y += tilt * 0.092 + slash * 0.09;
    pos.z -= tilt * 0.116 + slash * 0.14;
    // Hand tremor never affects the camera, sight axis or shot direction.
    this.strainClock+=dt;
    const strain=player.reducedMotion?0:(1-smooth(player.health,10,32))*sway;
    pos.x+=strain*.0026*Math.sin(this.strainClock*37);
    pos.y+=strain*(.003*Math.sin(this.strainClock*5)+.0016*Math.cos(this.strainClock*51));
    rig.group.position.copy(pos);
    rig.group.rotation.set(
      check*.19-lower*.51+(kick * .19 + this.swayY * .5)*sway + tilt * 0.23 + seat*.045,
      check*yaw+turn*.12+lower*.57-this.swayX * 0.6*sway + tilt * 0.36 + slash * 0.8,
      check*roll+turn*.26+lower*.31+this.swayX * 0.3*sway - tilt * 0.83 - slash * 1.1,
    );

    rig.group.rotation.z+=strain*.011*Math.sin(this.strainClock*29);
    if(knife){
      const t=1-Math.max(0,this.meleeTimer)/this.swingDuration;
      poseKnife(rig.group,t,this.heavy,motion,check);
      poseReload(rig,'knife',w.def.id,0,false);
      this.updateRadioGrab(dt, rig);
      return;
    }
    // Leave the pistol locked back until the release cue. Pump once per shot.
    const kind = w.def.model;
    const pistol = kind === 'pistol';
    const empty = w.mag === 0;
    const locked = pistol && empty && (this.reloadTimer <= 0 || progress < .83);
    const cycle = 1 - Math.max(0, this.fireTimer) * w.def.rpm * this.fireRateMult / 60;
    const pump = smooth(cycle,.15,.42) - smooth(cycle,.45,.73);
    this.slideOffset = THREE.MathUtils.damp(this.slideOffset,this.slideTarget,this.slideTarget>this.slideOffset?92:45,dt);
    rig.slide.position.z = tube ? pump*.089 : locked ? .048 : this.slideOffset*(pistol?.062:.014);

    poseReload(rig,kind,w.def.id,progress,empty,repeat,more,
      1-smooth(cycle,0,.35));
    this.updateRadioGrab(dt, rig);
    if(kind==='marksman'&&this.reloadTimer<=0){
      const lift=smooth(cycle,.09,.21)-smooth(cycle,.67,.78);
      const pull=smooth(cycle,.19,.38)-smooth(cycle,.46,.7);
      rig.handle.rotation.z=lift*.55;
      rig.handle.position.z=pull*.075;
      rig.slide.position.z=pull*.055;
    }
  }
}


// Wind-up, contact, overshoot and recovery have different timing.
// Apply in camera space after sway and sprint, before wrist compensation.
export function poseKnife(group:THREE.Group,t:number,heavy:boolean,motion:number,inspect:number){
  const smooth=THREE.MathUtils.smoothstep;
  const wind=heavy?.22:.12,contact=heavy?.39:.28;
  const draw=(smooth(t,0,wind)-smooth(t,wind,contact))*motion;
  const drive=(smooth(t,wind,contact)-smooth(t,heavy?.51:.32,.88))*motion;
  const follow=(smooth(t,contact,.52)-smooth(t,.52,1))*motion;
  const p=group.position,r=group.rotation;
  p.x+=.039*draw-(heavy?.14:.116)*drive-(heavy?.014:.165)*follow;
  p.y+=.023*draw+.085*drive-.028*follow;
  p.z+=.046*draw-(heavy?.258:.13)*drive+.021*follow;
  r.x+=.36+.21*draw-.18*drive-.27*follow;
  r.y+=.59-.33*draw+(heavy?-.38:-.26)*drive+(heavy?-.03:.52)*follow-.48*inspect;
  r.z+=-.23+.38*draw-(heavy?.19:.95)*drive-.48*follow+.54*inspect;
}

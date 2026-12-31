import {Tactics} from '../ai/Traits';
import {Grab} from '../combat/Grab';
import {Trauma,contact} from '../combat/Trauma';
import {Awareness,heard,sounds,sees,type PlayerSignal,type Sound} from '../ai/Perception';
import {Investigation} from '../ai/Investigation';
import { BossFight } from './BossFight';
import { bosses, type BossSpec } from '../systems/Bosses';
import { floorAt } from '../world/Elevation';
import * as THREE from 'three';
import type { CollisionWorld, AABB } from '../world/Collision';
import type { NavigationGrid } from '../systems/Navigation';
import { buildCorpse, poseCorpse, wound, type PartRefs } from './Corpse';
import { ImpactDebris } from '../systems/ImpactDebris';
import type { HitboxEntry, Shot } from './WeaponSystem';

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
  onAttackPlayer: (zombieId: number, damage: number, fromX: number, fromZ: number, bite?:boolean) => void;
  onZombieKilled: (zombieId: number, wasHeadshot: boolean, isMelee: boolean, pos: THREE.Vector3, archetype: string) => void;
  onBreakBarricade: (barricadeId: string, damage: number, zombieId: number) => void;
  onLink?: (nest: THREE.Vector3, boss: THREE.Vector3) => void;
  onSmash?: (pos: THREE.Vector3, radius:number, damage:number) => void;
  onSpit: (from: THREE.Vector3, to: THREE.Vector3) => void;
  onGroan: (pos: THREE.Vector3, type:string) => void;
  onTrail?:(pos:THREE.Vector3)=>void;
  onFootstep: (pos: THREE.Vector3, sprint: boolean) => void;
  onBurn?: (pos:THREE.Vector3)=>void;
  onScream: (pos: THREE.Vector3) => void;
}

export interface Zombie {
  id: number;
  def: ArchetypeDef;
  parts: PartRefs;
  hasHelmet: boolean;
  pos: THREE.Vector3;
  prevPos: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  mind:Awareness;
  tactics:Tactics;
  state: 'dormant' | 'rising' | 'wander' | 'spawn' | 'pursue' | 'attack' | 'stagger' | 'dying' | 'climb' | 'search';
  stateTimer: number;
  animPhase: number;
  basePace: number;
  speedMod: number;
  speedModTimer: number;
  burns: {amount:number; remaining:number}[];
  trauma:Trauma;
  marks:THREE.Mesh[];
  deathTime: number;
  fallLimit?: number;
  stumble?:number;
  advance?: number;
  heldTime?: number;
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
}

interface ZombieContext {
    playerX: number; playerZ: number; playerY?: number;
    velocity?: THREE.Vector3; siege?: boolean;
    nav: NavigationGrid;
    collision: CollisionWorld;
    barricadeBoxes: Array<{ id: string; box: AABB; alive: boolean; hp?:number; maxHp?:number }>;
    time: number;
    signal?:PlayerSignal;
    allowGrab?:boolean;
}

const TMP = new THREE.Vector3();
const SEP_CELL = 1.2;

export class ZombieSystem {
  readonly fight: BossFight;
  dismemberment=true;
  perception=1;
  hearingBoost=1;
  readonly grab=new Grab();
  readonly debris=new ImpactDebris();
  private zombies: Zombie[] = [];
  private routes=new Investigation();
  private target=new THREE.Vector3();
  private beamTarget=new THREE.Vector3();
  private nextId = 1;
  private nextShambler = 0;

  private body(def:ArchetypeDef){
    const kind=def.isBoss?'boss':def.id;
    return buildCorpse(kind,kind==='shambler'?this.nextShambler++:this.nextId);
  }
  private callbacks: ZombieCallbacks;
  private scene: THREE.Scene;
  private animDistance = 60;
  private buckets:Zombie[][]=[];
  private sepGrid = new Map<number, Zombie[]>();

  constructor(callbacks: ZombieCallbacks, scene: THREE.Scene, private random = Math.random) {
    this.callbacks = callbacks;
    this.scene = scene;
    this.fight = new BossFight(scene);
    scene.add(this.debris);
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

  get actors():readonly Zombie[]{ return this.zombies; }

  senses(){
    let sleeping=0,searching=0,hunting=0,idle=0;
    for(const z of this.zombies){
      if(!z.active||z.state==='dying')continue;
      if(z.state==='dormant')sleeping++;
      else if(z.def.isBoss||z.mind.sight||z.state==='attack')hunting++;
      else if(z.state==='wander')idle++;
      else searching++;
    }
    return {sleeping,searching,hunting,idle};
  }

  get activeCount(): number {
    let n = 0;
    for (const z of this.zombies) if (z.active && z.state !== 'dying') n++;
    return n;
  }

  private pushActors: Array<{ x: number; z: number; yaw: number }> = [];
  /** Positions for the furniture physics layer (infected shove light props). */
  actorPositions(): Array<{ x: number; z: number; yaw: number }> {
    const out = this.pushActors; let count = 0;
    for (const z of this.zombies) {
      if (z.active && z.state !== 'dying' && z.state !== 'dormant') {
        const a = out[count++] ??= { x: 0, z: 0, yaw: 0 };
        a.x = z.pos.x; a.z = z.pos.z; a.yaw = z.yaw;
      }
    }
    out.length = count;
    return out;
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
    const parts = this.body(def);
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
      hasHelmet: !!(def.armored || def.isBoss),
      pos: new THREE.Vector3(x, 0, z),
      prevPos: new THREE.Vector3(x, 0, z),
      yaw: this.random() * Math.PI * 2,
      hp,
      maxHp: hp,
      mind:new Awareness(),tactics:new Tactics(),
      state:'spawn',
      stateTimer: 0,
      animPhase: this.random() * Math.PI * 2,
      basePace: 1,
      speedMod: 1,
      speedModTimer: 0,
      burns: [],
      trauma:new Trauma(),marks:[],
      deathTime: 0,
      killByHeadshot: false,
      killByMelee: false,
      groanTimer: 1 + this.random() * 4,
      footTimer: 0,
      screamTimer: 3 + this.random() * 3,
      attackCooldown: 0,
      staggerVel: new THREE.Vector3(),
      active: true,
      hitbox: { id, head: { x, y: 1.72 * def.scale, z }, body: [{ x, y: 1.25 * def.scale, z }, { x, y: 0.95 * def.scale, z }, { x, y: 0.55 * def.scale, z }], radius: 0.3 * def.scale },
      spawnY: 0,
    };
  }

  private reconfigure(z: Zombie, def: ArchetypeDef, x: number, z2: number): void {
    const rebuild = z.def.isBoss || def.isBoss || z.def.id !== def.id;
    z.def = def;
    z.hasHelmet = !!(def.armored || def.isBoss);
    z.pos.set(x, 0, z2);
    z.prevPos.set(x, 0, z2);
    z.yaw = this.random() * Math.PI * 2;
    z.hp = def.hp;
    z.maxHp = def.hp;
    z.mind.reset();
    z.tactics.reset();
    z.state = 'spawn';
    z.stateTimer = 0;
    z.animPhase = this.random() * Math.PI * 2;
    z.speedMod = 1;
    z.speedModTimer = 0;
    z.burns.length = 0;
    z.trauma=new Trauma();
    for(const mark of z.marks)mark.removeFromParent();
    z.marks.length=0;
    z.deathTime = 0;
    z.stumble=0;
    z.advance=0;
    z.heldTime=0;
    z.killByHeadshot = false;
    z.killByMelee = false;
    z.groanTimer = 1 + this.random() * 4;
    z.footTimer = 0;
    z.screamTimer = 3 + this.random() * 3;
    z.attackCooldown = 0;
    z.staggerVel.set(0, 0, 0);
    z.active = true;
    z.spawnY = 0;
    if (rebuild) {
      this.scene.remove(z.parts.root);
      z.parts = this.body(def);
      this.scene.add(z.parts.root);
    }
    for(const part of z.parts.root.children) part.rotation.set(0,0,0);
    z.parts.root.scale.setScalar(def.scale);
    z.parts.root.visible = true;
  }

  spawn(archetypeId: string, x: number, z: number, hpScale = 1, speedScale = 1, spec:BossSpec = bosses[2]): Zombie | null {
    if (archetypeId==='boss' && this.fight.status) return null;
    const def = archetypeId==='boss' ? {...ARCHETYPES.boss,...spec} : ARCHETYPES[archetypeId];
    if (!def) return null;
    const zb = this.acquire(def, x, z);
    for(const child of zb.parts.root.children) child.visible=true;
    zb.pos.y = floorAt(x,z);
    zb.parts.root.position.copy(zb.pos);
    zb.parts.root.rotation.set(0,zb.yaw,0);
    zb.hitbox.model=zb.parts.root;
    this.updateHitbox(zb);
    if (hpScale !== 1) {
      zb.hp = Math.round(zb.hp * hpScale);
      zb.maxHp = zb.hp;
    }
    zb.basePace = speedScale;
    if (def.isBoss) this.fight.start(zb,spec);
    return zb;
  }

  // Substitute a queued shambler for a recently fallen, intact body.
  reanimate(p:THREE.Vector3,nav:NavigationGrid,world:CollisionWorld,hp:number,speed:number){
    for(const z of this.zombies){
      if(!z.active||z.state!=='dying'||z.def.id!=='shambler'||z.killByHeadshot||
         !z.trauma.canGrab||z.trauma.jaw||!z.parts.head.visible||
         !z.parts.armL.visible||!z.parts.armR.visible||!z.parts.legL.visible||!z.parts.legR.visible||
         z.deathTime<1||z.deathTime>=4)continue;
      const {x,y,z:depth}=z.pos,rotation=z.parts.root.rotation;
      const distance=Math.hypot(x-p.x,depth-p.z);
      if(distance<6||distance>18||Math.abs(y-floorAt(p.x,p.z))>1||Math.abs(rotation.x)<1.35||
         !(nav.dist[nav.cellIndex(x,depth)]<65535)||
         !world.clearSegment(p.x,p.y,p.z,x-p.x,y+.4-p.y,depth-p.z))continue;
      const yaw=rotation.y+(rotation.x>0?Math.PI:0);
      this.reconfigure(z,z.def,x,depth);
      z.pos.y=y;
      z.hp=z.maxHp=Math.round(z.def.hp*hp);
      z.basePace=speed;
      this.layDormant(z,yaw);
      z.mind.remember(p.x,p.z,8);
      this.wake(z);
      return true;
    }
    return false;
  }

  hideCrawler(z:Zombie,yaw:number){
    if(z.def.id!=='shambler'||z.state!=='spawn')return;
    z.trauma.load.legL=1;
    z.trauma.collapse=1;
    z.tactics.trait='lurker';
    z.yaw=yaw;
    z.state='dormant';
    this.animateWalk(z,0,0);
    this.updateHitbox(z);
  }

  layDormant(z:Zombie,yaw:number,lurker=false){
    if(z.def.id!=='shambler'||z.state!=='spawn')return;
    z.yaw=yaw;
    z.state='dormant';
    z.tactics.trait=lurker?'lurker':'corpse';
    this.poseRising(z,lurker?.51:0);
    this.updateHitbox(z);
  }

  // Head turns first. Sit up around the hips, then pull the feet under
  // the torso. Compensate for the root pivot so the heels stay planted.
  private poseRising(z:Zombie,t:number){
    const {root,head,armL,armR,legL,legR,variant}=z.parts;
    const side=variant%2?1:-1;
    const sit=THREE.MathUtils.smoothstep(t,.12,.68);
    const stand=THREE.MathUtils.smoothstep(t,.48,1);
    const turn=THREE.MathUtils.smoothstep(t,0,.28);
    const flat=1-stand;
    const angle=-Math.PI*.5*(1-sit)+.35*(sit-stand);
    const legs=-Math.PI*.5*flat;
    const shift=.78*(Math.sin(legs)-Math.sin(angle));
    root.position.set(z.pos.x+Math.sin(z.yaw)*shift,
      z.pos.y+.19*flat+.78*(Math.cos(legs)-Math.cos(angle)),z.pos.z+Math.cos(z.yaw)*shift);
    root.rotation.set(angle,z.yaw,side*.08*flat);
    legL.rotation.set(legs-angle,0,-.15*flat);
    legR.rotation.set(legs-angle,0,.08*flat);
    head.rotation.set(.15+.5*(turn-sit),side*.53*(1-turn),side*.17*flat);
    armL.rotation.set(-1.12*turn,0,-.34*flat);
    armR.rotation.set(-.55*stand,0,.52*flat);
  }

  private wake(z:Zombie){
    if(z.state!=='dormant')return;
    z.state=z.def.isCrawler||z.trauma.down?'search':'rising';
    z.stateTimer=0;
    this.callbacks.onGroan(z.pos.clone(),'wake');
  }

  noiseMask?:(x:number,z:number)=>number;
  acousticResolver?:(source:{x:number;y:number;z:number},listener:{x:number;y:number;z:number})=>number;
  noise(source:THREE.Vector3,sound:Sound,world:CollisionWorld,acoustic?:(source:{x:number;y:number;z:number},listener:{x:number;y:number;z:number})=>number){
    const resolver=acoustic??this.acousticResolver;
    for(const z of this.zombies){
      if(!z.active||z.def.isBoss||z.state==='dying'||z.mind.sight)continue;
      const radius=sounds[sound]*this.perception*this.hearingBoost;
      if((source.x-z.pos.x)**2+(source.z-z.pos.z)**2>=radius*radius)continue;
      const factor=resolver?.({x:source.x,y:source.y+.85,z:source.z},{x:z.pos.x,y:z.pos.y+.85,z:z.pos.z});
      const strength=heard(z.pos,source,sound,world,this.perception*this.hearingBoost*(this.noiseMask?.(z.pos.x,z.pos.z)??1),factor);
      if(sound==='breach'&&z.state!=='dormant'&&z.mind.memory>0){
        // Peel nearby searchers toward an open breach without losing contact.
        const dx=source.x-z.pos.x,dz=source.z-z.pos.z;
        if(strength>0&&dx*dx+dz*dz<49&&this.clearPath(z,dx,dz,source.y-z.pos.y,world)){
          z.tactics.divert=3;
          z.tactics.gateX=source.x;
          z.tactics.gateZ=source.z;
        }
        continue;
      }
      if(z.mind.listen(source,strength))this.wake(z);
    }
  }

  // A radio pulse gives stragglers a single location, never a live lock.
  awaken(source:THREE.Vector3){
    for(const z of this.zombies)if(z.active&&z.state==='dormant'){
      z.mind.remember(source.x,source.z,15);
      this.wake(z);
    }
  }

  investigateHold(x:number,z:number,limit:number,seconds:number){
    let sent=0;
    for(const actor of this.zombies){
      if(sent>=limit)break;
      if(!actor.active||actor.def.id!=='shambler'||actor.mind.sight||actor.mind.memory>0||
         (actor.state!=='wander'&&actor.state!=='search')||Math.hypot(actor.pos.x-x,actor.pos.z-z)>24)continue;
      actor.mind.remember(x,z,seconds);
      sent++;
    }
    return sent;
  }

  rally(source:THREE.Vector3){
    for(const z of this.zombies){
      if(!z.active||z.def.isBoss||z.state==='dying'||z.mind.sight)continue;
      z.mind.remember(source.x,source.z,35);
      this.wake(z);
    }
  }

  ignite(id:number,amount:number) {
    const target = this.zombies.find(z=>z.active && z.id===id && z.state!=='dying');
    if (!target) return;
    const last = target.burns.at(-1);
    if (last && last.remaining === 3) last.amount += amount;
    else target.burns.push({amount,remaining:3});
  }

  /** Apply damage. Returns true if the zombie died from this hit. */
  damage(id: number, damage: number, isHead: boolean, fromX: number, fromZ: number, isMelee = false,shot?:Shot): boolean {
    const z = this.zombies.find((zz) => zz.id === id && zz.active && zz.state !== 'dying');
    if (!z) return false;

    let dmg = damage * this.fight.multiplier(z,isHead,fromX,fromZ);
    if (z.def.armored && !isHead) dmg *= 0.35; // armored: body shots heavily reduced
    const trauma=z.trauma;
    const part=!z.def.isBoss && shot ? contact(z.parts,shot) : undefined;
    const dx=shot?.dir.x ?? z.pos.x-fromX,dz=shot?.dir.z ?? z.pos.z-fromZ;
    const blastLeg=dx*Math.cos(z.yaw)-dz*Math.sin(z.yaw)>0?'legL':'legR';
    const limb=part?.limb ?? (shot?.blast && !z.def.isBoss ? blastLeg : undefined);
    const impact=Math.min(.45,.09+dmg/300)*(1-z.def.staggerResist);
    // Separate visual impulse from the gameplay stagger and damage rolls.
    const weight=shot?.cut==='thrust'?1.45:shot?.weapon==='shotgun'?1.25:
      shot?.weapon==='hammer'||shot?.weapon==='marksman'?1.38:
      shot?.weapon==='mp5'||shot?.weapon==='viper'?.73:1;
    trauma.recoil(z.yaw,dx,dz,Math.min(.58,impact*weight+(shot?.weapon==='shotgun'?trauma.reaction*.45:0)));
    if (isMelee) trauma.lateral = shot?.cut === 'thrust' ? .18 : .92;
    else if (part?.limb === 'armL' || part?.limb === 'armR')
      trauma.lateral = part.limb === 'armL' ? -.72 : .72;
    if(shot?.surface?.userData.jaw && !z.def.isBoss)trauma.jaw=true;
    const broken=limb && trauma.injure(limb,dmg*(part?.joint?1.45:1),z.maxHp);
    // Limb trauma and fatal damage have separate thresholds. A disabling
    // shot can leave an active threat, even when the joint is destroyed.
    z.hp-=part && !isMelee ? dmg*(part.arm ? .66 : .73) : dmg;
    if(shot && this.dismemberment && !z.def.isBoss){
      if(z.hp<=0 && isHead){
        this.debris.release(z.parts.head,shot.dir);
      }else if(limb && (broken || (z.hp<=0 && dmg>=45)) && z.parts[limb].visible){
        this.debris.release(z.parts[limb],shot.dir);
      }else if(shot.point && (z.hp>0||shot.cut)){
        wound(limb?z.parts[limb]:isHead?z.parts.head:z.parts.torso,shot.point,z.marks,shot.cut);
      }
    }
    if(z.hp>0 && !z.def.isBoss){
      this.wake(z);
      z.mind.remember(fromX,fromZ,10);
    }
    const interrupted=this.grab.actor===z && (!trauma.canGrab || isMelee || isHead || dmg>=30);
    const staggerChance=Math.min(.9,dmg/z.maxHp*6)*(1-z.def.staggerResist);
    if(z.hp>0 && z.state!=='rising' && (interrupted || broken || this.random()<staggerChance)){
      if(this.grab.actor===z)this.grab.release();
      // Successive pellets in the same tick build one bounded impulse.
      const momentum=z.state==='stagger'?z.staggerVel.length()*.7:0;
      z.tactics.lunge=0;
      z.state='stagger';
      z.spawnY=0;
      z.stateTimer=broken ? .62 : .35+this.random()*.25;
      z.staggerVel.set(dx,0,dz).normalize().multiplyScalar(Math.min(5,1.5+dmg/35+momentum));
    }
    if(z.hp<=0){
      if(shot && !z.def.isBoss){
        const momentum=z.state==='stagger'?z.staggerVel.length():0;
        z.staggerVel.copy(shot.dir).setY(0).multiplyScalar(Math.min(5,momentum+dmg/32));
      }
      this.kill(z, isHead, isMelee);
      return true;
    }
    return false;
  }

  shove(x:number,z:number){
    const actor=this.grab.actor;
    if(!actor || !this.grab.held)return;
    this.grab.release();
    actor.state='stagger';
    actor.stateTimer=.7;
    actor.staggerVel.set(actor.pos.x-x,0,actor.pos.z-z).normalize().multiplyScalar(6);
  }

  blast(id:number,damage:number,source:THREE.Vector3){
    const actor=this.zombies.find(z=>z.active&&z.id===id);
    if(!actor)return;
    const dir=actor.pos.clone().sub(source).setY(.25).normalize();
    this.damage(id,damage,false,source.x,source.z,false,{dir,low:false,blast:true});
  }

  private kill(z: Zombie, wasHeadshot: boolean, isMelee: boolean): void {
    if(this.grab.actor===z)this.grab.release();
    if (z.def.isBoss) this.fight.reset();
    const prone=z.state==='dormant'||z.state==='rising';
    z.state = 'dying';
    z.stateTimer = 0;
    z.fallLimit=undefined;
    z.deathTime = prone ? .7 : 0;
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

  // Slot IDs affect flanking and attack poses. A new run must start from
  // the same pool order, regardless of how many actors the last run used.
  resetRun(){
    this.clearAll();
    for(const z of this.zombies) z.parts.root.removeFromParent();
    this.zombies.length=0;
    this.buckets.length=0;
    this.nextId=1;
    this.nextShambler=0;
  }

  clearAll(): void {
    this.grab.reset();
    this.debris.reset();
    this.fight.reset();
    for (const z of this.zombies) {
      z.active = false;
      z.parts.root.visible = false;
    }
    this.sepGrid.clear();
  }

  nearestVisible(p:THREE.Vector3,range:number,world:CollisionWorld,skipBoss:boolean,wireYaw?:number) {
    let best:Zombie | undefined;
    for(const z of this.zombies) {
      if(!z.active || z.state==='dying' || (skipBoss && z.def.isBoss)) continue;
      if(wireYaw!==undefined){
        const dx=z.pos.x-p.x,dz=z.pos.z-p.z;
        if(Math.abs(dx*Math.sin(wireYaw)+dz*Math.cos(wireYaw))>.55 ||
           Math.abs(dx*Math.cos(wireYaw)-dz*Math.sin(wireYaw))>.95)continue;
      }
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

  update(dt: number, ctx: ZombieContext): void {
    this.grab.tick(dt);
    this.debris.step(dt);
    this.target.set(ctx.playerX,ctx.playerY??0,ctx.playerZ);
    this.routes.begin();
    // Arena spans fewer than 1024 cells per axis. Pool occupied buckets
    // and store references so neighbor lookup never scans the entire horde.
    this.sepGrid.clear();
    let used=0;
    for(const z of this.zombies){
      if(!z.active)continue;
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
      if(z.state!=='dying')z.trauma.pose(z.parts,dt,z.animPhase);
    }
  }

  // Transfer one shove to a body directly in the path of a hard impact.
  // Both residual speeds stay below the transfer threshold.
  private bump(z:Zombie,world:CollisionWorld){
    const v=z.staggerVel;
    if(v.lengthSq()<9)return;
    const cx=Math.floor(z.pos.x/SEP_CELL),cz=Math.floor(z.pos.z/SEP_CELL);
    for(let x=cx-1;x<=cx+1;x++)for(let y=cz-1;y<=cz+1;y++){
      const bucket=this.sepGrid.get(x+1024*y);
      if(!bucket)continue;
      for(const other of bucket){
        if(other===z||other.def.isBoss||!other.active||other.trauma.down)continue;
        if(other.state!=='pursue' && other.state!=='search' && other.state!=='wander')continue;
        const dx=other.pos.x-z.pos.x,dz=other.pos.z-z.pos.z;
        if(dx*v.x+dz*v.z<=0||dx*dx+dz*dz>.85*.85||Math.abs(z.pos.y-other.pos.y)>.5)continue;
        if(!this.clearPath(z,dx,dz,0,world))continue;
        other.state='stagger';
        other.stateTimer=.28;
        other.staggerVel.copy(v).multiplyScalar(.42);
        other.trauma.recoil(other.yaw,v.x,v.z,.18);
        v.multiplyScalar(.42);
        return;
      }
    }
  }

  // Followers copy a single observed lead at a time. Never relay another
  // follower's rumor or query the player's current location through a wall.
  private coordinate(z:Zombie,ctx:ZombieContext){
    const {mind:m,pos:p,tactics:t}=z;
    if(t.trait==='breacher'&&m.memory>0){
      let best=64;
      for(const b of ctx.barricadeBoxes){
        if(!b.alive||!b.maxHp||b.hp===undefined||b.hp>=b.maxHp)continue;
        const q=b.box,x=(q.minX+q.maxX)/2,zz=(q.minZ+q.maxZ)/2;
        const dx=x-p.x,dz=zz-p.z,d=dx*dx+dz*dz;
        if(d>=best||d<.1||p.y>=q.maxY||p.y+1<q.minY)continue;
        const acrossX=q.maxX-q.minX<q.maxZ-q.minZ;
        if((acrossX?(m.x-x)*dx:(m.z-zz)*dz)<0)continue;
        if(!ctx.collision.clearSegment(p.x,p.y+.8,p.z,dx,0,dz,true))continue;
        // Keep the real investigation target for when the planks give way.
        t.x=x;t.z=zz;best=d;
      }
      t.breach=best<64;
    }
    if(t.trait!=='follower'||m.memory>3)return;
    const x=Math.floor(p.x/SEP_CELL),zz=Math.floor(p.z/SEP_CELL);
    for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
      const bucket=this.sepGrid.get(x+i+1024*(zz+j));
      if(!bucket)continue;
      for(const lead of bucket){
        if(lead===z||lead.tactics.trait==='follower'||lead.mind.memory<4||lead.state==='dying'||
          lead.pos.distanceToSquared(p)>25)continue;
        if(!this.clearPath(z,lead.pos.x-p.x,lead.pos.z-p.z,lead.pos.y-p.y,ctx.collision))continue;
        m.remember(lead.mind.x,lead.mind.z,Math.min(7,lead.mind.memory));
        return;
      }
    }
  }

  private updateZombie(z: Zombie, dt: number, ctx: ZombieContext): void {
    const { playerX, playerZ, nav, collision, barricadeBoxes } = ctx;
    const m=z.mind,tactics=z.tactics;
    tactics.cooldown-=dt;
    z.stumble=Math.max(0,(z.stumble??0)-dt);
    tactics.nextScan-=dt;
    const injury=z.trauma;
    const crawling=z.def.isCrawler||injury.down;
    m.strength=Math.max(0,m.strength-45*dt);
    m.retry-=dt;
    m.scan-=dt;
    z.attackCooldown -= dt;
    z.speedModTimer -= dt;
    if (z.speedModTimer <= 0 && z.speedMod !== 1) z.speedMod = 1;

    if(z.state==='dormant'){
      if(m.scan<=0){
        m.scan=.12;
        z.parts.head.getWorldPosition(this.beamTarget);
        const lurking=tactics.trait==='lurker'||z.def.isCrawler;
        if((lurking&&z.pos.distanceToSquared(this.target)<36&&
          sees(z.pos,z.yaw,.92,this.target,ctx.signal,collision,false,this.perception))||
          sees(this.beamTarget,z.yaw,0,this.target,ctx.signal,collision,true) ||
          sees(z.pos,z.yaw,.2,this.target,ctx.signal,collision,true)){
          m.remember(playerX,playerZ,8);
          this.wake(z);
        }
      }
      return;
    }
    if(z.state==='rising'){
      z.stateTimer+=dt;
      const duration=tactics.trait==='lurker'?.69:1.15;
      this.poseRising(z,1-(1-z.stateTimer/duration)*(tactics.trait==='lurker'?.49:1));
      this.updateHitbox(z);
      if(z.stateTimer>=duration){
        z.state='search';
        z.stateTimer=0;
        m.scan=0;
      }
      return;
    }

    // --- Spawn state: rise from ground ---
    if (z.state === 'spawn') {
      z.stateTimer += dt;
      const t = Math.min(1, z.stateTimer / 1.1);
      z.spawnY = -2.2 * (1 - t);
      this.animateWalk(z,dt,0);
      if(!crawling) z.parts.root.rotation.x+=.32*(1-t);
      this.updateHitbox(z);
      if (t >= 1) {
        z.state = 'search';
        // Unassigned reinforcements converge on the initial breach signal.
        if(!m.memory)m.remember(playerX,playerZ,90);
        m.scan=0;
        z.spawnY = 0;
      }
      return;
    }

    // --- Dying state: fall + sink ---
    if (z.state === 'dying') {
      z.deathTime += dt;
      if(z.deathTime<0.25 && z.staggerVel.lengthSq()>0.001){
        z.pos.addScaledVector(z.staggerVel,dt);
        this.resolveZombieCollision(z,collision);
        this.bump(z,collision);
        z.staggerVel.multiplyScalar(Math.exp(-8*dt));
      }
      const fallen=z.def.isCrawler || injury.collapse>.5;
      const sign=injury.forward>0?1:-1;
      const t=Math.min(1,z.deathTime/.76);
      const ease=t*t*(3-2*t), buckle=Math.sin(Math.PI*Math.min(1,t*2));
      const twist = injury.lateral * .61 + (z.id % 3 - 1) * .23;
      const yaw=z.yaw+sign*twist;
      // Sample after the initial stumble so the shoulder stops short of the wall.
      if(!fallen && z.fallLimit===undefined && z.deathTime>=.25){
        const {dist}=collision.raycast({x:z.pos.x,y:z.pos.y+.7,z:z.pos.z},
          {x:Math.sin(yaw)*sign,y:0,z:Math.cos(yaw)*sign},2.2*z.def.scale);
        z.fallLimit=Math.asin(THREE.MathUtils.clamp((dist-.16)/(1.96*z.def.scale),.08,1));
      }
      const angle=fallen?1.55:z.fallLimit??1.55;
      const slump=(1-angle/1.57)*ease;
      const {root,head,legL,legR}=z.parts;
      root.rotation.set(fallen?1.14+.41*ease:sign*angle*ease,fallen?z.yaw:z.yaw+(yaw-z.yaw)*ease,0);
      root.position.set(z.pos.x,z.pos.y+(.17*ease-.86*slump-.105*buckle)*z.def.scale,z.pos.z);
      if(!fallen){
        legL.rotation.x=-sign*(1.48*slump+.42*buckle);
        legR.rotation.x=-sign*(1.32*slump+(.31+twist*.3)*buckle);
        head.rotation.x=.46*slump+.24*buckle;
      }
      if (z.deathTime > 4) {
        root.position.y -= (z.deathTime - 4) * 1.5;
        if (z.deathTime > 5) {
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
      this.resolveZombieCollision(z, collision);
      this.bump(z,collision);
      z.staggerVel.multiplyScalar(Math.max(0, 1 - dt * 4));
      const wobble = Math.sin(z.stateTimer * 30) * 0.3;
      this.animateWalk(z,dt,0);
      z.parts.root.rotation.x+=wobble*(crawling ? .3 : 1);
      z.parts.root.rotation.z+=wobble*.5;
      if (z.stateTimer <= 0) z.state = 'pursue';
      this.updateHitbox(z);
      return;
    }

    // --- Distance to player ---
    const dxp = playerX - z.pos.x;
    const dzp = playerZ - z.pos.z;
    const elevation = (ctx.playerY ?? 0) - z.pos.y;
    const distToPlayer = Math.hypot(dxp, dzp);
    const reach=crawling?1.18:injury.arms===0 ? .91 : z.def.attackRange;
    const inReach = Math.abs(elevation) < (crawling ? .85 : 1.4) && distToPlayer < reach &&
      this.clearPath(z, dxp, dzp, elevation, collision);

    if(!z.def.isBoss){
      m.memory=Math.max(0,m.memory-dt);
      if(m.scan<=0 || inReach){
        m.scan=.1+(z.id%7)*.009;
        m.sight=inReach||sees(z.pos,z.yaw,crawling ? .56 : 1.58*z.def.scale,this.target,ctx.signal,collision,false,this.perception);
        if(m.sight)m.remember(playerX,playerZ,7);
      }
    }

    // --- Screamer: periodic scream boosts nearby zombies ---
    if (z.def.isScreamer && m.sight) {
      z.screamTimer -= dt;
      if (z.screamTimer <= 0) {
        z.screamTimer = 6 + this.random() * 4;
        this.callbacks.onScream(z.pos.clone());
        this.noise(z.pos,'scream',collision);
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

    if(m.memory<=0||crawling)m.pattern=undefined;
    if(m.pattern && !m.sight && !inReach){
      m.delay-=dt;
      const dx=m.x-z.pos.x,dz=m.z-z.pos.z;
      if(m.delay>0 || m.pattern==='listen'||m.pattern==='imitate'||
        (m.pattern!=='siege' && dx*dx+dz*dz<2.25)){
        z.state='search';
        z.yaw=Math.atan2(dx,dz);
        this.animateWalk(z,dt,0);
        z.parts.head.rotation.z=m.pattern==='imitate'?.45:.23;
        this.updateHitbox(z);
        return;
      }
    }
    if(!m.sight&&!m.pattern&&tactics.nextScan<=0){
      tactics.nextScan=.45+.04*(z.id%5);
      tactics.breach=false;
      this.coordinate(z,ctx);
    }
    if(tactics.trait==='lunger'){
      if(crawling||injury.pace<1||!injury.arms||inReach)tactics.lunge=0;
      else if(tactics.cooldown<=0&&m.sight&&z.state!=='attack'&&distToPlayer>2.3&&
        distToPlayer<4.15&&Math.abs(elevation)<.55&&this.clearPath(z,dxp,dzp,elevation,collision)){
        tactics.commit(dxp,dzp);
        this.callbacks.onGroan(z.pos.clone(),'wake');
      }
      if(tactics.lunge>0){
        tactics.lunge=Math.max(0,tactics.lunge-dt);
        const rushing=tactics.lunge<=.5;
        z.yaw=Math.atan2(tactics.x,tactics.z);
        z.prevPos.copy(z.pos);
        if(rushing){
          const stride=dt*5.8;
          z.pos.x+=stride*tactics.x;z.pos.z+=stride*tactics.z;
          this.resolveZombieCollision(z,collision);
          if(z.pos.distanceToSquared(z.prevPos)<stride*stride*.15)tactics.lunge=0;
        }
        this.animateWalk(z,dt,rushing?4:0);
        z.parts.root.rotation.x+=rushing?.22:-.22;
        z.parts.armL.rotation.x=z.parts.armR.rotation.x=rushing?-1.53:-.45;
        if(!tactics.lunge)z.attackCooldown=.65;
        this.updateHitbox(z);
        return;
      }
    }

    // --- Attack player ---
    if (inReach && z.state !== 'attack' && z.attackCooldown <= 0) {
      z.state = 'attack';
      z.stateTimer = 0;
      if(ctx.allowGrab){
        this.grab.tryStart(z);
        if(this.grab.actor===z)this.callbacks.onGroan(z.pos.clone(),'grab');
      }
    }

    if (z.state === 'attack') {
      z.stateTimer += dt;
      // Face the player
      z.yaw = Math.atan2(dxp, dzp);
      if(this.grab.actor===z){
        const bite=this.grab.advance(dt,inReach && !!ctx.allowGrab);
        if(bite)this.callbacks.onAttackPlayer(z.id,Math.round(z.def.damage*(injury.jaw ? .65 : 1.65)),z.pos.x,z.pos.z,true);
        this.animateWalk(z,dt,0);
        if(this.grab.actor===z){
          const reach=this.grab.held?1:this.grab.progress;
          const {armL,armR,head,root}=z.parts;
          armL.rotation.set(-1.22-.36*reach,0,-.85*(1-reach)+.2);
          armR.rotation.set(-1.22-.36*reach,0,.85*(1-reach)-.2);
          root.rotation.x=.24*reach;
          head.rotation.x=this.grab.held ? .32*this.grab.progress : -.18;
        }
        this.updateHitbox(z);
        return;
      }
      const windup = z.def.id==='runner'?0.28:z.def.id==='brute'?0.55:0.38;
      const phase=Math.min(1,z.stateTimer/windup);
      if (z.stateTimer >= windup) {
        if (inReach) this.callbacks.onAttackPlayer(z.id, Math.round(z.def.damage*injury.strike), z.pos.x, z.pos.z);
        z.attackCooldown = z.def.attackCooldown;
        z.state = 'pursue';
        z.stateTimer = 0;
      }
      // Lunge animation
      this.animateWalk(z,dt,0);
      const strike=THREE.MathUtils.smoothstep(phase,0.5,1);
      const pull=Math.sin(phase*Math.PI);
      const lunge=Math.min(0.28,distToPlayer*0.22)*strike;
      const root=z.parts.root;
      root.rotation.x=(crawling?1.14:0)+0.14*strike-0.1*pull;
      root.position.x+=Math.sin(z.yaw)*lunge;
      root.position.z+=Math.cos(z.yaw)*lunge;
      const left=injury.load.armL<.45 && (z.id%2 || injury.load.armR>=.45);
      if(injury.arms){
        const arm=left?z.parts.armL:z.parts.armR;
        arm.rotation.x=-1.1-1.15*pull-.48*strike;
        arm.rotation.z=(left?1:-1)*(.15+.58*pull);
      }else z.parts.head.rotation.x+=strike*.5;
      this.updateHitbox(z);
      return;
    }

    const tracking=!!z.def.isBoss||m.sight;
    if(tactics.divert>0){
      tactics.divert-=dt;
      if(tracking||Math.hypot(tactics.gateX-z.pos.x,tactics.gateZ-z.pos.z)<1)tactics.divert=0;
    }
    const diverting=tactics.divert>0&&m.memory>0;
    const breaching=!tracking&&(tactics.breach||diverting||m.pattern==='siege')&&m.memory>0;
    const goalX=tracking?playerX:diverting?tactics.gateX:tactics.breach?tactics.x:m.x;
    const goalZ=tracking?playerZ:diverting?tactics.gateZ:tactics.breach?tactics.z:m.z;
    const gx=goalX-z.pos.x,gz=goalZ-z.pos.z;
    const range=Math.hypot(gx,gz);
    z.prevPos.copy(z.pos);
    if(!tracking&&!breaching && (m.memory<=0 || range<.85)){
      // Look around at the last contact, then drift locally until disturbed.
      if(z.state!=='wander'){
        z.state='wander';
        z.stateTimer=0;
        m.memory=0;
      }
      z.stateTimer+=dt;
      z.yaw+=dt*(z.id%2?1:-1)*(z.stateTimer<2.4?1.6:.42);
      if(z.stateTimer>2.4){
        z.pos.x+=Math.sin(z.yaw)*dt*.42*injury.pace;
        z.pos.z+=Math.cos(z.yaw)*dt*.42*injury.pace;
        this.resolveZombieCollision(z,collision);
      }
      this.animateWalk(z,dt,z.stateTimer>2.4?.42:0);
      this.updateHitbox(z);
      return;
    }
    z.state=tracking?'pursue':'search';
    let moveX = 0;
    let moveZ = 0;
    const shared=tracking||nav.cellIndex(goalX,goalZ)===nav.cellIndex(playerX,playerZ);
    if(shared||breaching)m.trail.length=0;
    const flow=breaching?undefined:shared ? nav.sample(z.pos.x,z.pos.z,z.id%2===1) : this.routes.follow(nav,m,z.pos.x,z.pos.z);
    // In open space, runners lead moving targets and the outer ranks fan out.
    // Keep the flow field at corners and doors instead of steering into cover.
    if (tracking && !inReach && distToPlayer > 0 && distToPlayer < 9 && !flow?.atBarricade &&
        Math.abs(elevation) < 1 && this.clearPath(z,dxp,dzp,elevation,collision)) {
      const lead=z.def.id==='runner'?Math.min(.55,distToPlayer*.065):
        tactics.trait==='follower'?Math.min(.42,distToPlayer*.05):0;
      const holding=ctx.signal&&!ctx.signal.moving&&!ctx.signal.sprinting;
      z.heldTime = holding ? Math.min(4, (z.heldTime ?? 0) + dt) : 0;
      const pressure = Math.min(1, z.heldTime / 3);
      const arc=holding?Math.min(3.6,Math.max(0,distToPlayer-1.4)*1.12)
        :Math.min(2.5,Math.max(0,distToPlayer-1.65)*.58);
      const flank=z.def.id==='shambler'&&!crawling?(z.id%3-1)*arc*(1+.45*pressure):0;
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
      moveX = flow.dx;
      moveZ = flow.dz;
    } else if (inReach) {
      // Close enough: just face player, no movement
      z.yaw = Math.atan2(dxp, dzp);
    }

    // A blocked or pending investigation must never redirect to the live player.
    if (moveX === 0 && moveZ === 0 && !inReach) {
      moveX = gx;
      moveZ = gz;
    }

    const desired = Math.hypot(moveX,moveZ);
    if (desired > 0) { moveX /= desired; moveZ /= desired; }

    // A board can stop the body before either grid sample enters its cell.
    // Check the intended step against its actual face, also on investigation
    // routes. Tangential movement or a solid jamb must not trigger a strike.
    if(!inReach && desired>0)for(const b of barricadeBoxes){
      if(!b.alive)continue;
      const q=b.box;
      const dx=Math.max(q.minX,Math.min(z.pos.x,q.maxX))-z.pos.x;
      const dz=Math.max(q.minZ,Math.min(z.pos.z,q.maxZ))-z.pos.z;
      const d2=dx*dx+dz*dz;
      if(d2>1.05*1.05 || d2<.0001 || z.pos.y>=q.maxY || z.pos.y+1<q.minY)continue;
      const d=Math.sqrt(d2);
      if(dx*moveX+dz*moveZ<.25*d)continue;
      const t=1-.045/d;
      if(!collision.clearSegment(z.pos.x,z.pos.y+.74,z.pos.z,dx*t,0,dz*t))continue;
      z.yaw=Math.atan2(dx,dz);
      if(z.attackCooldown<=0){
        this.callbacks.onBreakBarricade(b.id,z.def.damage*injury.strike*(ctx.siege?4:2.5)*(tactics.trait==='breacher'?1.55:1),z.id);
        z.attackCooldown=1;
      }
      this.animateWalk(z,dt,0);
      const swing=Math.sin(Math.min(1,Math.max(0,z.attackCooldown))*Math.PI);
      if(injury.arms){
        const arm=injury.load.armR<.45?z.parts.armR:z.parts.armL;
        arm.rotation.x=-1.32-swing*1.2;
      }else z.parts.head.rotation.x+=swing*.4;
      this.updateHitbox(z);
      return;
    }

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
          if(other===z||!other.active)continue;
          if(other.state==='dying'){
            // Non-blocking trip. Only settled bodies interrupt a stride.
            if(!crawling&&!z.def.isBoss&&!z.stumble&&desired>0&&other.deathTime>.78&&other.deathTime<4&&
              other.pos.distanceToSquared(z.pos)<.59&&this.clearPath(z,other.pos.x-z.pos.x,other.pos.z-z.pos.z,0,collision))
              z.stumble=1.6;
            continue;
          }
          const sx = z.pos.x - other.pos.x;
          const sz = z.pos.z - other.pos.z;
          const d2 = sx * sx + sz * sz;
          const minD = .425 * (z.def.scale + other.def.scale);
          if (d2 < minD * minD && d2 > 0.0001) {
            const d = Math.sqrt(d2);
            // Cap the push: separation must never outvote the flow field,
            // or stacked zombies deadlock against walls and props.
            // Yield to the actor ahead in a queue, keeping the doorway clear.
            const behind = (sx*moveX + sz*moveZ) / d < -.65;
            const push = Math.min(minD - d, .6) * (behind ? .48 : 1);
            sepX += (sx / d) * push;
            sepZ += (sz / d) * push;
          }
        }
      }
    }
    moveX += sepX * 1.0;
    moveZ += sepZ * 1.0;

    const mlen = Math.hypot(moveX, moveZ);
    const trip=Math.sin(Math.PI*THREE.MathUtils.clamp((1.6-z.stumble)/.41,0,1));
    const targetPace = desired > 0 ? 1 : 0;
    z.advance = THREE.MathUtils.damp(z.advance ?? 0, targetPace, crawling ? 16 : 8, dt);
    const surge = ctx.siege && !crawling && !z.def.elite ? 1.16 : 1;
    const speed = (.52+.48*z.advance)*surge*(1-.75*trip)*z.def.speed * injury.pace * (z.def.isBoss && this.fight.status?.phase===3 ? 1.65 : 1) * z.basePace * z.speedMod * (z.def.isCrawler ? 1.15 : 1);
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
      if (shared && moved < speed * dt * 0.5) {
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
            if(dx && dz && (nav.blocked[cz*nav.cols+nx] || nav.blocked[nz*nav.cols+cx])) continue;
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
      const targetYaw = Math.atan2(z.pos.x-beforeX,z.pos.z-beforeZ);
      let dy = targetYaw - z.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      if(z.pos.distanceToSquared(z.prevPos)>1e-7) z.yaw += dy * Math.min(1, dt * 8);

      // Footsteps
      z.footTimer -= dt;
      if (z.footTimer <= 0) {
        z.footTimer = 0.45 / (speed * 0.4);
        if(z.hp<z.maxHp*.32)this.callbacks.onTrail?.(z.pos);
        this.callbacks.onFootstep(z.pos, speed > 2.5);
      }
    }

    // Groans
    z.groanTimer -= dt;
    if (z.groanTimer <= 0) {
      z.groanTimer = 2.5 + this.random() * 5;
      this.callbacks.onGroan(z.pos,z.def.id);
    }

    // Animation
    const animActive = z.pos.distanceTo(TMP.set(ctx.playerX, 0, ctx.playerZ)) < this.animDistance;
    const stride=Math.hypot(z.pos.x-z.prevPos.x,z.pos.z-z.prevPos.z);
    this.animateWalk(z,dt,animActive && dt>0 ? Math.min(speed,stride/dt) : 0);
    if(trip>1e-5){
      z.parts.root.rotation.x+=trip*.57;
      z.parts.root.position.y-=trip*.21;
      z.parts.legL.rotation.x+=trip*.86;
      z.parts.armR.rotation.z+=trip*.73;
    }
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
    // Upright navigation targets stay stable through a limp. Gunfire uses
    // the posed meshes. Low crawlers and boss weak points need a moving target.
    if(z.trauma.down || z.def.isCrawler || z.def.isBoss || z.state==='dormant'||z.state==='rising'){
      const head=z.parts.head.getWorldPosition(TMP);
      hb.head.x=head.x;
      hb.head.y=head.y;
      hb.head.z=head.z;
    }else{
      hb.head.x=z.pos.x;
      hb.head.y=1.72*s+z.spawnY+z.pos.y;
      hb.head.z=z.pos.z;
    }
    if(z.trauma.down || z.def.isCrawler || z.state==='dormant'||z.state==='rising'){
      for(let i=0;i<hb.body.length;i++){
        const p=TMP.set(0,1.25-i*.34,0).applyMatrix4(z.parts.root.matrixWorld);
        Object.assign(hb.body[i],{x:p.x,y:p.y,z:p.z});
      }
      hb.radius=.3*s;
      return;
    }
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
  }

  private animateWalk(z: Zombie, dt: number, speed: number): void {
    const root = z.parts.root;
    root.position.x = z.pos.x;
    root.position.z = z.pos.z;
    root.position.y = z.pos.y + z.spawnY;
    root.rotation.y = z.yaw;

    z.animPhase += dt*speed*(z.def.id==="runner"?3.4:4.2)/z.def.scale;
    const injury=z.trauma;
    if(injury.down)injury.collapse=Math.min(1,injury.collapse+dt*2.6);
    poseCorpse(z.parts,injury.down?'crawler':z.def.id,z.animPhase,speed);
    if(injury.down){
      const t=THREE.MathUtils.smoothstep(injury.collapse,0,1);
      root.rotation.x=.12+1.02*t;
      z.parts.head.rotation.x=-1.02*t;
      // Keep the fallen skull within striking distance of the simulation origin.
      const back=.84*z.def.scale*t;
      root.position.x-=Math.sin(z.yaw)*back;
      root.position.z-=Math.cos(z.yaw)*back;
    }
  }
}

import {PERKS} from './entities/Perks';
import {SignalMind} from './systems/SignalMind';
import {SignalWindow} from './render/SignalWindow';
import {FacilityMemory,type Tick} from './systems/FacilityMemory';
import {MemoryScene} from './render/MemoryScene';
import {FieldSites} from './world/FieldSites';
import {supplies,type Supply} from './systems/FieldPack';
import {ImpactMarks} from './combat/Ballistics';
import { supplyBounds,supplyDepth,rollSupplies,rollCases,rollStations,rollCover } from './world/RunLayout';
import {LooseForms} from './world/LooseForms';
import {ContactShadows} from './render/ContactShadows';
import { LightBudget } from './render/LightBudget';
import { TitleShot } from './render/TitleShot';
import { Horde } from './render/Horde';
import { Signal } from './render/Signal';
import { Atmosphere } from './render/Atmosphere';
import { EmergencyLighting, type EmergencySpot } from './render/Emergency';
import { MonitorBank, OUTPOST_MONITOR_BANK, OFFICE_MONITOR_BANK } from './render/Monitors';
import { Defenses, plans } from './systems/Defenses';
import { GameSession, type GameMode } from './core/GameSession';
export type {GameMode} from './core/GameSession';
import { freshSeed,randomStream } from './core/SeededRandom';
import { FrameProfiler } from './core/FrameProfiler';
import {Transmission} from './systems/Transmission';
import {Exposure} from './systems/Exposure';
import {Echoes} from './systems/Echoes';
import {coordinate,faceSignal} from './ai/Collective';
import {safeRoomAt} from './systems/SafeRooms';
import {Radio, CHAPTER_LINES, PortableRadio, FREQUENCIES, TUNE_STEP, type Speaker} from './systems/Radio';
import {AcousticSystem, type AcousticDoor} from './systems/AcousticPaths';
import {PhysicalProps, type PropKind, type PropMaterial} from './systems/PhysicalProps';
import {Terminals, TERMINAL_PLANS, HAZARD_PLANS, buildTerminalMesh, type TerminalDef} from './systems/Terminals';
import {RadioModel} from './entities/RadioModel';
import {maskingFactor} from './systems/AcousticPaths';
import {supplyScale,difficultyFor,modifiersFor,type Difficulty} from './systems/Modifiers';
import {RouteFire} from './systems/RouteFire';
import type {Threat} from './systems/Complications';
import {Dread} from './systems/Dread';
import {Region,report} from './systems/Region';
import {HorrorDirector} from './systems/HorrorEvents';
import {AnomalyDirector, AnomalyArchive, type AnomalyDef, type AnomalyContext} from './systems/Anomalies';
import {AnomalyEffects, type AnomalyHost} from './systems/AnomalyEffects';
import {RunReport,dailySeed} from './systems/Stats';
import {CampaignSave} from './core/CampaignSave';
import { Operation,pad,chapters,chapter,recordings as outpostTapes } from './systems/Operation';
import { MissionMarkers } from './world/MissionMarkers';
import {setBoardDamage} from './world/Barricades';
import { Destruction, distanceToBox } from './world/Destruction';
import { UpgradePanel, type Choice } from './ui/UpgradePanel';
import { Dossier,orders,records } from './systems/Dossier';
import {mercyArea} from './world/MercyData';
import {sectorAt} from './world/Elevation';
import { finishes,tunes } from './systems/Armory';
import { Career, kits, skills, attachments, branches, type Skill, type Attachment, type Branch } from './systems/Progression';
import { spreadImpact } from './systems/BranchEffects';
import type { Shot } from './entities/WeaponSystem';
import { briefing, type Situation } from './systems/Director';
import { PowerGrid, hospital as outpostMed, generator as outpostGenerator } from './systems/PowerGrid';
import { FieldMap } from './ui/FieldMap';
import { Haunting } from './systems/Haunting';
import { floorAt, mercyX } from './world/Elevation';
import {traitFor} from './ai/Traits';
import {coverSite,dormantSite} from './world/DormantSite';
import { Storm,stormLevel } from './systems/Storm';
import { Brass } from './systems/Brass';
import * as THREE from 'three';
import type { Settings } from './core/Settings';
import { SettingsStore, graphicsProfileFor } from './core/Settings';
import { saveScore } from './core/Settings';
import { InputState } from './core/Input';
import { exposedAt, links, OUTPOST_13, type BarricadeDef, type DoorDef, type StationDef } from './world/MapData';
import { CollisionWorld, aabbFromWall, aabbFromDoor, aabbFromBarricade, type DynamicBox } from './world/Collision';
import {mercyTasks,serviceGates,lifts,purge,sprinkler,mercy,mercyCases,alternateMercyCases,mercyLayout,wings,mercyPad,mercyMed,mercyPower,mercyChapters,mercyTapes} from './world/MercyData';
import {buildMercy} from './world/Mercy';
import {office} from './world/OfficeData';
import {buildOffice} from './world/Office';
import {OfficeEffects} from './world/OfficeEffects';
import { loadCourtyard } from './world/Courtyard';
import solids from './world/CourtSolids.json';
import { buildMap, type BuiltMap } from './world/MapBuilder';
import { NavigationGrid, BARRICADE_COST } from './systems/Navigation';
import { AudioSystem } from './systems/Audio';
import { ParticleSystem } from './systems/Particles';
import { PowerUpManager, POWERUP_INFO, type PowerUpKind } from './systems/PowerUps';
import { HUD } from './ui/HUD';
import { Player, BASE_SENSITIVITY } from './entities/Player';
import { WeaponSystem, type HitboxEntry } from './entities/WeaponSystem';
import { ZombieSystem, ARCHETYPES } from './entities/Zombies';
import { WEAPONS, REFORGE_TIERS } from './entities/weapons';

export type GamePhase = 'choosing' | 'menu' | 'playing' | 'paused' | 'gameover';


const BARREL_ID_BASE = 1_000_000;
const FLOW_RECOMPUTE_INTERVAL = 0.5;

// Red circuits sit above thresholds rather than on every wall. They are the
// visual answer to power loss, not a second ambient palette.
const OUTPOST_EMERGENCY: EmergencySpot[] = [
  {x:-16.45,y:3,z:0,rot:-Math.PI/2},
  {x:16.45,y:3,z:0,rot:Math.PI/2},
  {x:0,y:2.98,z:-20.65},
  {x:-19,y:-.64,z:35,drop:2.32},
  {x:19,y:-.64,z:35,drop:2.32},
  {x:-29,y:5.64,z:-31.56,drop:1.85},
  {x:29,y:5.64,z:25.1,drop:1.85},
  { x: 0, y: 3.24, z: -9.54, rot: 0, drop: 2.7 },
  { x: 0, y: 3.24, z: 9.54, rot: Math.PI, drop: 2.7 },
  { x: -12.04, y: 3.24, z: 0, rot: Math.PI / 2, drop: 2.7 },
  { x: 12.04, y: 3.24, z: 0, rot: -Math.PI / 2, drop: 2.7 },
  { x: 0, y: 2.95, z: 12.08, rot: Math.PI, drop: 2.35 },
  { x: -22.2, y: 3.02, z: 14.22, rot: Math.PI / 2, drop: 2.35 },
  { x: 22, y: 3.02, z: -12.12, rot: Math.PI, drop: 2.35 },
  { x: 0, y: 2.98, z: 19.2, rot: 0, drop: 2.25 },
];

const OFFICE_EMERGENCY: EmergencySpot[] = [
  ...office.walls.filter(w=>w.breach).map(w=>({x:w.x,y:3.035,z:w.z-Math.sign(w.z)*.33,rot:w.z>0?Math.PI:0})) ,
  { x: -18, y: 3.94, z: 0, rot: 0, drop: 3.3 },
  { x: 18, y: 3.94, z: 0, rot: Math.PI, drop: 3.3 },
  { x: 0, y: 3.94, z: -10.5, rot: 0, drop: 3.3 },
  { x: 0, y: 3.94, z: 10.5, rot: Math.PI, drop: 3.3 },
];

interface BarricadeState {
  id:string;
  box:DynamicBox;
  def: BarricadeDef;
  repairCredit?:boolean;
  hp: number;
  maxHp: number;
  alive: boolean;
}

interface DoorState {
  def: DoorDef;
  unlocked: boolean;

}

interface BarrelState {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  alive: boolean;
  id: number;
}

export interface GameCallbacks {
  onPhaseChange: (phase: GamePhase) => void;
  onGameOver: (stats: { newBest:boolean; wave: number; kills: number; headshots: number; points: number; duration: number; escaped:boolean; banked:number; lost:number }) => void;
}

function handlingRate(id:string){
  return id==='lmg'?.72:id==='marksman'||id==='ak47'?.85:id==='m9'||id==='viper'?1.19:1;
}

export class Game {
  private impacts=new ImpactMarks();
  private contacts=new ContactShadows();
  private lights=new LightBudget();
  private titleShot=new TitleShot();
  private horde=new Horde();
  private air=new Atmosphere();
  private emergency!: EmergencyLighting;
  private monitors!: MonitorBank;
  private monitorLive=false;
  private reviewEmergency: number | null = null;
  readonly signal=new Signal();
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  input = new InputState();
  audio = new AudioSystem();
  private stepDistance=0;
  private caption(label:string,pos:THREE.Vector3,priority:number){
    const {x,z,yaw}=this.player;
    const dx=pos.x-x,dz=pos.z-z;
    const right=dx*Math.cos(yaw)-dz*Math.sin(yaw);
    const forward=-dx*Math.sin(yaw)-dz*Math.cos(yaw);
    const direction=Math.abs(right)>Math.abs(forward)?(right>0?'RIGHT':'LEFT'):(forward>0?'AHEAD':'BEHIND');
    this.hud.caption(label+' · '+direction,priority,dx*dx+dz*dz);
  }
  private soundOccluded(pos:THREE.Vector3){
    const p=this.player.camera.position;
    return !this.collision.clearSegment(p.x,p.y,p.z,pos.x-p.x,pos.y+1-p.y,pos.z-p.z);
  }
  hud: HUD;
  settings: Settings;
  private settingsStore = new SettingsStore();

  phase: GamePhase = 'menu';
  private canvas: HTMLCanvasElement;
  private builtMap: BuiltMap | null = null;
  private sporeTint=new THREE.Color(0x626941);
  private haunting=new Haunting();
  private anomalies=new AnomalyDirector();
  private anomalyFx=new AnomalyEffects();
  private anomalyArchive=new AnomalyArchive();
  private anomalyTimer=8;
  private deathsThisSession=0;
  private lastDeathAt=0;
  private lastKillAt=-999;
  private acoustic?:AcousticSystem;
  private physicalProps!: PhysicalProps;
  private terminals=new Terminals();
  private terminalDefs: TerminalDef[]=[];
  private terminalMeshes=new Map<string, THREE.Group>();
  private shutterBoxes=new Map<string, DynamicBox>();
  private doorHardware=new Map<string, number>();
  private draggingProp=false;
  private propsNavDirty=false;
  private navRefreshTimer=0;
  private hazardTimer=0;
  private portableRadio=new PortableRadio((()=>{try{return localStorage;}catch{return undefined;}})());
  private tuningDelay=0;
  private radioLine='';
  private radioLineTime=0;
  private radioHip=new THREE.Vector3();
  private radioModel?:RadioModel;
  private radioSpeakerTimer=0;
  private radioStaticTimer=0;
  private dread=new Dread(0);
  private routeFire=new RouteFire();
  private lastIncident?:Threat;
  private distress?:{x:number;z:number};
  private contamination=0;
  private migration?:{x:number;z:number};
  daily='';
  dossier?:Dossier;
  report=new RunReport();
  private assaultStage=0;
  startDaily(date=new Date()){
    const {day,seed}=dailySeed(date);
    this.start('operation',seed,false,false,{difficulty:'hard',modifiers:['one-life'],daily:day});
  }
  private incident=document.getElementById('incident')!;
  private displayIncident(){
    const events=this.dread.events;
    const line=events.line;
    if(this.incident.textContent!==line)this.incident.textContent=line;
    this.director.pincer=events.active==='pincer'||events.active==='migration'||(this.wave>=21&&this.director.phase==='assault');
    if(!events.current){
      this.distress=this.migration=undefined;
      this.contamination=0;
      if(this.routeFire.visible){
        this.routeFire.visible=this.routeFire.box.active=false;
        this.refreshGeometry();
      }
      if(this.lastIncident==='blackout')this.setGridLighting();
      this.lastIncident=undefined;
    }
    this.zombies.hearingBoost=events.active==='hearing'?1.7:this.operation&&this.wave>=6&&this.wave<=10?1.22:1;
  }
  private region=new Region(false);
  get regionOutcome(){return this.region.snapshot();}
  dispatchReport='';
  private grid = new PowerGrid();
  readonly campaign:CampaignSave;
  private get ward(){return this.location==='hospital';}
  private get map(){return this.ward?mercy:this.officeFX?office:OUTPOST_13;}
  private get story(){return this.ward?mercyChapters:chapters;}
  private attempt='';
  private paid=0;
  get plus(){return this.session.plus;}
  private session=new GameSession('operation',0);
  get difficulty(){return this.session.difficulty;}
  get activeModifiers(){return this.session.modifiers;}
  private get outage(){return this.dread.events.active==='blackout';}
  private get blackout(){return this.activeModifiers.includes('blackout')||this.outage;}
  private get missionXP(){return Math.floor((this.operation?.payout??0)*this.session.rules.xp);}
  get mode(){return this.session.mode;}
  get runSeed(){return this.session.seed;}
  get operation(){return this.session.operation;}
  get wave(){return this.session.wave;}
  set wave(value:number){this.session.wave=value;}
  private defenses=new Defenses();
  private markers:MissionMarkers;
  private missionHud = document.getElementById('mission')!;
  private transmission=new Transmission();
  private sites=new FieldSites();
  private prying?:FieldSites['cases'][number];
  private pryTime=0;
  private resupplies=0;
  private stocks:Record<string,number>={};
  private stock(id:string){
    return this.operation?(this.stocks[id]??(chapter(this.wave)>=chapter(13)?1:2)):Infinity;
  }
  private cache=-1;
  private get cachePoint(){return this.sites.cases[this.cache];}
  private rollCache(){
    this.cache=-1;
    if(!this.operation)return;
    this.nav.computeFlow(this.player.x,this.player.z);
    const sites=this.sites.cases.filter(c=>{
      const cell=this.nav.cellIndex(c.x,c.z);
      return this.nav.dist[cell]<65535&&Math.hypot(c.x-this.player.x,c.z-this.player.z)>7;
    });
    const rng=randomStream(this.runSeed^Math.imul(this.wave,0x73513));
    this.cache=this.sites.cases.indexOf(sites[Math.floor(rng()*sites.length)]);
    if(this.cache>=0)this.hud.showKillfeed('OPTIONAL · EMERGENCY AMMO [M] → A','#ffcd76');
  }
  private get ammoPrice(){
    return 500+Math.min(3,this.resupplies)*({story:0,normal:150,hard:250,nightmare:350})[this.difficulty];
  }
  private alarms=links.map(({x,n,s})=>{
    const button=new THREE.Mesh(new THREE.BoxGeometry(.09,.19,.24),new THREE.MeshBasicMaterial());
    button.position.set(x-1.21,1.34,(n+s)/2);
    return {button,remaining:0,cooldown:0,pulse:0};
  });
  private packStatus=document.getElementById('pack-status')!;
  private fieldMap = new FieldMap();
  private storm!: Storm;
  private beam=new THREE.Vector3();
  private impactOrigin=new THREE.Vector3();
  private forms:LooseForms;
  private brass: Brass;
  private moon: THREE.DirectionalLight | null = null;
  private emergencyHue = new THREE.Color(0xff3b21);
  collision: CollisionWorld;
  nav: NavigationGrid;
  player: Player;
  weapons: WeaponSystem;
  zombies: ZombieSystem;
  particles: ParticleSystem;
  powerups: PowerUpManager;

  points = 0;
  kills = 0;
  headshots = 0;
  private creditsMult = 1;
  private perksOwned = new Set<string>();
  private reviveUsed = false;
  private doubleCreditsTimer = 0;
  private adrenalineTimer = 0;

  private barricadeBoxes:BarricadeState[]=[];
  private barricades = new Map<string, BarricadeState>();
  private doors = new Map<string, DoorState>();
  private barrels: BarrelState[] = [];
  private stations:StationDef[]=OUTPOST_13.stations;
  private movable:{prop:BuiltMap['propColliders'][number];box:DynamicBox;barrel?:BarrelState}[]=[];
  private waveTimer = 0;
  private waveActive = false;
  private get director(){return this.session.director;}
  private get approaches(){return this.session.approaches;}
  private exposure=0;
  private exits = 4;
  private spawnBudget = 0;
  private spawnTimer = 0;
  private flowTimer = 0;
  private time = 0;
  private profiler=new FrameProfiler();
  private lastFrameTime = performance.now();
  private rafId = 0;
  private debugEnabled = false;
  private debugInvuln = false;
  private get perf(){return this.profiler.frame;}
  private destruction!: Destruction;
  private supplyBoxes:DynamicBox[]=[];
  private fixedCells!: Uint8Array;
  private spitProjectiles: Array<{ mesh: THREE.Mesh; pos: THREE.Vector3; vel: THREE.Vector3; active: boolean }> = [];
  private callbacks: GameCallbacks;
  private flickerBase = new Map<string, number>();
  readonly career = new Career();
  private panel = new UpgradePanel();
  private get build(){return this.session.build;}
  private crateTimer = 0;

  readonly officeFX?:OfficeEffects;
  constructor(canvas: HTMLCanvasElement, callbacks: GameCallbacks,readonly location:'outpost'|'office'|'hospital'='outpost') {
    this.campaign=new CampaignSave(this.ward);
    let store:Storage|undefined;
    try{store=localStorage;}catch{ /* Session memory only. */ }
    this.facility=new FacilityMemory(location,store);
    this.markers=new MissionMarkers(this.ward?mercyPad:pad);
    if(this.ward){
      this.alarms=[];
      this.sites.relocate(mercyCases,floorAt);
    }
    if(location==='office'){
      this.officeFX=new OfficeEffects();
      this.alarms=[];
      this.audio.office=true;
    }
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.settings = this.settingsStore.settings;

    const profile = graphicsProfileFor(this.settings.graphics);
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, profile.pixelRatio));
    this.renderer.shadowMap.enabled = profile.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;

    this.scene = new THREE.Scene();
    this.scene.add(this.signalWindow,this.haunting,this.contacts,this.markers,this.defenses,this.horde,this.titleShot,this.air);
    this.hud = new HUD();
    this.collision = new CollisionWorld();
    this.scene.add(this.routeFire);this.collision.addDynamic(this.routeFire.box);
    this.forms=new LooseForms(this.collision);
    this.scene.add(this.forms);
    const bounds=this.map.perimeter;
    this.nav=new NavigationGrid(bounds.minX-10,bounds.minZ-10,bounds.maxX+10,bounds.maxZ+10);
    this.player = new Player(window.innerWidth / window.innerHeight, this.settings.fov);
    this.player.camera.userData.baseFov = this.settings.fov;
    this.player.adsSensitivity = this.settings.adsSensitivity;
    this.player.sensitivity = BASE_SENSITIVITY * this.settings.sensitivity;
    this.scene.add(this.player.camera);
    this.brass = new Brass(this.scene);
    this.particles = new ParticleSystem(this.scene, graphicsProfileFor('ultra').maxParticles);
    this.powerups = new PowerUpManager(this.scene,this.nav,this.collision,()=>this.session.random.drops());

    this.weapons = new WeaponSystem({
      onHit: (id, dmg, isHead, point, shot) => this.handleHit(id, dmg, isHead, point, false, shot),
      onFire: (soundId,_origin,_dir,id) => {
        this.report.shots++;
        if(this.linked&&WEAPONS[id]?.magSize){
          this.facility.shot(id,this.memoryRoom());
          this.signalMind.fired(id);
        }
        this.director.shot();
        this.lastKillAt=this.session.elapsed;
        this.dread.shot();
        const heavy=id==='shotgun'||id==='lmg'||id==='hammer'||id==='marksman';
        this.zombies.noise(this.player.position,id==='m9'?'pistol':heavy?'heavy':'gun',this.collision);
        this.audio.play(id==='hammer'||id==='viper'?id:soundId);
      },
      onMuzzleFlash: (origin, fwd, color) => {
        if(this.settings.reducedFlashes) return;
        this.particles.muzzleFlash(
          origin.x, origin.y, origin.z,
          fwd.x, fwd.y, fwd.z, color,
        );
      },
      onTracer: (from, to, color) => this.particles.tracer(from.x, from.y, from.z, to.x, to.y, to.z, color),
      onShell: (pos, vel) => this.brass.eject(pos, vel),
      onCoverHit: (id,dmg) => {
        if(this.barricades.has(id))this.handleBarricadeBreak(id,dmg);
        else if(id.startsWith('prop:'))this.physicalProps?.damage(id,dmg);
        else if(this.doors.has(id)&&!this.doors.get(id)!.unlocked && this.doors.get(id)!.def.cost>0){
          // Only paid locks can be forced. Grid gates and inside latches
          // retain their progression requirements. Shooting wears the
          // lock; at zero the door can be forced open free of charge.
          const hp=(this.doorHardware.get(id)??40)-dmg;
          this.doorHardware.set(id,hp);
          if(hp<=0){this.hud.showKillfeed('DOOR HARDWARE DESTROYED','#ffb27a');this.unlockDoor(id,true);}
        }
        else this.destruction.hit(id,dmg);
      },
      onWallImpact: (point, normal, permanent, material, deflected) => {
        if(permanent)this.impacts.addMark(point,normal);
        if(!this.settings.reducedMotion){
          // Offset into open space so the struck wall does not block its own impulse.
          this.impactOrigin.set(normal.x,normal.y,normal.z).multiplyScalar(.035).add(point);
          this.forms.disturb(this.impactOrigin,1.12,2.3);
        }
        this.particles.impactSparks(point.x, point.y, point.z, normal.x, normal.y, normal.z);
        const cue=deflected?'ricochet':material==='metal'?'metal_hit':material==='glass'?'glass_hit':
          material==='wood'?'wood_hit':'stone_hit';
        this.audio.play(cue,{pos:point,volume:.76});
      },
      onMeleeSwing: () => {
        this.zombies.noise(this.player.position,'knife',this.collision);
        this.audio.play('melee');
      },
      onMeleeHit: (id,dmg,shot) => this.handleHit(id,dmg,false,shot.point!,true,shot),
      onGrenade: (pos) => this.explodeGrenade(pos),
      onEmptyClick: () => this.audio.play('empty'),
      onReloadStart: () => this.audio.play('reload', { volume: 0.8 }),
      onHandling: (cue,id) => this.audio.play(cue,{rate:handlingRate(id),volume:.83}),
      onReloadAction: action=>{
        const id=this.weapons.current?.def.id;
        if(!id)return;
        const cue=action==='insert' && id==='plasma'?'cell':action==='insert' && id==='lmg'?'belt':action;
        this.audio.play(cue,{rate:handlingRate(id)});
      },
      onShotgunEmpty: () => this.audio.play('empty', { volume: 0.5 }),
    },()=>this.session.random.weapons());

    this.zombies = new ZombieSystem({
      onAttackPlayer: (_zid, dmg, fx, fz,bite) => this.handleZombieAttack(dmg, fx, fz,bite),
      onZombieKilled: (id, wasHead, isMelee, pos, type) => {
        if(this.echoes.rising?.id===id){this.echoes.release();this.syncMemoryGun();}
        this.handleZombieKilled(type, wasHead, isMelee, pos);
      },
      onBreakBarricade: (bid, dmg) => this.handleBarricadeBreak(bid, dmg,true),
      onLink: (p,z) => this.particles.tracer(p.x,p.y+0.8,p.z,z.x,z.y+1.4,z.z,0xdf75ff),
      onSmash: (pos,radius,damage) => {
        this.blastCover(pos,radius,damage);
        if (radius>2) {
          this.particles.explosion(pos.x,pos.y+0.25,pos.z);
          this.audio.play('explosion',{pos});
        }
      },
      onSpit: (from, to) => this.spawnSpit(from, to),
      onGroan: (pos,type) => {
        if(pos.distanceToSquared(this.player.position)>34*34)return;
        if(this.settings.captions)this.caption(type==='grab'?'GRAB':type==='wake'?'INFECTED WAKING':'INFECTED',pos,type==='grab'?3:1);
        const heavy=type==='brute'||type==='boss';
        this.audio.play(type==='shambler'?'groan':type,{
          pos,volume:heavy||type==='grab'?1.05:.79,blocked:this.soundOccluded(pos)
        });
      },
      onTrail:pos=>this.particles.bloodDecal(pos.x,pos.z,.23),
      onFootstep: (pos,sprint)=>{
        const dx=pos.x-this.player.x,dz=pos.z-this.player.z;
        if(dx*dx+dz*dz>22*22) return;
        const behind=dx*Math.sin(this.player.yaw)+dz*Math.cos(this.player.yaw)>0;
        if(this.settings.captions&&dx*dx+dz*dz<100)this.caption(sprint?'RUNNING':'FOOTSTEPS',pos,1);
        this.audio.play('zombie_footstep',{pos,volume:(sprint ? 0.93:.72)*(behind?1.36:1),
          rate:sprint?1.12:.83,blocked:this.soundOccluded(pos)});
      },
      onBurn: pos => this.particles.impactSparks(pos.x,pos.y+1,pos.z,0,1,0),
      onScream: (pos) => {
        if(this.settings.captions)this.caption('SCREAM',pos,3);
        this.audio.play('scream', { pos });
        this.hud.showKillfeed('SCREAMER!', '#ff8844');
      },
    }, this.scene,()=>this.session.random.zombies());

    this.scene.add(this.impacts);
    this.buildWorld();
    this.applyGraphicsPreset();
    this.applyComfort();
    this.audio.setVolumes(this.settings.masterVolume,this.settings.musicVolume,this.settings.sfxVolume,this.settings.ambienceVolume,this.settings.nightMix);
    this.audio.setRadioVolume(this.settings.radioVolume);
    this.audio.setReducedDynamicRange(this.settings.reducedDynamicRange);
    this.setupInput();
    this.resize();
    window.addEventListener('resize', this.resize);
  }

  // --- World construction ----------------------------------------------------

  private updateCourt?: Awaited<ReturnType<typeof loadCourtyard>>;

  async loadCourtyard(){
    if(this.officeFX||this.ward)return;
    this.updateCourt=await loadCourtyard(this.scene);
  }

  private buildWorld(): void {
    const map=this.map;
    this.scene.add(this.traces,this.echoes.root,this.resonance.glyphs,this.transmission.figure.root,this.sites,this.anomalyFx,...this.alarms.map(a=>a.button));
    this.builtMap = this.ward?buildMercy(this.scene):this.officeFX?buildOffice(this.scene,this.officeFX):buildMap(this.scene,map);
    this.emergency = new EmergencyLighting(this.ward ?
      [32,8,-16].flatMap((z,i)=>[-1,1].map(s=>({x:128+s*8,y:4*i+2.86,z:z+3.34,drop:2.4}))) : this.officeFX ? OFFICE_EMERGENCY : OUTPOST_EMERGENCY);
    this.scene.add(this.emergency);
    this.emergency.setQuality(this.settings.graphics);
    this.monitors = new MonitorBank(this.ward ? {
      x:128,z:39.45,variant:'outpost',room:'ADMISSIONS',startTime:'03:17:00',
      feeds:[
        {label:'WARD C',position:[128,7,14],target:[128,5,5]},
        {label:'THEATRE',position:[120,11,-10],target:[120,9,-17]},
        {label:'EVAC',position:[141,16,-48],target:[128,12,-42]}
      ]
    } : this.officeFX ? OFFICE_MONITOR_BANK : OUTPOST_MONITOR_BANK);
    this.scene.add(this.monitors,this.monitors.cameraRig);
    this.monitors.setQuality(this.settings.graphics);
    this.collision.addStatic(this.monitors.bounds);
    this.nav.markSolid(this.monitors.bounds);
    this.air.setQuality(this.settings.graphics);
    if(this.officeFX)this.scene.background=new THREE.Color(0xffedd2);

    // Base night lighting: a low cold fill and one directional key. Practicals
    // and the emergency circuit do the readable lighting work.
    const hemi = new THREE.HemisphereLight(0x33415c, 0x161c16, .72);
    this.scene.add(hemi);
    const amb = this.officeFX?new THREE.AmbientLight(0xfff4e0,.22):new THREE.AmbientLight(0x26303a, .1);
    this.scene.add(amb);
    const moon = new THREE.DirectionalLight(0x9fb6d9, 1.5);
    moon.position.set(-38, 55, 24);
    if(this.ward){
      moon.target.position.set(mercyPad.x,5,-6);
      moon.position.add(moon.target.position);
      this.scene.add(moon.target);
    }
    moon.castShadow = true;
    moon.shadow.camera.left = -60;
    moon.shadow.camera.right = 60;
    moon.shadow.camera.top = 55;
    moon.shadow.camera.bottom = -55;
    moon.shadow.camera.near = 5;
    moon.shadow.camera.far = 160;
    moon.shadow.bias = -0.0008;
    this.scene.add(moon);
    this.storm = new Storm(this.scene, this.player.camera, moon, hemi, this.builtMap.roofs,!!this.officeFX);
    moon.shadow.normalBias=.024;
    this.moon = moon;

    this.destruction = new Destruction(this.scene,this.collision,(p,id)=>{
      if(id.startsWith('fixture:')){
        this.audio.play('glass',{pos:p});
        this.particles.impactSparks(p.x,p.y,p.z,0,-1,0);
        this.setGridLighting();
        return;
      }
      if(this.officeFX && id.startsWith('glass_')){
        this.officeFX.shatter(p.x,p.z);
        if(this.settings.captions)this.caption('GLASS',p,2);
        this.audio.play('glass',{pos:p});
        this.zombies.noise(p,'heavy',this.collision);
        return;
      }
      this.particles.impactSparks(p.x,p.y,p.z,0,1,0);
      this.audio.play('barricade_break',{pos:p});
      if (id.startsWith('breach_')) this.hud.showKillfeed('WALL BREACHED — ROUTE OPEN','#ffc369');
    });
    if(this.ward)for(const gate of serviceGates){
      const {x,z,id}=gate,y=floorAt(x,z);
      const box={minX:x-1.5,maxX:x+1.5,minZ:z-.15,maxZ:z+.15,minY:y,maxY:y+(id==='ward_fire'?1.15:3)};
      const mesh=this.builtMap.panels.get(id)!;
      if(id==='breach_morgue')this.destruction.add(id,{...box,material:'wood'},mesh,95);
      else this.collision.addDynamic({...box,id,active:true,material:'metal'});
    }
    for (const w of map.walls) {
      if (w.breach) {
        const glass=w.breach.startsWith('glass_');
        this.destruction.add(w.breach,{...aabbFromWall(w),material:glass?'glass':'metal'},this.builtMap.panels.get(w.breach)!,glass?1:280);
        continue;
      }
      this.collision.addStatic({...aabbFromWall(w),material:w.mat==='metal'?'metal':'masonry'});
      if (this.ward || (w.y ?? 0) < 2) this.nav.markSolid(aabbFromWall(w));
    }
    for (const d of map.doors) {
      const box = aabbFromDoor(d);
      this.collision.addDynamic({ ...box, id: d.id, active: true,material:'metal' });
      this.doors.set(d.id, { def: d, unlocked: false });
    }
    for (const b of map.barricades) {
      const box = aabbFromBarricade(b);
      if(this.ward){
        box.minY=floorAt(b.x,b.z);
        box.maxY+=box.minY;
      }
      this.collision.addDynamic({ ...box, id: b.id, active: true, breakable:true,material:'wood' });
      this.nav.markCost(box, BARRICADE_COST);
      const state={id:b.id,box:this.collision.dynamicBox(b.id)!,def:b,hp:b.maxHp,maxHp:b.maxHp,alive:true};
      this.barricades.set(b.id,state);
      this.barricadeBoxes.push(state);
    }
    // The armory bench stays at its authored position. Reserve it before
    // rolling cover and supplies so every seed keeps its front accessible.
    for(const station of map.stations){
      if(station.type!=='reforge')continue;
      const bounds=supplyBounds(station);
      this.collision.addStatic(bounds);
      this.nav.markSolid(bounds);
    }
    for (const p of this.builtMap.propColliders) {
      // Rotate the half-extents by the prop's yaw so the collision box
      // matches the visible footprint (e.g. a truck rotated 90 degrees).
      const c = Math.abs(Math.cos(p.rot));
      const s = Math.abs(Math.sin(p.rot));
      const hx = c * p.hx + s * p.hz;
      const hz = s * p.hx + c * p.hz;
      const box = { minX: p.x - hx, maxX: p.x + hx, minZ: p.z - hz, maxZ: p.z + hz, minY: 0, maxY: p.top ?? 3 };
      if(this.ward){
        box.minY=floorAt(p.x,p.z);
        box.maxY+=box.minY;
      }
      if (p.cover) {
        const id='cover_'+this.movable.length;
        this.destruction.add(id,{...box,material:p.wood?'wood':'masonry'},p.cover,p.hx<1 ? 100 : 180);
        this.movable.push({prop:p,box:this.collision.dynamicBox(id)!});
        continue;
      }
      if (p.barrel) {
        const id = BARREL_ID_BASE + this.barrels.length;
        const barrel={id,mesh:p.barrel,pos:new THREE.Vector3(p.x,.5,p.z),alive:true};
        this.barrels.push(barrel);
        const dynamic={...box,id:String(id),active:true,separateHitbox:true};
        this.collision.addDynamic(dynamic);
        this.movable.push({prop:p,box:dynamic,barrel});
      } else {
        this.collision.addStatic(box);
        this.nav.markSolid(box);
      }
    }
    if(!this.ward&&!this.officeFX)for(const box of solids){
      this.collision.addStatic(box);
      if(box.minY<1.8)this.nav.markSolid(box);
      if(box.minY>2.9)this.builtMap.roofs.push([box.minX,box.minZ,box.maxX,box.maxZ]);
    }
    const fixtures=this.ward?this.builtMap.expansion.lamps.map((_,i)=>this.builtMap!.panels.get('fixture:'+i)!):
      this.builtMap.flickerLights.map(fl=>fl.fixture);
    fixtures.forEach((mesh,i)=>{
      const {x,y,z}=mesh.position,w=this.ward?1.14:.37,d=this.ward?.18:.09;
      this.destruction.add('fixture:'+i,{minX:x-w,maxX:x+w,minZ:z-d,maxZ:z+d,
        minY:y-.05,maxY:y+.05,material:'glass'},mesh,1);
    });
    // V5.6: movable furniture and environmental terminals. Spawned before
    // fixedCells so their navigation marks stay live (refreshGeometry).
    this.spawnPhysicalProps();
    this.fixedCells = this.nav.blocked.slice();
    this.refreshGeometry();
    for (const fl of this.builtMap.flickerLights) {
      this.flickerBase.set(fl.light.uuid, fl.baseIntensity);
    }
    const orb = new THREE.IcosahedronGeometry(0.19,1);
    const acid = new THREE.MeshBasicMaterial({color:0xc6ff42});
    for(let i=0;i<4;i++) {
      const mesh=new THREE.Mesh(orb,acid);
      mesh.visible=false;
      this.scene.add(mesh);
      this.spitProjectiles.push({mesh,pos:mesh.position,vel:new THREE.Vector3(),active:false});
    }
  }

  private locationKey(): 'outpost' | 'office' | 'ward' {
    return this.ward ? 'ward' : this.officeFX ? 'office' : 'outpost';
  }

  private spawnPhysicalProps(): void {
    const key = this.locationKey();
    const ox = this.ward ? mercyX : 0;
    this.physicalProps = new PhysicalProps(this.scene, this.collision, {
      onImpact: (pos, material, speed) => this.propImpact(pos, material, speed),
      onBreak: (id, _kind, pos) => {
        this.zombies.noise(pos, 'heavy', this.collision);
        this.hud.showKillfeed(this.physicalProps.all.find(p => p.id === id)?.def.label.toUpperCase() + ' DESTROYED', '#ffb27a');
      },
      onNavDirty: () => { this.propsNavDirty = true; },
    });
    // Preserve plan order for checkpoint IDs. Keep the central lanes open.
    const plans: Array<{ kind: PropKind; x: number; z: number; yaw?: number }> = key === 'ward' ? [
      // Admissions queue, surgical transfer bay and ward treatment rooms.
      { kind: 'wheelchair', x: -7.4, z: 28.1, yaw: .12 }, { kind: 'wheelchair', x: -8.45, z: 28.1, yaw: -.18 },
      { kind: 'trolley', x: 6.36, z: -21.35 }, { kind: 'trolley', x: 7.19, z: -21.35 },
      { kind: 'exam_table', x: -9.3, z: 3.4 }, { kind: 'exam_table', x: 9.3, z: 3.4 },
      { kind: 'filing_cabinet', x: 7.5, z: 39, yaw: Math.PI }, { kind: 'metal_cabinet', x: 9.4, z: -20.3, yaw: Math.PI },
      { kind: 'trash_can', x: -10.3, z: 4 }, { kind: 'trash_can', x: 5.6, z: -20.2 },
      { kind: 'equipment', x: 5.68, z: -20.94 }, { kind: 'lamp', x: 6.65, z: 38.9 },
      { kind: 'chair', x: 5.65, z: 37.9, yaw: 3 }, { kind: 'desk', x: 5.5, z: 39, yaw: Math.PI },
    ] : key === 'office' ? [
      // Two clerk stations, waiting area and abandoned deliveries by Records.
      { kind: 'chair', x: -5.8, z: 7.45, yaw: -.22 }, { kind: 'chair', x: 5.8, z: -7.45, yaw: 2.86 },
      { kind: 'desk', x: -5.8, z: 6.3 }, { kind: 'desk', x: 5.8, z: -6.3, yaw: Math.PI },
      { kind: 'filing_cabinet', x: -4.25, z: 6.3 }, { kind: 'metal_cabinet', x: 4.25, z: -6.3, yaw: Math.PI },
      { kind: 'bottle', x: -3.5, z: -3.46 }, { kind: 'bottle', x: -3.63, z: -3.23 },
      { kind: 'lamp', x: -6.95, z: 6.35 }, { kind: 'equipment', x: 6.94, z: -6.35 },
      { kind: 'trash_can', x: -4.1, z: 7.25 }, { kind: 'wheelchair', x: -6.54, z: -4, yaw: Math.PI },
      { kind: 'crate', x: 22.7, z: 16.9 },
    ] : [
      // Barracks duty desks flank the bunks. Medical equipment stays in the east wing.
      { kind: 'chair', x: -10.9, z: -14.45, yaw: -.24 }, { kind: 'desk', x: -11, z: -13.35 },
      { kind: 'chair', x: 10.86, z: -14.45, yaw: .19 }, { kind: 'wheelchair', x: 23.8, z: -17.6, yaw: -.2 },
      { kind: 'desk', x: 11, z: -13.35 }, { kind: 'hospital_bed', x: 22.6, z: -17 },
      { kind: 'filing_cabinet', x: -12, z: -28 }, { kind: 'lamp', x: -12.05, z: -13.45 },
      { kind: 'chair', x: -35, z: -1.5, yaw: -.25 }, { kind: 'metal_cabinet', x: 18, z: -7 },
      { kind: 'exam_table', x: 18, z: 5.8 }, { kind: 'crate', x: -25, z: -5.8 },
      { kind: 'crate', x: -26.1, z: -5.8 }, { kind: 'trash_can', x: -36.45, z: -2.55 },
      { kind: 'crate', x: -10.25, z: 15.85 }, { kind: 'crate', x: -9.25, z: 15.85 },
      { kind: 'trolley', x: 19.1, z: 5.9 }, { kind: 'desk', x: -35.1, z: -2.55 },
      { kind: 'trolley', x: 25.42, z: 3.12 }, { kind: 'exam_table', x: 25.42, z: 5.55 },
      { kind: 'bottle', x: 19.8, z: 5.6 }, { kind: 'trash_can', x: 19.95, z: 6.35 },
      { kind: 'equipment', x: -9.9, z: 16.75 }, { kind: 'lamp', x: -8.4, z: 15.9 },
      { kind: 'bottle', x: 10, z: -13.6 }, { kind: 'equipment', x: 9.75, z: -13.45 },
    ];
    this.physicalProps.spawnPlan(plans.map(p => ({ ...p, x: p.x + ox })));
    // Environmental terminals: breakers, intercoms, cameras, extinguishers,
    // ventilation machinery and manual shutters.
    this.terminalDefs = TERMINAL_PLANS[key].map(d => d.kind==='camera'
      ? {...d,...this.monitors.selector} : {...d,x:d.x+ox});
    for (const def of this.terminalDefs) {
      if(def.kind==='camera')continue;
      const mesh = buildTerminalMesh(def, def.x);
      this.scene.add(mesh);
      this.terminalMeshes.set(def.id, mesh);
      if (def.kind === 'breaker') {
        this.terminals.state(def.id).on = true;
        def.lights = this.builtMap!.flickerLights
          .map((fl, i) => ({ fl, i }))
          .filter(({ fl }) => Math.hypot(fl.light.position.x - def.x, fl.light.position.z - def.z) < 14)
          .slice(0, 4)
          .map(({ i }) => i);
        for (const i of def.lights) { const fl = this.builtMap!.flickerLights[i]; if (fl) fl.light.userData.breakerId = def.id; }
        if(this.ward){
          for(const lamp of this.builtMap!.expansion.lamps){
            const dist=Math.hypot(lamp.position.x-def.x,lamp.position.z-def.z);
            if(dist<14 && dist<(lamp.userData.breakerDistance??Infinity)){
              lamp.userData.breakerDistance=dist;
              lamp.userData.breakerId=def.id;
            }
          }
        }
      }
      if (def.kind === 'shutter') {
        const w = def.axis === 'x' ? 3 : .18, d = def.axis === 'x' ? .18 : 3;
        const y = floorAt(def.x, def.z);
        const box: DynamicBox = { id: 'shutter:' + def.id, active: false, minX: def.x - w / 2, maxX: def.x + w / 2, minZ: def.z - d / 2, maxZ: def.z + d / 2, minY: y, maxY: y + 2.2, material: 'metal' };
        this.collision.addDynamic(box);
        this.shutterBoxes.set(def.id, box);
        const door = mesh.getObjectByName('shutter-door');
        if (door) door.visible = false;
      }
    }
  }

  private propImpact(pos: THREE.Vector3, material: PropMaterial, speed: number): void {
    const cue = material === 'glass' ? 'glass' : material === 'metal' ? 'metal_hit' : material === 'wood' ? 'wood_hit' : 'metal_hit';
    this.audio.play(cue, { pos, volume: Math.min(1, .35 + speed * .12) });
    const sound = material === 'glass' ? 'heavy' : material === 'metal' ? 'metal' : material === 'wood' ? 'door' : 'radio';
    this.zombies.noise(pos, sound, this.collision);
  }

  private refreshGeometry() {
    this.acoustic?.invalidate();
    // Reapply live objects over fixed scenery. Removing one prop must never
    // erase overlapping wall clearance or unlock an adjacent gate.
    this.nav.markDirty();
    this.nav.blocked.set(this.fixedCells);
    this.nav.cost.fill(1);
    for(const box of this.supplyBoxes)if(box.active)this.nav.markSolid(box);
    for (const d of this.doors.values()) if(!d.unlocked) this.nav.markBlocked(aabbFromDoor(d.def));
    for (const b of this.barrels) if(b.alive) this.nav.markSolid(this.collision.dynamicBox(String(b.id))!);
    if(this.ward)for(const {id} of serviceGates){
      if(id==='breach_morgue')continue;
      const box=this.collision.dynamicBox(id)!;
      if(box.active)this.nav.markSolid(box);
    }
    this.destruction.mark(this.nav);
    if(this.routeFire.box.active)this.nav.markSolid(this.routeFire.box);
    for (const b of this.barricades.values()) if(b.alive) this.nav.markCost(aabbFromBarricade(b.def),BARRICADE_COST);
    if(this.physicalProps)this.physicalProps.markNav(this.nav);
    for (const [id, box] of this.shutterBoxes) {
      const def = this.terminalDefs.find(d => d.id === id);
      if (def && this.terminals.state(id).on && box.active) this.nav.markSolid(box);
    }
    this.nav.computeFlow(this.player.x,this.player.z);
  }

  private blastCover(pos:THREE.Vector3,radius:number,damage:number) {
    const generator=this.ward?mercyPower:outpostGenerator;
    if(this.linked&&damage>=200&&Math.hypot(pos.x-generator.x,pos.z-generator.z,
        pos.y-floorAt(generator.x,generator.z)-.8)<Math.min(2.5,radius)){
      this.facility.generator(generator);
      if(this.grid.online){
        this.grid.online=false;
        this.setGridLighting();
        this.audio.play('grid_off');
      }
      this.broadcast('CONTROL / Generator damaged. Reset at the panel.');
    }
    if(!this.settings.reducedMotion){
      this.forms.disturb(pos,radius+1,6.8);
      this.brass.scatter(pos,radius);
    }
    this.destruction.blast(pos,radius,damage);
    for (const [id,b] of this.barricades) {
      if (b.alive && distanceToBox(pos,b.box)<=radius) this.handleBarricadeBreak(id,damage);
    }
    for(const nest of this.zombies.fight.hitboxes()) {
      const n = nest.body[0];
      if (Math.hypot(pos.x-n.x,pos.y-n.y,pos.z-n.z)<=radius) this.zombies.fight.damageNest(nest.id,damage);
    }
  }

  private applyGraphicsPreset(): void {
    const p = graphicsProfileFor(this.settings.graphics);
    this.renderer.shadowMap.enabled = p.shadowsEnabled;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, p.pixelRatio));
    this.storm.configure(p.fogDensity,p.shadowsEnabled,
      {low:0.25,medium:0.5,high:0.8,ultra:1}[this.settings.graphics]);
    this.scene.fog = new THREE.FogExp2(0x0a0d12, p.fogDensity);
    if (this.moon) {
      const size = p.shadowsEnabled ? p.shadowMapSize : 512;
      this.moon.shadow.mapSize.set(size, size);
      this.moon.shadow.map?.dispose();
      this.moon.shadow.map = null as unknown as THREE.WebGLRenderTarget;
    }
    this.particles.setLimit(p.maxParticles);
    this.particles.setDecalCap(p.bloodDecalCap);
    this.zombies.setAnimDistance(p.zombieAnimDistance);
    this.emergency?.setQuality(this.settings.graphics);
    this.monitors?.setQuality(this.settings.graphics);
    this.air.setQuality(this.settings.graphics);
    this.hud.setDebugVisible(this.debugEnabled);
    this.signal.resize(window.innerWidth,window.innerHeight,this.settings.graphics);
    this.appliedGraphics=this.settings.graphics;
  }

  private appliedGraphics?:Settings['graphics'];
  private applyComfort(){
    const {reducedMotion,reducedFlashes,largeReticle,filmGrain}=this.settings;
    document.body.classList.toggle('contrast-hud',this.settings.contrastHUD);
    if(!this.settings.captions)this.hud.clearCaption();
    this.player.reducedMotion=reducedMotion;
    this.particles.reducedFlashes=reducedFlashes;
    this.zombies.dismemberment=this.settings.dismemberment;
    if(!this.settings.dismemberment)this.weapons.clearStains();
    document.body.classList.toggle('grain',filmGrain);
    document.body.classList.toggle('steady',reducedMotion);
    document.body.classList.toggle('dim-flashes',reducedFlashes);
    this.hud.largeReticle=largeReticle;
    document.body.classList.toggle('large-reticle',largeReticle);
  }

  // --- Input -----------------------------------------------------------------

  private setupInput(): void {
    this.input.attachCanvas(this.canvas);
    document.addEventListener('visibilitychange',this.onVisibility);
    window.addEventListener('blur',this.onBlur);
    document.addEventListener('pointerlockchange',this.onPointerLock);
  }

  private onBlur=()=>{if(this.phase==='playing')this.pause();};
  private onVisibility=()=>{
    this.lastFrameTime=performance.now();
    if(document.hidden)this.onBlur();
  };

  private onPointerLock=()=>{
      if (this.phase === 'playing' && document.pointerLockElement !== this.canvas) {
        this.pause();
      }
  };

  private resize = (): void => {
    const w = Math.max(1,window.innerWidth);
    const h = Math.max(1,window.innerHeight);
    this.renderer.setSize(w, h);
    this.signal.resize(w,h,this.settings.graphics);
    this.player.camera.aspect = w / h;
    this.player.camera.updateProjectionMatrix();
  };

  /** Deterministic render-state hook for browser tests (via window.__deadSector). */
  getRenderInfo(): { calls: number; triangles: number } {
    return { calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles };
  }

  /** QA: frame timing split (sim / visuals / render, ms). */
  debugPerf(){
    return {...this.perf,seed:this.runSeed,dread:this.dread.snapshot(),window:this.profiler.summary()};
  }

  /** QA: camera world position + orientation (for screenshot diagnostics). */
  debugLook(): { x: number; y: number; z: number; yaw: number; pitch: number } {
    const c = this.player.camera;
    return { x: c.position.x, y: c.position.y, z: c.position.z, yaw: this.player.yaw, pitch: this.player.pitch };
  }

  /** QA: set camera yaw for diagnostic screenshots. */
  debugSetYaw(yaw: number): void {
    this.player.yaw = yaw;
  }

  /** QA: scene lighting summary. */
  debugSceneInfo(): { children: number; lights: Array<{ type: string; intensity: number }> } {
    const lights: Array<{ type: string; intensity: number }> = [];
    this.scene.traverse((o) => {
      const l = o as THREE.Light;
      if ((l as THREE.Light).isLight) lights.push({ type: l.type, intensity: l.intensity });
    });
    return { children: this.scene.children.length, lights };
  }

  /** QA: place the camera for deterministic art-review captures. */
  debugReview(pose: {
    x?:number; z?:number; yaw?:number; pitch?:number;
    emergency?:number|null; health?:number; power?:boolean;
    infected?:Array<{kind?:string;x:number;z:number;yaw?:number}>;
  } = {}): void {
    if(this.phase!=='playing')return;
    const x=pose.x??0,z=pose.z??0;
    this.zombies.clearAll();
    this.spawnBudget=0;
    this.waveActive=false;
    this.waveTimer=60;
    this.debugInvuln=true;
    if(pose.power!==undefined){
      this.grid.online=pose.power;
      this.setGridLighting();
    }
    for(const a of this.alarms)a.remaining=0;
    this.player.position.set(x,floorAt(x,z),z);
    this.player.vel.set(0,0,0);
    this.player.yaw=pose.yaw??0;
    this.player.pitch=pose.pitch??0;
    this.player.grounded=true;
    this.player.health=this.player.maxHealth*(pose.health??1);
    this.reviewEmergency=pose.emergency??null;
    for(const entry of pose.infected??[]){
      const actor=this.zombies.spawn(entry.kind??'shambler',entry.x,entry.z);
      if(actor&&entry.yaw!==undefined)actor.yaw=entry.yaw;
    }
    this.hud.setPrompt(null);
    this.hud.showGrab(null);
  }

  /** QA: force a lighting state without changing the run economy. */
  debugSetEmergency(value:number|null):void {
    this.reviewEmergency=value;
  }

  // --- Lifecycle ---------------------------------------------------------------

  start(mode:GameMode='operation',seed=freshSeed(this.runSeed),plus=false,resuming=false,
    rules:{difficulty:Difficulty;modifiers:string[];daily?:string}=this.settings): void {
    this.daily=rules.daily??'';
    this.weapons.armory.daily=!!this.daily;
    this.assaultStage=0;
    this.report=new RunReport();
    if(this.ward)mode='operation';
    if(this.officeFX&&mode!=='siege')mode='endless';
    this.attempt=Date.now()+'-'+Math.random();
    this.paid=0;
    this.session=new GameSession(mode,seed,plus&&mode==='operation'&&this.campaign.unlocked,difficultyFor(rules.difficulty),modifiersFor(rules.modifiers,mode==='operation',!!this.officeFX));
    if(this.operation)this.operation.mercy=this.ward;
    this.dossier=this.operation&&!this.daily?new Dossier(seed,this.ward):undefined;
    this.player.recoveryCap=this.session.rules.regen;
    this.player.recoveryRate=this.activeModifiers.includes('infection')?.5:1;
    this.weapons.supplyScale=supplyScale(this.difficulty,this.activeModifiers);
    this.zombies.perception=this.session.rules.perception;
    if (this.session.modifiers.includes('realism')) this.missionHud.style.display='none'; else this.missionHud.style.display='';
    this.dread=new Dread(seed);
    this.haunting.reset();
    this.signalMind.reset();
    this.signalWindow.visible=false;
    this.displayIncident();
    this.region=new Region(this.ward);
    this.dispatchReport='';
    this.horror.reset();
    this.anomalies.begin(this.session.random.anomalies,{runLimit:this.ward||this.operation?8:this.officeFX?5:6});
    this.anomalies.setArchive(this.anomalyArchive.discoveredIds);
    this.anomalyFx.stop();
    this.anomalyTimer=8;
    this.lastKillAt=-999;
    this.transmission.reset();
    this.prying=undefined;
    this.cache=-1;this.stocks={};
    this.resupplies=0;
    this.sites.reset(!!this.session.pack,this.session.random.loot);
    this.packStatus.textContent='';
    this.player.wounded=false;
    this.profiler=new FrameProfiler();
    this.safeRoomFlag=false;
    this.time=this.flowTimer=0;
    this.debugInvuln=false;
    const campaign=mode==='operation';
    this.defenses.reset();
    this.markers.visible = campaign;
    this.markers.track();
    this.missionHud.textContent='';
    this.audio.stop();
    this.audio.init(this.location,this.runSeed);
    this.portableRadio.reset();
    this.radio.reset();
    this.weapons.radioRaised=false;
    this.radioLineTime=this.radioSpeakerTimer=this.radioStaticTimer=this.tuningDelay=0;
    this.hud.setRadio(null);
    this.initAcoustics();
    this.stepDistance=0;
    this.resetRun();
    this.heardEcho=false;
    this.relays=this.sites.cases.filter(c=>c.tape>=0).sort((a,b)=>a.tape-b.tape);
    this.resonance.reset(seed,this.relays);
    this.echoes.begin(this.ward,this.attempt,this.linked&&!resuming);
    this.facility.begin(this.attempt,this.linked&&!resuming,!!this.daily);
    this.stageMemory(!resuming);
    this.echoes.root.visible=this.resonance.glyphs.visible=this.linked;
    const previous=this.echoes.entries[0];
    if(previous){
      for(const id of previous.boards){
        const b=this.barricades.get(id);
        if(!b)continue;
        b.maxHp=b.def.maxHp*2;
        b.hp=Math.ceil(b.maxHp*.65);
        this.showBoards(b);
      }
      this.hud.showKillfeed('LAST CONTACT · W'+previous.wave+' · '+WEAPONS[previous.gun].name+' · [K]','#ffcd76');
    }
    if(resuming||this.daily)this.region.dispatch={power:false,doctor:false,research:false,outbreak:false};
    if(this.operation&&!resuming){
      const d=this.region.dispatch;
      if(d.power)this.restorePower();
      if(d.doctor){
        this.session.pack!.take('serum');
        this.session.pack!.take('kit');
      }
      if(d.power||d.doctor||d.research||d.outbreak)this.hud.showKillfeed(report(d),'#9de4ce');
    }
    if(this.plus){
      this.weapons.addWeapon('m4');
      this.points=1200;
      this.operation!.multiplier=1.25;
    }
    this.lastFrameTime=performance.now();
    this.phase = 'playing';
    this.callbacks.onPhaseChange(this.phase);
    try {
      const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch(() => {});
    } catch {
      /* pointer lock unavailable (headless / unsupported) — keyboard/mouse still work */
    }
    this.audio.play('wave_start', { volume: 0.6 });
    this.hud.showWaveBanner('GET READY',`Seed ${this.runSeed} · Hold M to scout`);
    this.hud.setHudVisible(true);
    this.waveTimer = 3;
    this.waveActive = false;
  }

  private placeSupplies(){
    // Use a separate random stream so guns, case contents and enemy rolls stay reproducible.
    this.refreshGeometry();
    const map=this.map;
    const avoid=[map.playerStart,...map.spawns,...map.doors,...map.barricades,
      ...map.walls.filter(w=>w.breach),...this.terminalDefs,...this.physicalProps.all,
      ...this.sites.cases,...this.movable.map(m=>m.prop)];
    if(this.ward){
      // Protect the unboarded route through each department, even when
      // the current flow field would allow infected to break a shortcut.
      for(const b of this.barricadeBoxes)this.nav.markSolid(b.box);
      this.nav.markDirty();
      this.nav.computeFlow(map.playerStart.x,map.playerStart.z);
      avoid.push(...mercyCases,...alternateMercyCases.map(c=>c.point),...wings.flatMap(w=>[
        w.phone,...[-1.4,1.4].flatMap(dx=>[-3.6,3.6].map(dz=>({x:w.x+dx,z:w.z+dz})))
      ]),...lifts,...mercyTasks,mercyMed,mercyPower,mercyPad,purge,sprinkler);
    }
    this.stations=rollSupplies(this.nav,this.stations,randomStream(this.runSeed^0x414d4d4f),avoid,'ammo',map);
    // Outpost already shuffles its six wall bays (including the opening MP5).
    // The other buildings need free-standing sites on each station's floor.
    if(this.officeFX || this.ward)
      this.stations=rollSupplies(this.nav,this.stations,randomStream(this.runSeed^0x5241434b),avoid,'wallbuy',map);
    this.stations=rollSupplies(this.nav,this.stations,randomStream(this.runSeed^0x43524154),avoid,'crate',map);
    this.stations=rollSupplies(this.nav,this.stations,randomStream(this.runSeed^0x5045524b),avoid,'perk',map);
    for(const st of this.stations){
      if(st.type==='reforge')continue;
      const group=this.builtMap!.stationGroups.get(st.id)!;
      group.position.set(st.x,floorAt(st.x,st.z),st.z);
      group.rotation.y=st.rot;
      const box={...supplyBounds(st),active:true,id:st.type+':'+st.id};
      this.supplyBoxes.push(box);
      this.collision.addDynamic(box);
    }
    this.refreshGeometry();
    this.updateAmmoTrays();
  }

  private updateAmmoTrays(){
    for(const st of this.stations){
      if(st.type!=='ammo')continue;
      const group=this.builtMap!.stationGroups.get(st.id)!;
      group.getObjectByName('ammo-left')!.visible=this.stock(st.id)>0;
      group.getObjectByName('ammo-right')!.visible=this.stock(st.id)>1;
    }
  }

  private rollLayout(){
    this.collision.removeDynamics(new Set(this.supplyBoxes.map(box=>box.id)));
    this.supplyBoxes.length=0;
    if(this.ward){
      this.stations=mercy.stations;
      this.sites.relocate(mercyLayout(randomStream(this.runSeed^0x51a7)),floorAt);
      this.physicalProps.reset((_kind,x,z)=>!this.sites.cases.some(c=>Math.hypot(c.x-x,c.z-z)<1));
      this.placeSupplies();
      return;
    }
    const random=this.session.random.layout;
    if(this.officeFX){
      this.officeFX.reset(this.runSeed);
      this.stations=office.stations;
      this.physicalProps.reset();
      this.placeSupplies();
      return;
    }
    this.stations=rollStations(random);
    // Restore the immutable footprint before planning, ignoring the previous run.
    this.nav.blocked.set(this.fixedCells);
    for(const w of OUTPOST_13.walls)if(w.breach)this.nav.markSolid(aabbFromWall(w));
    for(const door of OUTPOST_13.doors)this.nav.markSolid(aabbFromDoor(door));
    if(this.session.pack){
      // Keep supply prompts away from the operator standing at each control.
      const access=this.terminalDefs.map(({x,z,yaw=0})=>({
        x:x+1.25*Math.sin(yaw),z:z+1.25*Math.cos(yaw)
      }));
      const cases=rollCases(this.nav,this.stations,randomStream(this.runSeed^0x51a7),access);
      this.sites.relocate(cases,floorAt);
    }
    // Loose furniture spawns only after cases are rolled: a prop's collision
    // box would otherwise block a case's line-of-sight check and hide the
    // SEARCH prompt.
    if(this.physicalProps)this.physicalProps.reset((_kind, x, z) =>
      !this.sites.cases.some(c => Math.hypot(c.x - x, c.z - z) < 1.0));
    const layout=rollCover(this.nav,this.movable.map(({prop,barrel})=>({
      hx:prop.hx,hz:prop.hz,barrel:!!barrel
    })),this.stations,random,[
      ...(this.session.pack?this.sites.cases:[]),...this.terminalDefs,...this.physicalProps.all
    ]);
    this.movable.forEach(({prop,box,barrel},i)=>{
      const spot=layout[i];
      prop.x=spot.x;prop.z=spot.z;prop.rot=spot.rot;
      const mesh=(prop.cover??prop.barrel)!;
      mesh.position.set(spot.x,0,spot.z);
      mesh.rotation.y=spot.rot;
      barrel?.pos.set(spot.x,.5,spot.z);
      Object.assign(box,spot.box);
    });
    this.collision.reindexDynamics();
    this.placeSupplies();
  }

  private resetRun(): void {
    this.panel.close();
    this.input.setEnabled(false);
    this.input.setEnabled(true);
    this.input.endFrame();
    this.exposure=0;
    this.exits = 4;
    this.grid.reset();
    if(this.ward)for(const id of ['ward_fire','ward_lock']){
      this.builtMap!.panels.get(id)!.visible=true;
      this.collision.setDynamicActive(id,true);
    }
    if(this.officeFX){
      this.grid.online=this.grid.commissioned=true;
      this.grid.tripWave=Infinity;
    }
    for(const a of this.alarms)a.cooldown=a.remaining=a.pulse=0;
    this.reviewEmergency=null;
    this.setGridLighting();
    this.storm.reset();
    this.brass.reset();
    this.points = this.mode==='siege'?2000:0;
    this.kills = 0;
    this.headshots = 0;
    this.creditsMult = 1;
    this.perksOwned.clear();
    this.reviveUsed = false;
    this.doubleCreditsTimer = 0;
    this.adrenalineTimer = 0;
    this.waveActive = false;
    this.spawnBudget = 0;
    this.spawnTimer = 0;
    this.crateTimer = 0;

    const entry=this.map.playerStart;
    this.player.reset(entry.x,entry.z,entry.yaw);
    this.player.setMaxHealth(this.mode==='nightmare'?65:100);
    this.player.health=this.player.maxHealth;
    this.player.invulnerable = false;
    this.player.speedMult = 1;
    this.player.staminaMult = 1;
    const kit = kits[this.daily?0:this.career.kit];
    this.weapons.reset(this.player, this.collision, () => this.getHitboxes(),kit.weapon);
    this.player.grenades=kit.grenades;
    this.weapons.reloadSpeedMult = 1;
    this.weapons.fireRateMult = 1;
    this.weapons.damageMult = 1;
    this.zombies.resetRun();
    this.powerups.clear();
    for (const sp of this.spitProjectiles) sp.active = sp.mesh.visible = false;
    this.impacts.reset();
    this.particles.reset();
    this.destruction.reset();

    this.draggingProp=false;
    this.terminals.reset();
    this.doorHardware.clear();
    for (const def of this.terminalDefs) {
      if (def.kind === 'breaker') this.terminals.state(def.id).on = true;
      this.syncTerminal(def);
    }
    for (const id of this.shutterBoxes.keys()) {
      this.collision.setDynamicActive('shutter:' + id, false);
      const door = this.terminalMeshes.get(id)?.getObjectByName('shutter-door');
      if (door) door.visible = false;
    }
    this.setGridLighting();
    this.hud.setBoss(null);
    this.hud.showGrab(null);

    for (const b of this.barrels) this.setBarrelActive(b,true);
    // Reset barricades
    for (const [id, b] of this.barricades) {
      b.maxHp=b.def.maxHp;
      b.hp = b.maxHp;
      b.repairCredit=false;
      b.alive = true;
      this.collision.setDynamicActive(id, true);
      this.nav.markCost(aabbFromBarricade(b.def), BARRICADE_COST);
      this.showBoards(b);
    }
    // Reset doors
    for (const [id, d] of this.doors) {
      d.unlocked = false;
      this.collision.setDynamicActive(id, true);
      this.nav.markBlocked(aabbFromDoor(d.def));
      const mesh = this.builtMap!.doorMeshes.get(id);
      if (mesh) {
        mesh.visible = true;
        mesh.position.y = 0;
        mesh.scale.y=1;
        mesh.rotation.set(0, 0, 0);
      }
    }
    this.rollLayout();
    this.markEvidence();
    this.forms.reset(this.runSeed,!!this.officeFX,this.ward);

    this.hud.resetFeedback(this.points);
    this.hud.setPerks([]);
    this.hud.setPowerUps([]);
    this.hud.setWave(0);
    this.hud.setZombiesRemaining(0);
    this.hud.setPoints(this.points);
    this.hud.setHealth(this.player.health, this.player.maxHealth);
    this.hud.setWeapon(this.weapons.snapshot());
    this.hud.setStamina(this.player.staminaFraction,this.player.winded);
    this.hud.setGrenades(this.player.grenades);
    this.hud.setPrompt(null);
    this.hud.showRevive(null);
  }

  pause(): void {
    if (this.phase !== 'playing') return;
    this.input.setEnabled(false);
    this.input.endFrame();
    const gun = this.weapons.current;
    const summary = this.build.entries().map(([id,n])=>skills[id].name+' '+n+' — '+skills[id].detail);
    if (gun?.attachment) summary.unshift(gun.def.name+' · '+attachments[gun.attachment].name+' — '+attachments[gun.attachment].detail);
    if (gun?.branch) summary.unshift(branches[gun.branch].name+' — '+branches[gun.branch].detail);
    if(gun&&!this.daily){
      const a=this.weapons.armory,id=gun.def.id;
      summary.unshift('[J] '+gun.def.name+' · '+a.kills(id)+' kills · '+tunes[a.tune(id)].name+' · '+finishes[a.finish(id)].name);
    }
    if(this.dossier)summary.unshift('[K] Dossier · '+this.orderText());
    document.getElementById('build-summary')!.textContent = summary.join('\n');
    this.phase = 'paused';
    this.audio.pause(true);
    this.callbacks.onPhaseChange(this.phase);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  resume(): void {
    if (this.phase !== 'paused') return;
    this.input.setEnabled(true);
    this.lastFrameTime=performance.now();
    this.audio.pause(false);
    this.phase = 'playing';
    this.callbacks.onPhaseChange(this.phase);
    try {
      const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch(() => {});
    } catch {
      /* pointer lock unavailable (headless / unsupported) */
    }
  }

  checkpointData(){
    const p=this.player;
    const random=Object.entries(this.session.random).map(([name,r])=>[name,r.state()] as const);
    return {
      attempt:this.attempt,paid:this.paid,plus:this.plus,seed:this.runSeed,wave:this.wave,
      points:this.points,kills:this.kills,headshots:this.headshots,elapsed:this.session.elapsed,
      difficulty:this.difficulty,modifiers:[...this.activeModifiers],
      signalMind:this.signalMind.snapshot(),
      facility:this.facility.checkpoint(),receiver:this.portableRadio.snapshot(),signalState:this.resonance.snapshot(),heardEcho:this.heardEcho,
      region:this.region.snapshot(),dread:this.dread.snapshot(),anomalies:this.anomalies.snapshot(),anomalyDelay:this.anomalyTimer,lastCombat:this.lastKillAt,
      op:{...this.operation!},pack:this.session.pack!.snapshot(),grid:this.grid.snapshot(),
      player:{x:p.x,z:p.z,yaw:p.yaw,pitch:p.pitch,health:p.health,max:p.maxHealth,grenades:p.grenades},
      guns:this.weapons.loadout(),perks:[...this.perksOwned],revived:this.reviveUsed,
      ranks:this.build.entries(),buildKills:this.build.kills,crate:this.crateTimer,
      props:this.physicalProps?.snapshot()??[],terminals:this.terminals.snapshot(),locks:[...this.doorHardware],
      doors:[...this.doors].filter(([,d])=>d.unlocked).map(([id])=>id),
      reinforced:[...this.barricades.values()].map(b=>b.maxHp>b.def.maxHp),
      repairs:[...this.barricades.values()].map(b=>!!b.repairCredit),
      boards:[...this.barricades.values()].map(b=>b.hp),barrels:this.barrels.map(b=>b.alive),
      cover:this.destruction.snapshot(),units:this.defenses.snapshot(),
      report:{...this.report},stocks:{...this.stocks},cache:this.cache,skipKill:this.powerups.skipKill,
      resupplies:this.resupplies,pried:this.sites.cases.map(c=>c.pried),
      cases:this.sites.cases.map(c=>c.items),encounter:this.director.encounter,random
    };
  }

  private saveCheckpoint(){
    if(this.activeModifiers.includes('one-life')||!this.operation||this.waveActive||!this.wave||this.player.dead||this.phase!=='playing')return;
    const persisted=this.campaign.write(this.checkpointData());
    this.hud.showKillfeed(persisted?'CHECKPOINT SAVED · W'+this.wave:'CHECKPOINT IN MEMORY ONLY','#95e4ce');
  }

  continueCampaign(){
    if(this.officeFX)return false;
    const s=this.campaign.read();
    if(this.phase==='gameover'&&this.activeModifiers.includes('one-life'))return false;
    if(!s||s.modifiers?.includes('one-life'))return false;
    this.start('operation',s.seed,s.plus,true,{difficulty:s.difficulty??'normal',modifiers:s.modifiers??[]});
    this.attempt=s.attempt;
    this.portableRadio.restore(s.receiver);
    this.resonance.reset(s.seed,this.relays,s.signalState);
    this.signalMind.reset(s.signalMind);
    this.heardEcho=!!s.heardEcho;
    this.echoes.begin(this.ward,this.attempt,this.linked);
    this.facility.begin(this.attempt,this.linked,!!this.daily,s.facility);
    if(s.report)Object.assign(this.report,s.report);
    if(s.dread)this.dread.restore(s.dread);
    if(s.anomalies)this.anomalies.restore(s.anomalies);
    this.anomalyTimer=s.anomalyDelay??8;this.lastKillAt=s.lastCombat??-999;
    if(s.region)Object.assign(this.region,s.region);
    this.paid=s.paid;
    this.wave=s.wave;
    this.waveTimer=this.session.rules.rest;
    this.session.elapsed=s.elapsed;
    this.director.encounter=s.encounter;
    this.points=s.points;
    this.kills=s.kills;
    this.headshots=s.headshots;
    Object.assign(this.operation!,s.op);
    this.operation!.mercy=this.ward;
    Object.assign(this.session.pack!,s.pack);
    Object.assign(this.grid,s.grid);
    this.setGridLighting();
    for(const perk of s.perks){this.perksOwned.add(perk);this.applyPerk(perk);}
    for(const [id,n] of s.ranks)for(let i=0;i<n;i++)this.build.take(id);
    this.build.kills=s.buildKills;
    this.reviveUsed=s.revived;
    this.crateTimer=s.crate;
    this.weapons.restoreLoadout(s.guns);
    this.refreshBuild();
    const p=s.player;
    this.player.position.set(p.x,floorAt(p.x,p.z),p.z);
    this.player.yaw=p.yaw;
    this.player.pitch=p.pitch;
    this.player.setMaxHealth(p.max);
    this.player.health=p.health;
    this.player.grenades=p.grenades;
    this.stocks=s.stocks??{};this.updateAmmoTrays();this.cache=s.cache??-1;this.powerups.skipKill=s.skipKill??false;
    this.resupplies=s.resupplies??0;
    this.sites.cases.forEach((c,i)=>{
      c.items=s.cases[i];
      c.pried=s.pried?.[i]??false;
      c.lid.rotation.x=c.pried?-2.35:c.items.length?0:-1.75;
      c.tag.visible=!!c.items.length;
    });
    this.markEvidence();
    for(const id of s.doors){
      this.doors.get(id)!.unlocked=true;
      this.collision.setDynamicActive(id,false);
      this.builtMap!.doorMeshes.get(id)!.visible=false;
    }
    if(s.doors.includes('bunker_door'))this.unlockDoor('b1_gate',true);
    if(s.doors.includes('annex_door'))this.unlockDoor('pump_gate',true);
    this.barrels.forEach((b,i)=>this.setBarrelActive(b,s.barrels[i]));
    [...this.barricades.values()].forEach((b,i)=>{
      b.maxHp=b.def.maxHp*(s.reinforced?.[i]?2:1);
      b.hp=Math.max(0,s.boards[i]??b.maxHp);
      b.repairCredit=s.repairs?.[i]??false;
      b.alive=b.hp>0;
      this.collision.setDynamicActive(b.id,b.alive);
      this.showBoards(b);
    });
    this.destruction.restore(s.cover);
    this.physicalProps?.restore(s.props);
    this.terminals.restore(s.terminals);
    this.doorHardware=new Map(s.locks??[]);
    for(const def of this.terminalDefs)this.syncTerminal(def);
    for (const [id, box] of this.shutterBoxes) {
      const on = this.terminals.state(id).on;
      box.active = on; this.collision.setDynamicActive('shutter:' + id, on);
      const door = this.terminalMeshes.get(id)?.getObjectByName('shutter-door');
      if (door) door.visible = on;
    }
    this.setGridLighting();
    this.syncWard(true);
    this.defenses.restore(s.units);
    this.stageMemory(false);
    this.refreshGeometry();
    for(const [name,value] of s.random)this.session.random[name as keyof typeof this.session.random].restore(value);
    this.hud.setWave(s.wave);
    this.hud.showWaveBanner('CHECKPOINT · '+s.wave,this.story[chapter(s.wave)][0]);
    return true;
  }

  restart(): void {
    this.start(this.mode,this.daily?this.runSeed:undefined,this.plus,false,{difficulty:this.difficulty,modifiers:this.activeModifiers,daily:this.daily});
  }

  quitToMenu(): void {
    this.anomalyFx.stop();this.anomalies.abort();
    this.phase = 'menu';
    this.signalWindow.visible=false;
    this.traces.visible=false;
    this.monitors.setTrace();
    this.echoes.root.visible=this.resonance.glyphs.visible=false;
    this.audio.stop();
    this.callbacks.onPhaseChange(this.phase);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.zombies.clearAll();
    this.hud.setHudVisible(false);
    this.hud.setPrompt(null);
  }

  private gameOver(escaped=false): void {
    if (this.phase==='gameover') return;
    if(!escaped){this.deathsThisSession++;this.lastDeathAt=this.session.elapsed;}
    if(this.linked){
      const op=this.operation!,r=this.portableRadio;
      if(op.extraction!=='none')this.facility.abandoned(op.pad);
      const gun=this.lostGun();
      // Both campaigns place the research pickup at the end of chapter five.
      this.facility.finish(this.memoryTick(0,false,true),escaped,
        gun?{id:gun.def.id,attachment:gun.attachment}:undefined,op.step>=11,
        r.raised&&r.on&&r.speaker&&r.volume>0&&r.battery>0?r.tuned:undefined,this.report.decisions);
      if(escaped)this.echoes.clear();
      else this.rememberDeath();
    }
    const pool=this.missionXP;
    const banked=Math.max(0,(escaped?pool:Math.floor(pool/2))-this.paid);
    if(this.operation&&escaped&&!this.daily){
      const result=this.region.publish(this.operation,this.grid.online);
      this.dispatchReport=result?report(result):'DISPATCH COULD NOT BE SAVED';
    }
    if(this.operation&&!this.daily)this.campaign.finish(this.operation.ending(escaped),this.attempt,this.paid+banked);
    if (banked) this.career.bank(banked);
    this.phase = 'gameover';
    this.audio.stop();
    this.callbacks.onPhaseChange(this.phase);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.hud.setPrompt(null);
    this.hud.showRevive(null);
    const stats = {
      escaped,banked,lost:Math.max(0,pool-this.paid-banked),
      wave: this.wave,
      kills: this.kills,
      headshots: this.headshots,
      points: this.points,
      duration: this.session.elapsed,
      rank:this.report.grade(this.wave,this.kills,this.headshots,escaped,escaped&&!!this.operation?.zeroDead),
    };
    const score={
      wave: stats.wave, kills: stats.kills, headshots: stats.headshots,
      points: stats.points, duration: stats.duration, date: new Date().toISOString(),
    };
    // Stable ordering keeps an exact tie behind the previous record.
    const newBest=saveScore(score)[0]===score;
    this.callbacks.onGameOver({...stats,newBest});
  }

  // --- Main loop ---------------------------------------------------------------

  private tick=(dt:number)=>{
    this.update(dt);
    return this.phase==='playing';
  };

  run(): void {
    const loop = (): void => {
      this.rafId = requestAnimationFrame(loop);
      const now = performance.now();
      if(document.hidden)return;
      const rawMs=now-this.lastFrameTime;
      // Keep the title camera moving and overlays responsive at lower idle cost.
      if(this.phase!=='playing' && rawMs<(this.phase==='menu'?1000/30:100)-0.5)return;
      const frameDt=Math.min(.25,rawMs/1000);
      const clock=this.session.clock;
      this.profiler.begin();
      this.lastFrameTime = now;

      let t0 = performance.now();
      if(this.phase==='playing'){
        clock.advance(rawMs,this.tick);
        this.perf.steps=clock.steps;
      }
      this.perf.sim = performance.now() - t0;
      t0 = performance.now();
      this.updateVisuals(frameDt);
      this.perf.visuals = performance.now() - t0;
      t0 = performance.now();
      const playing=this.phase==='playing';
      const menu=this.phase==='menu';
      this.titleShot.visible=menu;
      this.player.camera.visible=!menu;
      const camera=menu?this.titleShot.frame(this.player.camera.aspect,this.settings.reducedMotion?0:frameDt):this.player.camera;
      if(menu&&this.ward){
        this.titleShot.position.x+=128;
        this.titleShot.position.z+=30;
        camera.position.set(128,1.61,37);
      }
      this.air.position.y=this.ward?floorAt(camera.position.x,camera.position.z):0;
      if(menu||playing)this.air.update(this.settings.reducedMotion?0:frameDt,camera,
        !!this.officeFX||(this.ward&&camera.position.z>-32),true);
      if(playing&&this.monitorLive)
        this.monitors.renderFeed(this.renderer,this.scene,this.player.camera,[this.air,this.contacts],feed=>{
          // Batch only actors in this lens and use the same light count as the main pass.
          try{
            this.horde.prepare(this.zombies.actors,feed,this.echoes.bodies,
              this.monitors.futureSeconds,this.collision);
            this.lights.prepare(this.scene,feed,this.settings.graphics);
            this.renderer.render(this.scene,feed);
          }finally{
            this.lights.restore();
            this.horde.restore();
          }
        });
      this.contacts.refresh(this.zombies.actors,camera,!!this.officeFX);
      this.horde.prepare(this.zombies.actors,camera,this.echoes.root.visible?this.echoes.bodies:undefined);
      try {
        this.lights.prepare(this.scene,camera,this.settings.graphics);
        this.signal.draw(this.renderer,this.scene,camera,this.settings,
          this.phase==='playing'||menu?frameDt:0,menu?1:this.player.health/this.player.maxHealth,!!this.officeFX,menu?0:this.player.aim,
          menu?0:this.dread.stress,floorAt(camera.position.x,camera.position.z));
      } finally {
        this.lights.restore();
        this.horde.restore();
      }
      this.perf.render = performance.now() - t0;
      if(playing && this.profiler.record(rawMs,clock.droppedMs) && this.debugEnabled) this.updateDebug();
    };
    loop();
  }

  private updateDebug(){
    const {calls,triangles}=this.getRenderInfo();
    this.hud.updateDebug({
      senses:this.zombies.senses(),seed:this.runSeed,profile:this.profiler.summary(),
      raster:this.signal.buffer.width+"×"+this.signal.buffer.height,
      zombieCount:this.zombies.activeCount,drawCalls:calls,triangles,
      particles:this.particles.activeParticleCount,
      director:this.waveActive?this.director:undefined,
    });
  }

  private updateVisuals(dt: number): void {
    const activeDt = this.phase === 'playing' ? dt : 0;
    const machine=this.builtMap?.generator;
    if(machine && activeDt>0 && machine.root.position.distanceToSquared(this.player.position)<225)
      machine.update(activeDt,this.settings.reducedMotion);
    const weather = this.waveActive ? this.director.weather : 0;
    const blackout = Math.max(this.operation&&this.wave>=16&&this.wave<=20&&this.waveActive?.38:0,this.blackout?.94:0,this.transmission.dim,this.director.encounter === 'Blackout' ? weather : 0);
    this.updateCourt?.(activeDt,this.settings.reducedMotion,this.settings.reducedFlashes,blackout,this.grid.online);
    this.storm.update(activeDt, this.wave);
    if(this.ward){
      const fire=this.builtMap!.panels.get('ward_fire')!;
      const flame=fire.getObjectByName('flames')!;
      flame.scale.y=this.settings.reducedMotion||this.settings.reducedFlashes?1:1+.046*Math.sin(this.session.elapsed*9);
      if(this.scene.fog instanceof THREE.FogExp2){
        const haze=this.region.dose/14;
        this.scene.fog.density+=.035*haze;
        this.scene.fog.color.lerp(this.sporeTint,haze*.72);
      }
    }
    this.officeFX?.update(this.phase==='menu'?dt:activeDt,this.settings.reducedMotion);
    const boss=this.zombies.fight.status;
    const alarm=this.alarms.some(a=>a.remaining>0) ? .35 : 0;
    const emergency=this.reviewEmergency??Math.max(
      this.grid.online ? .08 : .58,
      blackout*.9,
      boss ? .34 : 0,
      alarm,
    );
    this.emergency.update(this.phase==='menu'?dt:activeDt,emergency,this.settings.reducedFlashes);
    this.monitorLive=this.monitors.update(activeDt,{
      reducedMotion:this.settings.reducedMotion,
      exposure:this.linked&&this.signalClear?this.resonance.level:0,
      haunted:this.haunting.allowed&&this.waveActive,
      active:this.phase==='playing'&&(!this.ward||(this.grid.online&&this.operation!.step>=2)),
      powered:this.grid.online&&(!this.ward||(this.operation?.step??0)>=2),
      blackout,
      emergency,
      wave:this.wave,
      enemies:this.zombies.activeCount,
      elapsed:this.session.elapsed,
      reducedFlashes:this.settings.reducedFlashes,
    },this.player.camera);
    const beacon=this.builtMap!.expansion.beacon;
    const pickup=this.operation?.extraction;
    beacon.intensity=pickup==='approach'||pickup==='assault'?
      (this.settings.reducedFlashes?14:14+4*Math.sin(this.time*2)):0;
    if (this.moon && !this.officeFX) this.moon.intensity *= 1 - blackout * 0.76;
    if(this.dread.events.active==='fog'&&this.scene.fog instanceof THREE.FogExp2)
      this.scene.fog.density=.155;
    if (!this.officeFX && this.director.encounter === 'Whiteout' && this.scene.fog instanceof THREE.FogExp2)
      this.scene.fog.density += weather * 0.044;
    this.fieldMap.update(this.player.x,this.player.z,this.player.yaw,this.grid,
      this.phase === 'playing' && this.input.isDown('KeyM'), id => this.collision.dynamicBox(id)?.active ?? false,this.operation?.target(this.wave),this.stations,this.powerups.pickups,this.sites.cases,!!this.officeFX,this.ward,this.cachePoint,this.distress);
    this.destruction.update(activeDt);
    this.brass.update(activeDt,this.collision);
    this.forms.update(activeDt);
    this.time += activeDt;
    // Flicker lights
    for (const fl of this.builtMap!.flickerLights) {
      const baseColor=fl.light.userData.baseColor as THREE.Color|undefined;
      if(baseColor&&fl.light.userData.floodlight)
        fl.light.color.copy(baseColor).lerp(this.emergencyHue,emergency*.18);
      const base = this.flickerBase.get(fl.light.uuid) ?? fl.baseIntensity;
      const flick = fl.min + (base - fl.min) * (0.75 + 0.25 * Math.sin(this.time * fl.speed + fl.phase));
      const fault = fl.speed > 0 && Math.sin(this.time * 0.91 + fl.phase) > 0.97;
      const indoor = fl.light.position.y < 3.6;
      fl.light.intensity = indoor && this.grid.online ? base * 1.35 :
        (this.settings.reducedFlashes ? base : fault ? base * 0.16 : flick) * (indoor ? .55 : 1);
      if (fl.light.userData.breakerId && !this.terminals.state(fl.light.userData.breakerId).on) fl.light.intensity = 0;
      fl.light.intensity *= fl.fixture.visible?1 - 0.96 * blackout:0;
      fl.light.userData.lens.color.copy(fl.light.color).multiplyScalar(fl.light.intensity / base);
    }
    this.radio.update(activeDt);

    this.horrorTimer -= activeDt;
    if (!this.operation && this.phase === 'playing' && this.horrorTimer <= 0) {
      this.horrorTimer = 4;
      const ev = this.horror.tryFire({ chapter: chapter(this.wave), inSafeRoom: !!safeRoomAt(this.player.x, this.player.z) }, () => Math.random());
      if (ev) {
        if(ev.effect==='sound'){
          const angle=Math.random()*Math.PI*2;
          const pos=this.player.camera.position.clone().add(new THREE.Vector3(Math.cos(angle)*6,0,Math.sin(angle)*6));
          this.audio.play(ev.cue,{pos,ambient:true,blocked:this.soundOccluded(pos)});
        }else this.audio.play(ev.cue);
        this.hud.showKillfeed(ev.message, '#e8d7ff');
      }
    }
    this.particles.update(activeDt);
    this.hud.update(activeDt);
    if(activeDt>0)this.audio.update(activeDt,this.player.health,{
      hush:this.dread.hush>0||this.dread.events.active==='deadAir',
      fire:this.ward&&!this.region.suppressed?Math.max(0,1-Math.hypot(this.player.x-106,this.player.z-8)/9):0,
      weather:this.storm.intensity,powered:this.grid.online&&blackout<.5,
      pickup:pickup==='assault'?1-.86*this.operation!.remaining/90:0
    });
  }

  // --- Core update --------------------------------------------------------------

  private update(dt: number): void {
    this.acoustic?.update(dt);
    this.session.elapsed += dt;
    if(this.blackout||!this.grid.online||this.director.encounter==='Blackout'&&this.director.weather>.5)this.report.dark+=dt;
    if(this.operation){
      this.updateDread(dt);
      const event=!this.dread.events.current&&this.transmission.update(dt,this.player.camera,this.collision);
      if(event){
        this.broadcast(event.line);
        if(event.point)this.zombies.noise(event.point,'generator',this.collision);
        if(event.cue!=='radio')this.audio.play(event.cue,{pos:event.point});
      }
      if(this.operation.zeroDead && this.operation.extraction==='approach' &&
        Math.hypot(this.player.x-this.operation.pad.x,this.player.z-this.operation.pad.z)<2.1){
        if(this.input.pressed('KeyY'))this.operation.choice='ashes';
        if(this.input.pressed('KeyU')&&this.operation.tapes.length===3)this.operation.choice='silence';
        if(this.input.pressed('KeyP'))this.operation.choice='carrier';
      }
    }
    this.updateAnomalies(dt);
    for(const [id,d] of this.doors){
      if(!d.unlocked)continue;
      const door=this.builtMap!.doorMeshes.get(id)!;
      if(!door.visible)continue;
      door.scale.y=Math.max(.001,door.scale.y-dt*3.6);
      door.position.y=d.def.h*(1-door.scale.y);
      door.visible=door.scale.y>.001;
    }
    for(const a of this.alarms){
      a.cooldown=Math.max(0,a.cooldown-dt);
      if(!this.grid.online)a.remaining=0;
      if(a.remaining>0){
        if((a.pulse-=dt)<=0){
          a.pulse=1.5;
          this.audio.play('alarm',{pos:a.button.position});
          this.zombies.noise(a.button.position,'generator',this.collision);
        }
        a.remaining=Math.max(0,a.remaining-dt);
      }
      a.button.material.color.setHex(a.remaining?0xffb03e:!this.grid.online||a.cooldown?0xaf3324:0x7affe2);
    }
    this.flowTimer += dt;
    if (this.crateTimer>0 && (this.crateTimer-=dt)<=0) this.resolveMysteryCrate();
    if (this.doubleCreditsTimer>0 && (this.doubleCreditsTimer-=dt)<=0) this.creditsMult=1;
    this.adrenalineTimer = Math.max(0,this.adrenalineTimer-dt);
    this.build.rush = Math.max(0,this.build.rush-dt);
    this.player.speedMult = (this.adrenalineTimer>0 ? 1.4 : this.perksOwned.has('marathon') ? 1.15 : 1)
      * (this.build.rush>0 ? 1+0.08*this.build.rank('adrenaline') : 1);

    if (this.input.pressed('KeyT')) this.storm.toggle();
    this.handleDebugKeys();
    if(this.phase==='playing'){this.updateRadio(dt);}
    if(!this.daily&&!this.zombies.grab.actor){
      if(this.input.pressed('KeyJ')){this.openChoice();this.workbench();return;}
      if(this.input.pressed('KeyK')){this.openChoice();if(this.dossier)this.intel();else this.fieldArchive();return;}
    }
    const pack=this.session.pack;
    if(pack){
      if(this.input.pressed('KeyI')&&!this.zombies.grab.actor){
        this.openChoice();
        this.showPack();
        return;
      }
      const before=this.player.health;
      pack.tick(dt,this.player);
      this.report.hurt(before,this.player.health);
      this.player.wounded=pack.bleeding||pack.infected;
      this.player.speedMult*=pack.speed;
      const line='[I] '+pack.used+'/'+pack.capacity+' · '+pack.condition;
      if(this.packStatus.textContent!==line){
        this.packStatus.textContent=line;
        this.packStatus.classList.toggle('hurt',pack.condition!=='STABLE');
      }
    }

    let t = performance.now();
    // Player
    const prevX=this.player.x,prevZ=this.player.z,ground=this.player.grounded;
    const grab=this.zombies.grab;
    if(grab.held && (this.input.isDown('KeyE')||this.input.pressed('KeyE')) && this.player.spendStamina(20)){
      this.zombies.shove(this.player.x,this.player.z);
      this.audio.play('melee');
      this.hud.showKillfeed('SHOVED FREE','#98e7c7');
    }
    const equipped=this.weapons.current?.def;
    this.input.updateAim(equipped?.fireMode==='melee'?undefined:equipped?.id);
    this.player.update(dt,this.input,this.collision,grab.held);
    this.audio.follow(this.player.camera);
    if(this.player.grounded){
      const stride=this.player.isSprinting?2.04:this.player.isCrouching?1.21:1.64;
      this.stepDistance+=Math.hypot(this.player.x-prevX,this.player.z-prevZ);
      if(!ground||this.stepDistance>=stride){
        const sound=!ground?'landing':this.player.isCrouching?'crouch':this.player.isSprinting?'sprint':'walk';
        this.zombies.noise(this.player.position,sound,this.collision);
        this.audio.play('footstep',{volume:!ground?1.33:this.player.isCrouching ? 0.23:this.player.isSprinting ? 0.95:.62,
          rate:!ground ? 0.72:this.player.isSprinting?1.08:1});
        if(!this.settings.reducedMotion && this.forms.disturb(this.player.position,
          this.player.isSprinting?1.28:.82,!ground?2.6:this.player.isSprinting?1.8:.85))
          this.audio.play('paper',{volume:.42,rate:1.6});
        if(this.player.isSprinting&&Math.random()<.25)this.audio.play('clothing_rustle',{volume:.35});
        this.stepDistance=ground?this.stepDistance%stride:0;
      }
    }
    if (this.debugInvuln) this.player.invulnerable = true;
    this.perf.player += performance.now() - t;
    t = performance.now();
    // Weapons
    if(this.physicalProps?.carried && this.input.mouse.left){
      // Throw the carried distraction instead of firing this frame.
      // Only consume the click when the throw actually happened.
      if (this.physicalProps.throwProp(this.player.camera)) this.input.mouse.left = false;
    }
    if(!this.input.isDown('KeyF')||this.input.pressed('KeyF'))this.draggingProp=false;
    this.physicalProps?.update(dt,{
      px:this.player.x, pz:this.player.z, py:this.player.position.y, pyaw:this.player.yaw,
      pvx:this.player.vel.x, pvz:this.player.vel.z,
      actors:this.zombies.actorPositions(),
      camera:this.player.camera,
      pulling:this.draggingProp,
      reducedMotion:this.settings.reducedMotion,
    });
    if(this.physicalProps?.moved){this.collision.reindexDynamics();this.physicalProps.moved=false;}
    if(this.propsNavDirty){
      this.navRefreshTimer-=dt;
      if(this.navRefreshTimer<=0){this.propsNavDirty=false;this.navRefreshTimer=.4;this.refreshGeometry();}
    }
    this.terminals.update(dt);
    this.updateHazards(dt);
    this.weapons.update(dt, this.input, this.player, this.collision);
    this.hud.setStamina(this.player.staminaFraction,this.player.winded);
    this.hud.setGrenades(this.player.grenades);
    this.perf.weapons += performance.now() - t;
    t = performance.now();
    // Interaction (F)
    if(!grab.held && this.input.pressed('KeyB')) this.buildDefense();
    if(this.phase!=='playing') return;
    if(grab.held){this.prying=undefined;this.hud.setPrompt(null);}
    else this.handleInteraction(dt);
    if (this.phase !== 'playing') return;
    this.defenses.update(dt,this.zombies,this.collision,this.particles,p=>this.explodeGrenade(p,true),
      this.dread.events.active==='jam',pos=>this.audio.play('radio',{pos,volume:.65}),this.waveActive||this.operation?.extraction==='assault',
      this.grid.online&&!this.outage,pos=>{
        this.audio.play('alarm',{pos});
        const dx=pos.x-this.player.x,dz=pos.z-this.player.z;
        this.hud.showKillfeed('TRIP ALARM · '+(Math.abs(dx)>Math.abs(dz)?dx>0?'EAST':'WEST':dz>0?'SOUTH':'NORTH')+' · '+Math.round(Math.hypot(dx,dz))+' M','#ffbd78');
      });
    // Floodlights expose the service yards. A warning gives a runner time
    // to reach cover before the perimeter horn attracts nearby infected.
    const exposed=this.location==='outpost'&&exposedAt(this.player.x,this.player.z);
    if(exposed&&this.waveActive){
      this.exposure+=dt;
      if(this.exposure>=3){
        this.exposure=-3;
        this.audio.play('alarm',{volume:.55});
        this.zombies.noise(this.player.position,'generator',this.collision);
        this.hud.showKillfeed('PERIMETER ALARM · GET INSIDE','#ff985f');
      }
    }else this.exposure=0;

    // Zombies
    this.zombies.update(dt, {
      allowGrab:this.player.grounded && !this.player.invulnerable && !this.player.dead,
      signal:{
        crouching:this.player.isCrouching,sprinting:this.player.isSprinting,
        moving:Math.hypot(this.player.x-prevX,this.player.z-prevZ)>.002,
        darkness:this.officeFX||exposed?0:Math.max(stormLevel(this.wave,this.session.elapsed)*(this.grid.online ? .48 : .8),
          this.blackout?.94:this.transmission.dim,this.waveActive?this.director.weather:0),
        beam:this.storm.flashlight?this.player.camera.getWorldDirection(this.beam):undefined,
      },
      playerY: this.player.position.y,
      velocity: this.player.vel,
      siege: this.waveActive && (this.director.encounter === 'Siege'||this.dread.events.active==='siege'),
      playerX: this.player.x,
      playerZ: this.player.z,
      nav: this.nav,
      collision: this.collision,
      // Furniture counts as an obstruction too: the infected attack it like
      // a barricade, so no pushed prop can permanently seal a route.
      barricadeBoxes: this.physicalProps ? [...this.barricadeBoxes, ...this.physicalProps.barricadeEntries()] : this.barricadeBoxes,
      time: this.session.elapsed,
    });
    this.hud.showGrab(grab.actor?grab.held?'held':'warning':null,grab.progress,this.player.staminaPoints);
    this.hud.setBoss(this.zombies.fight.status);
    if (this.destruction.changed) this.refreshGeometry();
    this.perf.zombies += performance.now() - t;
    t = performance.now();
    // Flow field recompute
    if (this.flowTimer >= FLOW_RECOMPUTE_INTERVAL) {
      this.flowTimer = 0;
      this.exits = 0;
      for (const [x,z] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        if (!this.collision.raycast(this.player.camera.position,{x,y:0,z},4).normal) this.exits++;
      }
      this.nav.computeFlow(this.player.x, this.player.z);
    }
    this.perf.flow += performance.now() - t;
    t = performance.now();
    // Waves
    if (this.phase !== 'playing') return;
    this.updateWaves(dt);
    this.perf.waves += performance.now() - t;
    if (this.phase !== 'playing') return;
    t = performance.now();
    // Power-ups
    this.powerups.update(dt, this.player.x, this.player.z, (kind) => this.applyPowerUp(kind));
    this.hud.setPowerUps(this.getActivePowerUps());
    // Spit projectiles
    this.updateSpit(dt);
    // Health / death
    this.hud.setHealth(this.player.health, this.player.maxHealth);
    if (this.player.health <= 0 && this.phase === 'playing') {
      this.handlePlayerDeath();
    }
    // HUD stats
    this.hud.setPoints(this.points);
    this.hud.setWeapon(this.weapons.snapshot());
    const op=this.operation;
    if(op?.extraction==='assault') this.hud.setZombiesRemaining(this.zombies.activeCount,'ON SITE');
    else if(this.waveActive) this.hud.setZombiesRemaining(this.spawnBudget+this.zombies.activeCount);
    else if(op && (op.decision || op.extraction==='approach' || (this.wave%5===0 && op.target(this.wave))))
      this.hud.setZombiesRemaining(0,'HOLD');
    else this.hud.setZombiesRemaining(Math.ceil(this.waveTimer),'NEXT IN · S');
    this.input.endFrame();
    this.audio.setMusicIntensity(op?.extraction==='assault'?1:this.waveActive?
      (exposed?.49:.14)+this.zombies.activeCount/48+this.wave/80:0);
    this.perf.other += performance.now() - t;
  }

  // --- Waves --------------------------------------------------------------------

  private syncWard(resuming=false){
    if(!this.ward)return;
    let changed=false;
    for(const gate of serviceGates){
      if(gate.id==='breach_morgue')continue;
      const box=this.collision.dynamicBox(gate.id)!;
      let closed=gate.id==='ward_fire'?!this.region.suppressed:!(this.grid.online&&this.operation!.step>=2);
      if(closed&&gate.id==='ward_lock'&&(!box.active||resuming)){
        // Hold the shutter open for occupants during an outage. A checkpoint
        // saved inside must also release the shutter before simulation starts.
        const inside=(p:THREE.Vector3)=>(Math.abs(p.x-gate.x)<2.25&&Math.abs(p.z-gate.z)<1.1)
          ||(p.x>146.32&&p.z>8&&p.z<10.52);
        if(inside(this.player.position)||this.zombies.actors.some(z=>z.active&&inside(z.pos)))closed=false;
      }
      if(box.active===closed)continue;
      this.builtMap!.panels.get(gate.id)!.visible=box.active=closed;
      changed=true;
    }
    if(changed)this.refreshGeometry();
  }

  private incidentTarget(range:number){
    const p=this.player;
    let target={x:p.x,z:p.z},best=Infinity;
    for(const c of this.sites.cases){
      if(this.nav.dist[this.nav.cellIndex(c.x,c.z)]>=65535)continue;
      const score=Math.abs(Math.hypot(c.x-p.x,c.z-p.z)-range);
      if(score<best){target=c;best=score;}
    }
    return target;
  }

  private runIncident(dt:number){
    const e=this.dread.events,id=e.active,p=this.player;
    if(!id)return;
    if(id!==this.lastIncident){
      this.lastIncident=id;
      if(id==='blackout')this.setGridLighting();
      if(id==='awakening')this.zombies.awaken(p.position);
      if(id==='migration'){
        const target=this.migration=this.incidentTarget(25);
        for(const z of this.zombies.actors)if(z.active&&z.def.id==='shambler'&&!z.mind.sight&&z.state!=='dormant')
          z.mind.remember(target.x,target.z,14);
        // Bring the next group forward without inflating the wave budget.
        const queue=this.session.queue;
        for(let i=Math.max(0,queue.length-8);i<queue.length;i++)queue[i]='shambler';
        this.spawnTimer=0;
      }
      if(id==='breach'){
        const gates=this.barricadeBoxes.filter(b=>b.alive).sort((a,b)=>
          Math.hypot(a.def.x-p.x,a.def.z-p.z)-Math.hypot(b.def.x-p.x,b.def.z-p.z)).slice(0,3);
        for(const b of gates){
          this.handleBarricadeBreak(b.id,b.def.maxHp*.55,true);
          this.zombies.noise(new THREE.Vector3(b.def.x,b.box.minY,b.def.z),'breach',this.collision);
        }
      }
      if(id==='fire'){
        if(!this.routeFire.place(this.nav,this.collision,p.position,p.yaw,(x,z)=>
          this.zombies.nearby(x,z,2)>0||this.defenses.children.some(m=>Math.hypot(m.position.x-x,m.position.z-z)<2))){
          e.clear();return;
        }
        this.refreshGeometry();
        this.audio.play('alarm',{pos:this.routeFire.position});
      }
    }
    if(id==='fire')this.routeFire.animate(this.settings.reducedMotion?0:this.session.elapsed);
    if(id==='contamination'&&Math.hypot(p.x-e.origin.x,p.z-e.origin.z)<9){
      this.contamination+=dt;
      if(this.contamination>=7&&!this.session.pack!.infected){
        this.session.pack!.infected=true;
        this.hud.showKillfeed('INFECTED · ANTIVIRAL OR TRIAGE','#ff975b');
      }
    }
    if(id==='rescue'&&this.distress&&Math.hypot(p.x-this.distress.x,p.z-this.distress.z)<4){
      this.distress=undefined;
      this.broadcast('CONTROL / No survivors on that channel. Get out!');
      this.zombies.noise(p.position,'generator',this.collision);
      this.zombies.awaken(p.position);
      this.audio.play('scream');
    }
  }

  readonly resonance=new Exposure();
  private readonly signalMind=new SignalMind();
  private readonly signalWindow=new SignalWindow();
  readonly echoes=new Echoes();
  private heardEcho=false;
  private signalLog(){
    const area=(p:{x:number;z:number})=>this.ward?mercyArea(p.z,p.x):sectorAt(p.x,p.z);
    const range=(p:{x:number;z:number})=>Math.round(Math.hypot(p.x-this.player.x,p.z-this.player.z))+' m';
    const cards:Choice[]=this.relays.map((site,i)=>({
      category:'Relay 0'+(i+1)+' · '+range(site),name:area(site),
      detail:this.resonance.decoded&(1<<i)?'Disconnected': 'Stand near the recording case. At 40% signal press F to disconnect.',
      color:'#8de6ca',pick:()=>this.intel()
    }));
    for(const e of this.echoes.entries)cards.push({
      category:'W'+e.wave+' · '+e.kills+' kills · '+range(e),name:area(e),
      detail:e.claimed?'Recovered':e===this.echoes.rising?.record?'Moving. Kill the carrier first.':
        WEAPONS[e.gun].name+' · '+e.rounds+' rounds · F to recover at the body.',
      color:'#ffbc68',pick:()=>this.intel()
    });
    const record=this.facility.source;
    if(record)cards.push({category:'Security archive · W'+record.wave,name:'Last contact · '+record.room,
      detail:'Cycle the security feeds for the final track.'+(record.frequency!==undefined?' Monitor '+record.frequency.toFixed(2)+' MHz.':''),
      color:'#8de6ca',pick:()=>this.intel()});
    if(record?.research)cards.push({category:'Missing research · '+range(record.end),name:record.room,
      detail:'Retrieve the lost copy with F for 75 XP. The original mission still applies.',color:'#ffd979',pick:()=>this.intel()});
    if(record||this.echoes.entries.length)cards.push({category:'Deployment history',name:'Erase local traces',
      detail:'Forget past deaths and salvage at this site. Current defenses stay in place.',color:'#e59579',
      pick:()=>this.panel.show('Erase local traces?','This cannot be undone.',[
        {category:'Deployment history',name:'Cancel',detail:'Keep all evidence',color:'#8de6ca',pick:()=>this.signalLog()},
        {category:'Deployment history',name:'Erase',detail:'Clear this site',color:'#e59579',pick:()=>{
          this.facility.clear();this.echoes.clear();this.stageMemory(false);this.intel();
        }}
      ],()=>this.signalLog())});
    const tip=this.ward?'Crouch at a powered lift to reverse it.':'Open service latches from outside.';
    this.panel.show('Lost transmissions','SIGNAL '+Math.floor(this.resonance.level)+'% · Antiviral −35 · Powered safe rooms drain signal · At 60% '+tip,cards,()=>this.intel());
  }
  private relays:{x:number;z:number}[]=[];
  private get linked(){return !!this.operation&&!this.daily;}
  private get relayIndex(){
    const p=this.player;
    return this.relays.findIndex(({x,z},i)=>!(this.resonance.decoded&(1<<i))&&
      Math.hypot(p.x-x,p.z-z,p.position.y-floorAt(x,z))<4&&
      this.collision.clearSegment(p.x,p.position.y+1.4,p.z,x-p.x,floorAt(x,z)-p.position.y,z-p.z));
  }

  readonly facility:FacilityMemory;
  private readonly traces=new MemoryScene();

  private memoryRoom(){
    const {x,z}=this.player;
    return this.ward?mercyArea(z,x):sectorAt(x,z);
  }

  private memoryTick(seconds:number,safe:boolean,protectedArea:boolean):Tick{
    const p=this.player,r=this.portableRadio;
    return {seconds,safe,protected:protectedArea,x:p.x,z:p.z,hp:p.health,yaw:p.yaw,
      wave:this.wave,room:this.memoryRoom(),inCombat:this.session.elapsed-this.lastKillAt<4,
      infected:!seconds||this.facility.sampling?this.zombies.actorPositions():[],
      receiver:r.raised&&r.on&&r.battery>0&&r.volume>0?r.tuned:undefined};
  }

  private syncMemoryGun(){
    const entry=this.echoes.entries.find(e=>e.attempt===this.facility.source?.run);
    this.traces.gun.visible=!!entry&&!entry.claimed&&entry!==this.echoes.rising?.record;
  }

  private stageMemory(fresh:boolean){
    const scene=this.facility.scene();
    this.traces.stage(scene);
    // Rerolled crates and restored doors can occupy yesterday's drop.
    for(const prop of [this.traces.gun,this.traces.research]){
      if(!scene)break;
      const p=prop.position,y=floorAt(p.x,p.z);
      const free=this.collision.resolve(p.x,y+.03,p.z,.22,.45,p.x,p.z);
      p.set(free.x,p.y-y+floorAt(free.x,free.z),free.z);
    }
    this.syncMemoryGun();
    this.monitors.setTrace(scene?.record);
    if(!scene||!fresh)return;
    for(const plank of scene.record.boards){
      const b=this.barricades.get(plank.id);
      if(!b?.alive)continue;
      // Restored wood still costs salvage to reinforce. A failed run can
      // only weather the last three maintained openings, never stack damage.
      if(this.echoes.entries[0]?.boards.includes(b.id))continue;
      b.hp=Math.ceil(b.def.maxHp*(.75+plank.remaining*.25));
      this.showBoards(b);
    }
  }

  private updateMemory(dt:number,safe:boolean,protectedArea:boolean){
    const event=this.facility.tick(this.memoryTick(dt,safe,protectedArea));
    this.traces.emergency.visible=this.facility.emergency&&!this.grid.online;
    if(!event)return;
    if(event.kind==='investigate'){
      if(!this.zombies.investigateHold(event.at.x,event.at.z,event.limit,event.seconds))
        this.facility.deferInvestigation();
    }else if(event.kind==='gunshot'){
      const {x,z}=event.at,id=event.weapon;
      if(!Object.hasOwn(WEAPONS,id))return;
      const pos=new THREE.Vector3(x,floorAt(x,z)+1,z);
      this.audio.play(id==='hammer'||id==='viper'?id:WEAPONS[id].soundId,
        {pos,volume:.55,blocked:this.soundOccluded(pos)});
      if(this.settings.captions)this.caption('ECHO / '+WEAPONS[id].name,pos,1);
    }else if(event.distorted){
      this.radioLine=event.text;this.radioLineTime=6;
      this.audio.play('radio_static',{bus:'radio',volume:.38*this.portableRadio.volume});
    }else this.broadcast(event.text);
  }

  private lostGun(){
    return this.weapons.current?.def.magSize?this.weapons.current:this.weapons.ownedWeapons.find(w=>w.def.magSize);
  }

  private rememberDeath(){
    const gun=this.lostGun();

    if(!gun)return;
    const p=this.player;
    const evidence=this.physicalProps?.evidenceNear(p.x,p.z).map(e=>({dx:e.x-p.x,dz:e.z-p.z}))??[];
    this.echoes.record({attempt:this.attempt,x:p.x,z:p.z,yaw:p.yaw,wave:this.wave,kills:this.kills,
      rounds:gun.mag+gun.reserve,gun:gun.def.id,attachment:gun.attachment,claimed:false,turned:false,
      evidence,
      boards:this.barricadeBoxes.filter(b=>b.alive&&b.maxHp>b.def.maxHp&&(b.hp===b.maxHp||this.facility.maintained(b.id))).map(b=>b.id)});
  }

  private tryReturn(hp:number,speed:number){
    const p=this.player;
    if(this.echoes.rising||this.session.boss||this.migration||this.operation?.extraction!=='none')return false;
    for(const e of this.echoes.entries){
      if(e.claimed||e.turned||this.echoes.checked.has(e))continue;
      const d=Math.hypot(e.x-p.x,e.z-p.z),y=floorAt(e.x,e.z);
      if(d<4||d>11||Math.abs(y-p.position.y)>1||this.nav.blocked[this.nav.cellIndex(e.x,e.z)]||
        !this.collision.clearSegment(p.x,p.position.y+1.4,p.z,e.x-p.x,y-p.position.y-.6,e.z-p.z))continue;
      // One roll per body per deployment. Camping nearby must not guarantee a rise.
      this.echoes.checked.add(e);
      if(this.resonance.draw()>.38+this.resonance.level*.003)return false;
      const actor=this.zombies.spawn('shambler',e.x,e.z,hp,speed);
      if(!actor)return false;
      this.zombies.layDormant(actor,e.yaw);
      actor.mind.remember(p.x,p.z,12);
      actor.state='rising';
      actor.stateTimer=0;
      this.echoes.rise(e,actor.id,actor.parts.root);
      this.syncMemoryGun();
      this.broadcast('RESPONSE / That is my pack. Why is it moving?');
      return true;
    }
    return false;
  }

  private get signalClear(){
    const op=this.operation;
    return !!op&&!op.decision&&op.extraction==='none'&&!this.session.boss&&
      !this.dread.events.current&&!this.anomalyFx.active&&this.dread.hush<=0&&
      this.player.health>=45&&this.dread.stress<.58&&this.session.elapsed-this.lastKillAt>3;
  }

  private updateSignal(dt:number,safe:boolean,quiet:boolean){
    const allowed=quiet&&this.signalClear;
    this.signalWindow.update(dt,this.player.camera,this.resonance.level,allowed);
    const s=this.resonance,p=this.player,op=this.operation!;
    const active=this.waveActive&&op.extraction==='none'&&!op.decision&&!this.session.boss;
    const near=this.relayIndex;
    const event=s.update(dt,near,(!this.grid.online||this.blackout)&&!this.storm.flashlight,
      safe&&this.grid.online&&!this.blackout&&near<0,active,this.zombies.nearby(p.x,p.z,5),allowed&&op.messageTime<=0&&this.radioLineTime<=0);
    if(!active||this.dread.events.current||this.dread.hush>0||this.migration)return;
    if(this.spawnBudget>0&&s.due(dt)){
      const gates=this.barricadeBoxes.filter(b=>b.alive).map(b=>b.def);
      const site=this.relays[Math.floor(s.draw()*this.relays.length)];
      const group=coordinate(this.zombies.actors,gates,site,s.draw);
      if(group?.pattern==='imitate'){
        this.audio.play('radio',{pos:group.source,volume:.52,rate:.65});
        if(op.messageTime<=0)this.broadcast(this.ward?'WARD C / Visiting hours. Visiting hours. Visiting—':'SENTRY / Present your pass. Present your face.');
      }
    }
    if(op.messageTime>0)return;
    const last=this.echoes.entries[0];
    if(last&&!this.heardEcho&&Math.hypot(last.x-p.x,last.z-p.z)<12){
      this.heardEcho=true;
      this.broadcast('RECOVERED / Wave '+last.wave+'. '+last.kills+' confirmed. I can hear myself breathing in the bag.');
      return;
    }
    if(!event)return;
    const cue=this.signalMind.next(s.level);
    const record=this.facility.source;
    if(cue==='voice'){
      this.broadcast(this.signalMind.line(record,this.report.decisions,this.memoryRoom()));
      return;
    }
    if(cue==='movement'&&!this.settings.reducedMotion){
      this.signalWindow.show(this.map.walls,this.collision,p.camera,this.ward,20,false);
    }
    if(cue==='window'||cue==='loop'){
      if(this.signalWindow.show(this.map.walls,this.collision,p.camera,this.ward,s.level,this.settings.reducedMotion))return;
      if(cue==='loop'){
        this.broadcast('ECHO / '+this.memoryRoom()+'. Third pass. You have not left the room yet.');
        return;
      }
    }
    if(cue==='sighting'){
      if(this.settings.reducedMotion)this.broadcast(this.signalMind.line(record,this.report.decisions,this.memoryRoom()));
      else this.transmission.apparition();
      return;
    }
    if(cue==='gaze'){
      const focus=record?.end??this.relays.find((_,i)=>!(s.decoded&(1<<i)))??op.pad;
      if(faceSignal(this.zombies.actors,focus,p.position))return;
    }
    if(cue==='gun'){
      const id=this.signalMind.weapon(record);
      const room=this.memoryRoom();
      const source=[...this.relays,...op.tasks].find(({x,z})=>{
        const distance=Math.hypot(x-p.x,z-p.z);
        return distance>=9&&distance<=27&&(this.ward?mercyArea(z,x):sectorAt(x,z))!==room;
      });
      if(source&&id&&Object.hasOwn(WEAPONS,id)&&WEAPONS[id].magSize){
        const {x,z}=source,pos=new THREE.Vector3(x,floorAt(x,z)+1.3,z);
        this.audio.play(id==='hammer'||id==='viper'?id:WEAPONS[id].soundId,
          {pos,volume:.55,blocked:this.soundOccluded(pos)});
        if(this.settings.captions)this.caption('DISTANT '+WEAPONS[id].name,pos,1);
        return;
      }
    }
    if(cue==='static'){
      this.audio.play('radio',{volume:.36,rate:.7});
      if(this.settings.captions)this.hud.caption('RADIO STATIC',1,0);
      return;
    }
    const pos=p.position.clone().add(new THREE.Vector3(Math.sin(p.yaw)*6,0,Math.cos(p.yaw)*6));
    this.audio.play('footstep',{pos,volume:.85,rate:.73});
    if(this.settings.captions)this.caption('FOOTSTEPS',pos,1);
  }

  private updateDread(dt:number){
    const op=this.operation!,p=this.player;
    this.syncWard();
    const hazard=this.ward&&this.region.air(dt,p.z,this.grid.online);
    const pack=this.session.pack!;
    if(hazard&&this.region.dose>=14&&!pack.infected){
      pack.infected=true;
      this.hud.showKillfeed('AIRBORNE INFECTION · ANTIVIRAL OR TRIAGE','#fbb389');
    }
    const safe=this.ward?Math.hypot(p.x-mercyMed.x,p.z-mercyMed.z)<2.4:!!safeRoomAt(p.x,p.z);
    const situation=this.situation();
    const protectedArea=safe||!!this.session.boss||op.extraction!=='none'||op.decision||this.wave===0;
    const beat=this.dread.update(dt,{...situation,dark:!this.grid.online||this.blackout,
      weather:this.storm.intensity,hazard,reinforce:this.spawnBudget>0&&this.waveActive,
      protected:protectedArea});
    if(this.waveActive&&op.extraction==='none'){
      const event=this.dread.events.update(dt,{...situation,stress:this.dread.stress,camp:this.director.camp,looping:this.director.looping,
        wave:this.wave,daily:!!this.daily,exterior:this.barricadeBoxes.filter(b=>b.alive).length>=2,
        offline:this.blackout,sleepers:this.zombies.senses().sleeping>0,
        protected:protectedArea||this.dread.hush>0,
        recovering:!!beat||this.transmission.dim>0||this.director.weather>0||this.director.phase==='recovery'||this.director.phase==='quiet',
        reinforce:this.spawnBudget>=3,sentry:this.defenses.hasSentry,
        boards:this.director.encounter!=='Siege'&&this.barricadeBoxes.some(b=>b.alive&&Math.hypot(b.def.x-p.x,b.def.z-p.z)<16)});
      if(event==='warning'){
        this.audio.play('alarm',{volume:.55});
        if(this.dread.events.current==='rescue'){
          this.distress=this.incidentTarget(16);
          this.broadcast('UNKNOWN / Help me. Follow the distress marker [?].');
        }
      }
      this.runIncident(dt);
      if(event==='evaded')this.hud.showKillfeed('SIGNAL LOST · TRANSMITTER SILENT','#95e4ce');
      if(event==='ping'){
        this.audio.play('radio');
        this.zombies.noise(p.position,'generator',this.collision);
      }
      this.displayIncident();
    }
    const quiet=this.waveActive&&this.wave>=3&&!protectedArea&&!beat&&!this.dread.events.current&&
      this.dread.hush<=0&&this.dread.stress<.58&&!this.transmission.figure.root.visible&&
      this.transmission.dim<=0&&p.health>=40&&!hazard&&!this.migration;
    if(this.linked){
      this.updateSignal(dt,safe,quiet);
      this.updateMemory(dt,safe,protectedArea||!!beat||!!this.dread.events.current||
        this.dread.hush>0||op.messageTime>0||this.dread.stress>.65||!!this.anomalyFx.active);
    }
    this.haunting.update(dt,p.camera,this.collision,this.barricadeBoxes,quiet&&!this.signalWindow.visible,()=>{
      for(const {unlocked,def:{x,z}} of this.doors.values()){
        if(!unlocked&&Math.hypot(x-p.x,z-p.z)<13&&this.zombies.nearby(x,z,4))
          return new THREE.Vector3(x,floorAt(x,z)+1.3,z);
      }
    },(cue,pos)=>{
      this.audio.play(cue,{ambient:true,pos,volume:cue==='footstep'?.65:.9});
      if(this.settings.captions)this.caption(cue==='footstep'?'FOOTSTEPS':cue==='door_pound'?'POUNDING':'DISTANT FIRE',pos,1);
    });
    this.report.stress=Math.max(this.report.stress,this.dread.stress);
    this.director.stress=this.dread.stress;
    this.director.hush=this.dread.hush>0;
    if(!beat)return;
    if(beat==='blackout'){
      this.grid.online=false;
      this.setGridLighting();
      this.audio.play('grid_off');
      this.broadcast('CONTROL / Feeder cut. Reset at triage or the generator.');
    }else if(beat==='radio'){
      if(this.session.random.events()<.45)this.transmission.apparition();
      else this.broadcast(this.ward?'NURSE / Bed three is empty. Stop counting the breaths.':'PILOT / I can see your flashlight from under the concrete.');
    }else if(beat==='ambush'){
      // Use the remaining budget and the normal occlusion/distance checks.
      if(this.zombies.activeCount<this.director.cap&&this.spawnNextZombie(true))this.spawnTimer=this.director.interval;
      else this.zombies.noise(p.position,'generator',this.collision);
    }else if(beat!=='silence'){
      const point=p.position.clone().add(new THREE.Vector3(Math.sin(p.yaw)*9,1,Math.cos(p.yaw)*9));
      this.audio.play(beat==='alarm'?'alarm':'scream',{pos:point,blocked:this.soundOccluded(point)});
      if(beat==='alarm')this.zombies.noise(point,'generator',this.collision);
      this.hud.showKillfeed(beat==='alarm'?'[Distant alarm]':'[A scream behind you]','#c9bfab');
    }
  }

  private anomalyHost(): AnomalyHost {
    return {
      play: (cue, pos, opts) => this.audio.play(cue, pos ? { pos, ...opts } : opts),
      caption: (text, priority) => { if (this.settings.captions) this.hud.caption(text, priority ?? 1, 0); },
      clearSegment: (x, y, z, dx, dy, dz) => this.collision.clearSegment(x, y, z, dx, dy, dz),
      camera: () => ({ x: this.player.camera.position.x, y: this.player.camera.position.y, z: this.player.camera.position.z, yaw: this.player.yaw }),
      player: () => ({ x: this.player.x, z: this.player.z, health: this.player.health, yaw: this.player.yaw }),
      stats: () => ({ kills: this.kills, wave: this.wave, weapon: this.weapons.current?.def.name ?? 'M9', deaths: this.deathsThisSession + this.echoes.entries.length, lastDeathAt: this.lastDeathAt }),
      lockedDoor: () => {
        let best: { x: number; z: number; y: number; mesh?: THREE.Object3D } | undefined;
        let bestDist = 14;
        for (const [id, d] of this.doors) {
          if (d.unlocked) continue;
          const dist = Math.hypot(d.def.x - this.player.x, d.def.z - this.player.z);
          if (dist < bestDist) { bestDist = dist; best = { x: d.def.x, z: d.def.z, y: floorAt(d.def.x, d.def.z) + 1.3, mesh: this.builtMap?.doorMeshes.get(id) }; }
        }
        return best;
      },
      reducedMotion: () => this.settings.reducedMotion,
      reducedFlashes: () => this.settings.reducedFlashes,
    };
  }

  /** Drive the Anomaly System: quiet-period triggers, never during protection. */
  private updateAnomalies(dt: number): void {
    if (this.phase !== 'playing' || this.wave === 0) return;
    const ready=this.anomalies.tick(dt);
    const protectedArea = !!this.session.boss || (this.operation?.extraction !== 'none' && !!this.operation) || this.dread.stress > 0.62;
    if (this.anomalyFx.active) {
      const host=this.anomalyHost();
      if (protectedArea) { this.anomalyFx.stop(); this.anomalies.abort(); return; }
      if (this.anomalyFx.update(dt, host) !== 'active') this.anomalies.finish();
      return;
    }
    if (!ready || protectedArea || (this.officeFX && this.waveActive) || this.dread.events.current || this.transmission.figure.root.visible ||
        (this.anomalyTimer -= dt) > 0) return;
    const host=this.anomalyHost();
    this.anomalyTimer = 6;
    const visibleFor = (def: AnomalyDef) => {
      const p = this.player.camera.position;
      const dx = def.anchor.x - p.x, dy = floorAt(def.anchor.x,def.anchor.z)+1.6 - p.y, dz = def.anchor.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.5 || dist > 45) return false;
      const facing = -Math.sin(this.player.yaw) * dx - Math.cos(this.player.yaw) * dz;
      return facing > dist * 0.3 && this.collision.clearSegment(p.x, p.y, p.z, dx, dy, dz);
    };
    const ctx: AnomalyContext = {
      location: this.location, chapter: chapter(this.wave)+1, wave: this.wave,
      exposure: this.resonance.level, stress: this.dread.stress, health: this.player.health,
      waveActive: this.waveActive, power: this.grid.online, dark: this.blackout || !this.grid.online,
      safeRoom: this.ward?Math.hypot(this.player.x-mercyMed.x,this.player.z-mercyMed.z)<2.4:!this.officeFX&&!!safeRoomAt(this.player.x, this.player.z),
      recentCombat: this.session.elapsed - this.lastKillAt,
      deaths: this.deathsThisSession + this.echoes.entries.length,
      elapsed: this.session.elapsed, daily: !!this.daily, campaign: !!this.operation,
      inView: false, reducedMotion: this.settings.reducedMotion, reducedFlashes: this.settings.reducedFlashes,
    };
    const def = this.anomalies.tryTrigger(ctx, visibleFor, candidate=>{
      if(candidate.id==='knock')return !!host.lockedDoor();
      if(candidate.id==='wrong-time')return this.lastDeathAt>0;
      if(['helicopter','intercom','return-signal','last-shift'].includes(candidate.id))return true;
      const {x,z}=candidate.anchor;
      const dist=Math.hypot(this.player.x-x,this.player.z-z);
      return dist>=2&&dist<=(candidate.needsHidden?11:20)&&
        this.collision.clearSegment(this.player.x,this.player.position.y+1.5,this.player.z,
          x-this.player.x,floorAt(x,z)-this.player.position.y,z-this.player.z);
    });
    if (def) {
      this.anomalies.setArchive(this.anomalyArchive.discoveredIds);
      this.anomalyArchive.record(def, ctx.exposure);
      this.anomalyFx.start(def, host);
    }
  }

  private situation(): Situation {
    let ammo = 0;
    for (const w of this.weapons.ownedWeapons)
      if (w.def.magSize) ammo += (w.mag + w.reserve)/w.def.magSize;
    return { x:this.player.x,z:this.player.z,health:this.player.health/this.player.maxHealth,
      ammo, kills:this.kills, nearby:this.zombies.nearby(this.player.x,this.player.z,9), exits:this.exits };
  }

  /** Shared acoustic propagation: cached room/door paths used by both
   *  the player's audio resolver and infected hearing. */
  private initAcoustics(){
    const doorsProvider=():AcousticDoor[]=>{
      const out:AcousticDoor[]=[];
      for(const d of this.doors.values()){
        out.push({x:d.def.x,y:floorAt(d.def.x,d.def.z)+1.2,z:d.def.z,open:d.unlocked,reinforced:d.def.style==='blast'||d.def.style==='bulkhead'||d.def.style==='shutter'});
      }
      if(this.officeFX)for(const w of office.walls){
        if(w.breach?.startsWith('glass_')&&this.collision.dynamicBox(w.breach)?.active===false)
          out.push({x:w.x,y:1.2,z:w.z,open:true,reinforced:false,glassBroken:true});
      }
      return out;
    };
    this.acoustic=new AcousticSystem(
      (x,y,z,dx,dy,dz)=>this.collision.clearSegment(x,y,z,dx,dy,dz),
      doorsProvider);
    const machinery=this.terminalDefs.find(d=>d.kind==='machinery');
    this.zombies.acousticResolver=(source:{x:number;y:number;z:number},listener:{x:number;y:number;z:number})=>
      this.acoustic?.hearingFactor(source,listener)??1;
    this.zombies.noiseMask=(x,z)=>machinery && this.terminals.state(machinery.id).on ?
      maskingFactor(Math.max(0,10-Math.hypot(x-machinery.x,z-machinery.z))*.025) : 1;
    this.audio.setAcousticResolver(pos=>{
      if(!this.acoustic)return undefined;
      const cam=this.player.camera.position;
      const p=this.acoustic.path({x:cam.x,y:cam.y,z:cam.z},{x:pos.x,y:pos.y,z:pos.z});
      return {attenuation:p.attenuation,muffle:p.muffle};
    });
    if(!this.radioModel){
      this.radioModel=new RadioModel();
      // Belted on the left hip, pushed low and left so only the top
      // edge of the housing clips the frame; the antenna stays visible.
      this.radioModel.position.set(-0.34,-0.45,-0.44);
      this.radioModel.rotation.set(0.1,-0.25,0.15);
      this.player.camera.add(this.radioModel);
      this.weapons.setRadioModel(this.radioModel);
    }
    this.audio.setRadioVolume(this.settings.radioVolume);
    this.audio.setReducedDynamicRange(this.settings.reducedDynamicRange);
  }

  /** V5.5 portable radio: raise/lower, tune, power, speaker, volume and
   *  the seeded frequency network. Transmissions are captioned (subtitles)
   *  and logged through the campaign Radio so they stay accessible. */
  private updateRadio(dt:number){
    const r=this.portableRadio;
    this.radioLineTime-=dt;
    const choosingEnding=this.operation?.zeroDead&&this.operation.extraction==='approach'&&
      Math.hypot(this.player.x-this.operation.pad.x,this.player.z-this.operation.pad.z)<2.1;
    if(this.input.pressed(this.settings.radioKey)&&!(choosingEnding&&['KeyU','KeyY'].includes(this.settings.radioKey))){
      r.toggleRaise();
      if(r.raised) this.weapons.cancelReload();
      if(r.raised&&!r.on)r.setOn(r.battery>0);
      this.audio.play(r.raised?(r.on?'radio_on':'radio_off'):'radio_off',{bus:'radio',volume:.5});
      this.refreshRadioHud();
    }
    this.weapons.radioRaised=r.raised;
    if(r.raised){
      const step=Number(this.input.pressed('Period'))-Number(this.input.pressed('Comma'));
      const hold=Number(this.input.isDown('Period'))-Number(this.input.isDown('Comma'));
      if(step || (hold&&(this.tuningDelay-=dt)<=0)){
        r.tune(step?step*TUNE_STEP:hold*.1);
        this.tuningDelay=step?.28:.055;
        this.radioLineTime=0;
        if(step)this.audio.play('radio_tune',{bus:'radio',volume:.4});
      }
      if(this.input.pressed('Equal')){r.setVolume(r.volume+.1);this.audio.play('radio_on',{bus:'radio',volume:.3});}
      if(this.input.justPressed.delete('Minus')){r.setVolume(r.volume-.1);this.audio.play('radio_off',{bus:'radio',volume:.3});}
      if(this.input.justPressed.delete('KeyV')){r.toggleSpeaker();this.audio.play(r.speaker?'radio_on':'radio_off',{bus:'radio',volume:.3});}
      if(this.input.pressed('KeyO')){
        r.setOn(!r.on);
        this.audio.play(r.on?'radio_on':'radio_off',{bus:'radio',volume:.5});
      }
      if(this.input.pressed('BracketLeft')){
        this.radioLine=r.savePreset()?'PRESET SAVED':'PRESETS FULL';
        this.radioLineTime=2;
      }
      if(this.input.pressed('BracketRight')){
        this.radioLine=r.recall()?'PRESET RECALL':'NO PRESETS';
        this.radioLineTime=1;
      }
    }
    if(r.raised&&r.on)r.update(dt,{
      location:this.location,
      power:this.grid.online,
      exposure:this.resonance.level,
      allowImitation:this.linked&&this.signalClear&&this.operation!.messageTime<=0,
      anomalyActive:!!this.anomalyFx.active,
      deadSurvivors:this.echoes.entries.map(e=>'SURVIVOR W'+e.wave+' / '+e.gun),
      previousDeath:this.echoes.entries[0]?{x:this.echoes.entries[0].x,z:this.echoes.entries[0].z}:undefined,
      draw:this.session.random.radio,
      onTransmission:(speaker,text,priority)=>{
        this.radioLine=text;this.radioLineTime=Math.max(5,text.length/12);
        this.radio.say(speaker,text,priority);
        if(this.settings.captions)this.hud.caption(text,priority,0);
        this.audio.play('radio_speaker',{bus:'radio',volume:r.volume,rate:r.speaker?.87:1});
      },
    });
    // External speaker is a real sound source: infected hear it.
    if(r.raised&&r.on&&r.speaker&&r.volume>.001){
      if((this.radioSpeakerTimer-=dt)<=0){
        this.radioSpeakerTimer=2.4;
        this.zombies.noise(this.player.camera.position,'radio',this.collision);
      }
    }
    // Audible static when tuned between stations or losing signal.
    if(r.raised&&r.on&&r.staticLevel>.4){
      if((this.radioStaticTimer-=dt)<=0){
        this.radioStaticTimer=.45;
        this.audio.play('radio_static',{bus:'radio',volume:.22*r.staticLevel*r.volume});
      }
    }
    // Animate the physical receiver. When raised on a firearm the
    // support hand grabs it (WeaponSystem parents it under the palm);
    // otherwise it swings up from the left hip to a reach pose.
    if(this.radioModel&&!this.weapons.radioHeld){
      const target=r.raised?this.radioHip.set(-.22,-.24,-.36):this.radioHip.set(-.34,-.45,-.44);
      this.radioModel.position.lerp(target,Math.min(1,dt*10));
      this.radioModel.rotation.set(
        THREE.MathUtils.lerp(this.radioModel.rotation.x,r.raised?0.12:0.1,Math.min(1,dt*10)),
        THREE.MathUtils.lerp(this.radioModel.rotation.y,r.raised?-0.15:-0.25,Math.min(1,dt*10)),
        THREE.MathUtils.lerp(this.radioModel.rotation.z,r.raised?-0.05:0.15,Math.min(1,dt*10)));
      this.radioModel.visible=true;
    }
    this.radioModel?.setDisplay(r.tuned,r.raised&&r.on?1-r.staticLevel:0,r.battery,this.session.elapsed);
    this.refreshRadioHud();
  }
  private refreshRadioHud(){
    const r=this.portableRadio;
    if(!r.raised){this.hud.setRadio(null);return;}
    const station=r.station();
    const state=r.battery<=0?'NO POWER':!r.on?'OFF':r.speaker?'SPKR':'EAR';
    const label=r.on&&r.staticLevel<.66?station?.name:'';
    this.hud.setRadio((label||'SCAN')+'  '+r.tuned.toFixed(2)+' MHz  '+state+
      '  BAT '+Math.ceil(r.battery)+'%  VOL '+Math.round(r.volume*100)+'%'+
      (this.radioLineTime>0?'\n'+this.radioLine:'\n, . TUNE    [ SAVE    ] RECALL    V SPKR    O POWER'));
  }
  private broadcast(message:string){
    if(!this.operation)return;
    this.operation.message=message;
    this.operation.messageTime=8;
    const prefix = message.split(' / ')[0];
    const speaker: Speaker = prefix==='COMMAND' ? 'command' : prefix==='MERCER' ? 'mercer' : 'echo';
    this.radio.say(speaker, message, prefix==='COMMAND' ? 2 : 1);
    this.audio.play('radio');
  }

  private updateOperation(op:Operation,dt:number):boolean {
    op.messageTime-=dt;
    const target=op.target(this.wave);
    const distance=target ? Math.hypot(this.player.x-target.x,this.player.z-target.z) : Infinity;
    this.markers.track(target);
    let line=target ? target.label+' · '+Math.ceil(distance)+' m  [M]' :
      this.wave>=26 && !op.zeroDead ? 'Destroy Patient Zero · wave 30' :
      'Secure sector through wave '+(Math.max(1,Math.ceil(this.wave/5))*5);
    let hold=false;
    if (op.extraction==='assault') {
      const inside=distance<=3;
      if (inside) op.remaining=Math.max(0,op.remaining-dt);
      line=(inside?'DEFEND HELIPAD':'RETURN TO HELIPAD · PAUSED')+' / '+Math.ceil(op.remaining)+'s';
      if (op.remaining<=0) { this.gameOver(true); return true; }
      const stage=op.remaining>60?1:op.remaining>30?2:3;
      line+=' · '+['','CONVERGENCE','FLANKS','FINAL HORDE'][stage];
      this.director.update(dt,this.situation());
      this.director.pincer=stage>=2;
      if(this.assaultStage!==stage){
        this.assaultStage=stage;
        this.approaches.reset();
        if(stage>=2){
          this.defenses.wear(op.pad.x,op.pad.z,14);
          this.hud.showKillfeed(stage===2?'FLANKS OPEN · DEFENSES DAMAGED':'HELICOPTER INBOUND · FINAL HORDE','#ffae67');
          this.audio.play(stage===3?'inbound':'alarm');
        }
        this.zombies.rally(new THREE.Vector3(op.pad.x,floorAt(op.pad.x,op.pad.z),op.pad.z));
      }
      this.spawnTimer-=dt;
      if (this.spawnTimer<=0 && this.zombies.activeCount<Math.min(84,16+this.wave+stage*12)) {
        const site=this.approaches.pick(this.player.camera,this.nav,this.zombies,this.director,
          this.ward?mercy.spawns:undefined,this.ward?this.collision:undefined);
        if (site) this.zombies.spawn('shambler',site.x,site.z,(1+this.wave*0.025)*this.session.rules.hp,1.35*this.session.rules.speed)?.mind.remember(op.pad.x,op.pad.z,90);
        this.spawnTimer=site ? [0,.52,.34,.19][stage] : 0.2;
      }
      hold=true;
    } else if (op.extraction==='approach') {
      line='Call pickup · '+line;
      if(op.zeroDead && distance<2.1)line='[P] Keep sample · [Y] Burn'+
        (op.tapes.length===3?' · [U] Countertone':' · Countertone '+op.tapes.length+'/3');
      hold=true;
    } else if (!this.waveActive && this.wave>0 && this.wave%5===0) {
      if (target) {
        line='Phase blocked · '+line;
        hold=true;
      } else if (op.decision) {
        line='[X] Extract · 90s   [N] Continue · ×'+(op.multiplier+0.25);
        if (this.input.pressed('KeyX')) {this.report.decisions.push('W'+this.wave+' extract');this.facility.abandoned();op.choose(true);this.saveCheckpoint();}
        else if (this.input.pressed('KeyN')) {this.report.decisions.push('W'+this.wave+' stay');this.facility.abandoned(op.pad);op.choose(false);this.saveCheckpoint();}
        hold=true;
      }
    }
    const section=chapter(this.wave);
    const cache=this.cachePoint;
    if(cache&&op.extraction==='none')line+='\n[A] Emergency cache · '+Math.ceil(Math.hypot(cache.x-this.player.x,cache.z-this.player.z))+' m';
    if(this.linked){
      const s=this.resonance;
      const lost=this.facility.source;
      if(lost?.research&&op.extraction==='none')line+='\nLost '+(this.ward?'archive':'data')+' · '+lost.room+' · '+
        Math.ceil(Math.hypot(lost.end.x-this.player.x,lost.end.z-this.player.z))+' m';
      line+='\nSIGNAL '+Math.floor(s.level)+'% · RELAYS '+s.count+'/3'+
        (this.relayIndex>=0?(s.level>=40?' · [F] DECODE':' · TUNING TO 40%'):'');
    }
    const readout=(this.plus?'NG+ · ':'')+'CH '+(section+1)+' / '+this.story[section][0].toUpperCase()+'\n'+line+'\n'+this.missionXP+' XP pending · ×'+op.multiplier+' · REC '+op.tapes.length+'/3'+
      (this.ward&&this.region.dose>0?'\nSURGERY AIR · '+Math.ceil(this.region.dose/14*100)+'% · FAN CONTROL IN WARD C':'')+
      (op.messageTime>0?'\n'+op.message:this.dossier&&!this.waveActive?'\n[J] Workbench · [K] '+this.orderText():'');
    if (this.missionHud.textContent!==readout) this.missionHud.textContent=readout;
    return hold;
  }

  private safeRoomFlag = false;
  private radio = new Radio();
  private horror = new HorrorDirector();
  private horrorTimer = 0;
  private updateWaves(dt: number): void {
    // Safe rooms: no spawning, no wave start, checkpoint on entry.
    const room = this.ward ? (Math.hypot(this.player.x-mercyMed.x,this.player.z-mercyMed.z)<2.4?{name:'Ward C triage'}:undefined)
      : !this.officeFX && safeRoomAt(this.player.x, this.player.z);
    if (room && !this.waveActive && (!this.operation || (!this.operation.decision && this.operation.extraction==='none'))) {
      if (!this.safeRoomFlag) {
        this.safeRoomFlag = true;
        this.saveCheckpoint();
        this.hud.showKillfeed('SAFE ROOM · '+room.name.toUpperCase(),'#95e4ce');
      }
      if(this.linked){
        const s=this.resonance;
        const hint=this.relayIndex>=0?s.level>=40?'[F] DECODE':'TUNING TO 40%':this.grid.online&&!this.blackout?'RECOVERING':'NO POWER';
        const text=room.name+' · SIGNAL '+Math.floor(s.level)+'% · '+hint+'\nLeave to start the next wave · [K] Intel';
        if(this.missionHud.textContent!==text)this.missionHud.textContent=text;
      }
      return;
    }
    this.safeRoomFlag = false;
    if (this.operation && this.updateOperation(this.operation,dt)) return;
    if (!this.waveActive) {
      if(this.wave>0 && this.input.pressed('KeyN')) this.waveTimer=0;
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) this.startWave();
      return;
    }
    this.director.update(dt,this.situation());
    const cap = this.director.cap;
    // A quiet last group or a full, stalled wave cannot hold the run hostage.
    if(this.spawnBudget===0 || (cap>0 && this.zombies.activeCount>=cap)){
      this.session.rallyTimer+=dt;
      if(this.session.rallyTimer>=7){
        const senses=this.zombies.senses();
        if(!senses.hunting && (senses.sleeping+senses.idle>0 || this.session.rallyTimer>=18)){
          this.zombies.rally(this.player.position);
          this.audio.play('objective');
        this.audio.play('radio');
          this.hud.showKillfeed('RADIO PING · INFECTED DRAWN TO SIGNAL','#ecbd75');
          this.session.rallyTimer=0;
        }else if(senses.hunting)this.session.rallyTimer=0;
      }
    }else this.session.rallyTimer=0;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.spawnBudget > 0 && this.zombies.activeCount < cap) {
      const exposed=this.location==='outpost'&&exposedAt(this.player.x,this.player.z);
      this.spawnTimer = this.spawnNextZombie() ? this.director.interval*(exposed?.72:1) : 0.25;
    }
    if (this.spawnBudget === 0 && this.zombies.activeCount === 0) {
      this.waveActive = false;
      this.dread.events.clear();
      this.displayIncident();
      this.transmission.reset();
      this.waveTimer = this.session.rules.rest;
      this.audio.play('wave_end');
      const xp=this.career.bank(Math.floor((25+this.session.waveKills)*this.session.rules.xp));
      if(this.mode==='siege' && this.wave===10){
        this.career.bank(Math.floor(250*this.session.rules.xp));
        this.gameOver(true);
        return;
      }
      this.hud.showWaveBanner(`WAVE ${this.wave} COMPLETE`,`+${xp} XP   /   ${this.career.xp} CAREER XP`);
      if (this.operation && this.wave===30 && this.operation.zeroDead && this.operation.step===this.operation.tasks.length) {
        this.operation.extraction='approach';
        this.saveCheckpoint();
        this.hud.showWaveBanner('SIGNAL SILENT',this.ward?'Reach the air ambulance pad':'Reach the depot roof for pickup');
        this.broadcast('PILOT / The sample is still listening. Decide on the roof.');
        return;
      }
      if(this.wave===30&&this.operation){this.saveCheckpoint();return;}
      if (this.wave % 5 === 0) {
        if(this.operation&&this.wave>=10){
          if(this.activeModifiers.includes('no-escape'))this.operation.multiplier+=.25;
          else this.operation.decision=true;
        }
        this.openChoice();
        this.offerSkills();
      } else this.saveCheckpoint();
    }
  }

  private applyOverride(){
    const op=this.operation;
    if(op&&this.region.decoded&&this.wave>=21&&op.step>=8&&op.step<10)op.step=10;
  }

  private startWave(): void {
    this.resupplies=0;
    this.session.beginWave(this.situation());
    this.haunting.begin(this.runSeed,this.operation&&!this.session.boss?this.wave:0);
    if(this.wave===1||chapter(this.wave)!==chapter(this.wave-1)){
      this.stocks={};
      this.updateAmmoTrays();
    }
    if(this.operation&&this.wave>=3&&this.wave!==26&&!this.session.boss&&this.cache<0&&
       (this.wave%4===3||this.situation().ammo<1.25))this.rollCache();
    if(this.operation&&!this.session.boss)this.dread.events.start(this.runSeed,this.wave,this.difficulty,!!this.daily);
    this.applyOverride();
    if((this.officeFX||this.daily)&&['Blackout','Whiteout'].includes(this.director.encounter))this.director.encounter='Horde';
    if(this.operation){
      if(!this.session.modifiers.includes('classic-horror'))this.region.mutate(this.session.queue,this.wave);
      if(this.wave===1)this.hud.showKillfeed('FOOTHOLD · FIND PARTS AND SECURE ENTRANCES','#ffc472');
      if(this.wave===6)this.hud.showKillfeed('POWER RESTORATION · AVOID LOUD SHOTS','#ffc472');
      if(this.wave===11)this.hud.showKillfeed('RATIONING · ONE ISSUE PER STATION NEXT CHAPTER','#ffc472');
      if(this.wave===16)this.hud.showKillfeed('AIR HAZARDS · KEEP ANTIVIRALS CLOSE','#ffc472');
      if(this.wave>=21&&this.wave<30&&this.wave%2===1){
        this.defenses.wear(this.player.x,this.player.z,Infinity);
        for(const b of this.barricadeBoxes)if(b.alive)this.handleBarricadeBreak(b.id,b.maxHp*.14,true);
        this.hud.showKillfeed('STRUCTURAL FATIGUE · CHECK YOUR DEFENSES','#ffac78');
      }
      if(this.wave===26){
        this.rollCache();
        this.hud.showKillfeed('EVAC PREP · STOCK THE HELIPAD BEFORE WAVE 30','#ffc472');
      }
      if(this.wave===11)this.hud.showKillfeed('OPTIONAL · CALL DR VALE AT TRIAGE BEFORE EXTRACTION','#94ffdb');
      if(this.wave===16&&this.region.dispatch.research)this.hud.showKillfeed(this.ward?'ARCHIVE KEY · USE SURGERY TERMINAL':'ARCHIVE KEY · USE LAB TERMINAL','#94ffdb');
      if(this.ward?(this.wave-1)%4===0:this.wave%5===1){
        this.broadcast('CONTROL / '+this.story[chapter(this.wave)][1]);
        const lines = this.ward?undefined:CHAPTER_LINES[chapter(this.wave)];
        if (lines?.mercer) this.radio.say('mercer', lines.mercer, 1);
        if (lines?.echo) this.radio.say('echo', lines.echo, 1);
      }
    }
    if (!this.ward && this.operation && this.wave===6) {
      // Keep the mandatory generator accessible even after spending all credits.
      this.unlockDoor('bunker_door',true);
      this.unlockDoor('annex_door',true);
    }
    if (this.grid.advance(this.wave)) {
      this.audio.play('grid_off');
      this.setGridLighting();
      this.hud.showKillfeed(this.ward?'GRID TRIPPED — RESET AT TRIAGE OR ADMISSIONS':'GRID TRIPPED — RESET AT TRIAGE OR ANNEX', '#ff7755');
    } else if (this.grid.online && this.grid.tripWave === this.wave + 1) {
      this.hud.showKillfeed('OVERLOAD WARNING — POWER FAILS NEXT WAVE', '#ffcc66');
    }
    this.waveActive = true;
    this.spawnBudget=this.session.queue.length;
    this.spawnTimer = 0.5;
    this.hud.setWave(this.wave);
    this.hud.showWaveBanner(`WAVE ${this.wave}`,
      this.session.boss?.name.toUpperCase() ?? briefing[this.director.encounter]);
    this.audio.play('wave_start');
  }

  private spawnNextZombie(ambush=false): boolean {
    const spawn=this.session.nextSpawn();
    if(!spawn) return false;
    const {id,hp,speed,spec}=spawn;
    if(this.linked&&!ambush&&id==='shambler'&&this.tryReturn(hp,speed)){
      this.session.queue.pop();
      this.spawnBudget--;
      return true;
    }
    const sleeping=!ambush&&!this.migration&&id==='shambler'&&this.session.sleepers>0;
    if(!sleeping&&!ambush&&id==='shambler'&&this.haunting.allowed&&this.haunting.canRise&&
       this.operation?.extraction==='none'&&!this.session.boss&&!this.migration&&
       this.zombies.reanimate(this.player.camera.position,this.nav,this.collision,hp,speed)){
      this.haunting.canRise=false;
      this.session.queue.pop();
      this.spawnBudget--;
      return true;
    }
    const random=this.session.random;
    const cover=sleeping&&this.wave>=2&&random.traits()<.55
      ?coverSite(this.player.camera,this.nav,this.zombies,random.dormant,this.builtMap!.propColliders):undefined;
    const sleeper=sleeping?(cover??dormantSite(this.player.camera,this.nav,this.zombies,random.dormant)):undefined;
    const site=sleeper??this.approaches.pick(this.player.camera,this.nav,this.zombies,this.director,
      this.ward||this.officeFX?this.map.spawns:undefined,this.ward||this.officeFX?this.collision:undefined);
    if(!site) return false;
    const actor=this.zombies.spawn(id,site.x,site.z,hp,speed,spec);
    if(!actor)return false;
    if(sleeper){
      this.session.sleepers--;
      if(cover&&this.wave>=6&&random.traits()<.35)this.zombies.hideCrawler(actor,cover.yaw);
      else this.zombies.layDormant(actor,sleeper.yaw,!!cover);
    }else{
      if(id==='shambler')actor.tactics.trait=traitFor(this.wave,random.traits());
      const target=id==='shambler'&&this.migration?this.migration:ambush?this.player:this.session.waveOrigin;
      actor.mind.remember(target.x,target.z,35);
    }
    if (id==='boss' && spec) {
      this.hud.showWaveBanner(spec.name.toUpperCase(),spec.hint);
      this.audio.play('scream',{pos:new THREE.Vector3(site.x,floorAt(site.x,site.z)+1,site.z)});
    }
    this.session.queue.pop();
    this.spawnBudget--;
    return true;
  }

  // --- Hit / kill handling --------------------------------------------------------

  private getHitboxes(): HitboxEntry[] {
    const boxes = this.zombies.getHitboxes();
    boxes.push(...this.zombies.fight.hitboxes());
    for (const b of this.barrels) {
      if (!b.alive) continue;
      boxes.push({
        id: b.id,
        head: { x: b.pos.x, y: b.pos.y + 0.4, z: b.pos.z },
        body: [{ x: b.pos.x, y: b.pos.y, z: b.pos.z }],
        radius: 0.45,
      });
    }
    return boxes;
  }

  private handleHit(id: number, dmg: number, isHead: boolean, point: THREE.Vector3, isMelee = false, shot?:Shot): void {
    if (id<0) {
      const broken=this.zombies.fight.damageNest(id,dmg);
      this.hud.showHitmarker(false);
      this.particles.bloodBurst(point.x,point.y,point.z,false);
      if(broken) this.hud.showKillfeed('NEST DESTROYED','#e1aaff');
      return;
    }
    if (id >= BARREL_ID_BASE) {
      const barrel = this.barrels.find((b) => b.id === id);
      if (barrel && barrel.alive) {
        this.setBarrelActive(barrel,false);
        this.explodeBarrel(barrel.pos);
      }
      return;
    }
    if (!isMelee) this.director.hit();
    if(this.settings.dismemberment&&shot?.weapon&&!shot.round?.hit&&
       point.distanceToSquared(this.player.camera.position)<(isMelee?6.25:8)){
      this.weapons.splash(shot.weapon);
    }
    if(!isMelee&&shot?.round&&!shot.round.hit){
      shot.round.hit=true;
      this.report.hits++;
    }
    dmg *= this.build.damage(isHead,isMelee,shot?.low ?? false);
    if (isHead && shot?.branch==='precision') dmg*=1.5;
    const wasKilled = this.zombies.damage(id, dmg, isHead, this.player.x, this.player.z, isMelee,shot);
    if(wasKilled&&shot?.weapon&&(!isMelee||shot.cut)){
      if(this.waveActive&&this.operation&&this.dossier?.advance(this.operation,this.wave,shot.weapon,isHead,
        shot.range??point.distanceTo(this.player.camera.position),shot.aimed??false)){
        this.hud.showKillfeed('FIELD ORDER COMPLETE · +75 MISSION XP','#88ffcd');
      }
      const unlock=this.weapons.armory.credit(shot.weapon);
      if(unlock)this.hud.showKillfeed(WEAPONS[shot.weapon].name+' · '+unlock+' UNLOCKED [J]','#ffd17c');
    }
    if (shot?.branch==='fire' && !wasKilled) this.zombies.ignite(id,dmg*0.6);
    if (shot?.branch && shot.branch!=='fire')
      spreadImpact(shot,id,point,dmg,this.zombies,this.collision,this.particles);
    const spray=shot?.cut==='slash'?new THREE.Vector3(-shot.dir.z,.22,shot.dir.x):
      shot?.cut==='thrust'?shot.dir.clone().multiplyScalar(-1.35):shot?.dir;
    this.particles.bloodBurst(point.x,point.y,point.z,isHead,spray);
    this.hud.showHitmarker(isHead);
    if(!isHead)this.audio.play('flesh',{pos:point,volume:.91});
    if(wasKilled)this.audio.play('kill',{volume:.62});
    else if(!isHead)this.audio.play('pain',{pos:point,volume:.47});
    if (!wasKilled) {
      this.addPoints(10, 10);

      if (isHead) this.audio.play('headshot', { pos: point, volume: .86 });
    }
  }

  private handleZombieKilled(type: string, wasHead: boolean, isMelee: boolean, pos: THREE.Vector3): void {
    this.lastKillAt=this.session.elapsed;
    this.report.kill();
    this.kills++;
    this.session.waveKills++;
    this.build.kills++;
    if (this.build.rank('adrenaline')) this.build.rush=4;
    if (this.session.random.scavenger()<0.12*this.build.rank('scavenger')) this.weapons.recoverAmmo();
    if (this.build.kills%15===0) this.player.grenades=Math.min(4,this.player.grenades+this.build.rank('grenade'));
    const second = type==='shambler' ? 0 : this.build.rank('second');
    this.player.restoreStamina(25*second);
    this.player.health=Math.min(this.player.maxHealth,this.player.health+12*second+(isMelee?15*this.build.rank('vampirism'):0));
    if (wasHead) this.headshots++;
    this.particles.bloodBurst(pos.x, pos.y + 1, pos.z, wasHead);
    this.particles.bloodDecal(pos.x, pos.z, 1.2);

    const def = ARCHETYPES[type];
    let reward = 60;
    let label = '+60';
    let color = '#ffcc22';
    if (def.isBoss) {
      if (this.operation && this.wave===30) {
        this.operation.zeroDead=true;
        this.operation.bonus+=500;
      }
      this.hud.showWaveBanner('BREACH CONTAINED','BOSS DOWN');
      reward = 1500; label = 'BOSS +1500'; color = '#ff4422';
    } else if (isMelee) {
      reward = 130; label = 'MELEE +130'; color = '#ff8844';
    } else if (wasHead) {
      reward = 100; label = 'HEADSHOT +100'; color = '#ff5555';
    } else if (def.elite) {
      reward = 250; label = 'ELITE +250'; color = '#aa88ff';
    }
    if (this.build.rank('bounty')) {
      reward=Math.round(reward*(1+0.15*this.build.rank('bounty')));
      label=label.replace(/\+\d+/, '+'+reward);
    }
    this.addPoints(reward, reward);
    this.hud.showKillfeed(label, color);
    if (wasHead) this.audio.play('headshot', { pos: pos, volume: .86 });

    this.powerups.onKill(pos.x,pos.z);
  }

  private addPoints(base: number, delta = base): void {
    const amount = Math.round(base * this.creditsMult);
    this.points += amount;
    if (delta > 0) this.hud.setPoints(this.points, amount);
    else this.hud.setPoints(this.points);
  }

  // --- Zombie attack on player ------------------------------------------------------

  private handleZombieAttack(dmg: number, fx: number, fz: number,bite=false): void {
    if (this.phase !== 'playing') return;
    dmg*=this.session.rules.damage*(this.activeModifiers.includes('infection')?1.25:1);
    const before=this.player.health;
    const took = this.player.takeDamage(dmg, fx, fz);
    this.report.hurt(before,this.player.health);
    if (took) {
      this.session.pack?.wound(dmg,bite);
      this.hud.damageFlash();
      this.audio.play('zombie_attack', { pos: new THREE.Vector3(fx,floorAt(fx,fz)+1.5,fz) });
      const dx = fx - this.player.x;
      const dz = fz - this.player.z;
      const worldAngle = Math.atan2(dx, -dz) * (180 / Math.PI);
      const relAngle = worldAngle + this.player.yaw * (180 / Math.PI) - 90;
      this.hud.showDamageDirection(relAngle);
      if (this.player.health <= 0) this.handlePlayerDeath();
    }
  }

  private handlePlayerDeath(): void {
    this.zombies.grab.release();
    this.hud.showGrab(null);
    if (this.perksOwned.has('last_stand') && !this.reviveUsed && !this.session.modifiers.includes('one-life')) {
      this.reviveUsed = true;
      this.player.setMaxHealth(this.player.maxHealth);
      this.player.health = 50;
      this.player.dead = false;
      this.player.grantInvulnerability(3);
      this.hud.showRevive('LAST STAND — REVIVED');
      setTimeout(() => this.hud.showRevive(null), 2500);
      this.audio.play('powerup');
      return;
    }
    this.gameOver();
  }

  // --- Barricade / door / station interaction ----------------------------------------

  private refreshBuild(): void {
    const perks = [...this.perksOwned].map(id=>({name:PERKS[id].name,color:PERKS[id].color}));
    const ranks = this.build.entries().map(([id,n])=>({name:skills[id].name+' '+n,color:skills[id].color}));
    this.hud.setPerks([...perks,...ranks]);
    this.weapons.recoilMult = 1-0.12*this.build.rank('nerves');
  }

  private openChoice(): void {
    this.phase = 'choosing';
    this.audio.pause(true);
    this.callbacks.onPhaseChange(this.phase);
    this.input.setEnabled(false);
    this.input.endFrame();
    this.hud.setPrompt(null);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  private finishChoice = (): void => {
    if (this.phase !== 'choosing') return;
    this.panel.close();
    this.input.setEnabled(true);
    this.input.endFrame();
    this.hud.setPoints(this.points);
    this.hud.setWeapon(this.weapons.snapshot());
    this.phase = 'paused';
    this.resume();
    this.saveCheckpoint();
  };

  private workbench(field?:'tune'|'finish'){
    const a=this.weapons.armory,w=this.weapons.current!,id=w.def.id;
    const count=a.kills(id),next=tunes.find(t=>t.kills>count);
    const locked=this.waveActive||this.operation?.extraction==='assault';
    const note=count+' DIRECT KILLS · '+(next?next.kills-count+' TO '+next.name.toUpperCase():'MASTERED');
    const back=()=>this.workbench();
    if(!field){
      const active=tunes[a.tune(id)],finish=finishes[a.finish(id)];
      this.panel.show(w.def.name+' / Workbench',note,[
        {name:active.name,category:'Handling',color:'#95deca',detail:(id==='knife'?active.knife:active.detail)+(locked?' Fit between waves.':' Change tuning.'),pick:()=>this.workbench('tune')},
        {name:finish.name,category:'Finish',color:'#e5b878',detail:'Choose a finish for this weapon. Inspect it with H.',pick:()=>this.workbench('finish')},
        {name:'Service record',category:'All weapons',color:'#aecffa',detail:'Compare direct kills and unlocks across your arsenal.',pick:()=>this.serviceRecord()}
      ],this.finishChoice);
      return;
    }
    const options=field==='tune'?tunes:finishes;
    const cards=options.map((option,i)=>{
      const active=a[field](id)===i,available=a.available(id,field,i);
      const disabled=!available||field==='tune'&&locked;
      const label=active?'Equipped':available?(disabled?'Available':'Fit'):field==='tune'?tunes[i].kills+' kills':'Locked';
      return {name:option.name,category:label,disabled,
        swatch:field==='finish'?finishes[i].color||0x5d6062:undefined,color:active?'#82ffce':!available?'#93989a':'#f1c27b',
        detail:field==='tune'&&id==='knife'?tunes[i].knife:option.detail,
        pick:()=>{
          if(disabled||this.phase!=='choosing'||this.weapons.current!==w)return;
          this.weapons.fit(field,i);
          this.finishChoice();
        }};
    });
    this.panel.show(field==='tune'?'Handling':'Weapon finish',
      field==='tune'&&locked?'VIEW ONLY · FIT BETWEEN WAVES':note,cards,back);
  }

  private serviceRecord(){
    const a=this.weapons.armory;
    const guns=Object.values(WEAPONS);
    this.panel.show('Service record','DIRECT KILLS · UNLOCKS AT 8 / 24 / 50',[
      guns.slice(0,4),guns.slice(4,8),guns.slice(8)
    ].map((rows,i)=>({name:['I','II','III'][i],category:'Weapon / Kills',color:'#95deca',
      detail:rows.map(w=>w.name+'  /  '+a.kills(w.id)).join('\n'),pick:()=>this.workbench()})),()=>this.workbench());
  }

  private markEvidence(){
    if(!this.operation||!this.dossier)return;
    for(const {slot,record} of this.dossier.route){
      this.sites.cases[slot].seal.visible=!this.operation.evidence.includes(record);
    }
  }

  private collectEvidence(record:number){
    const op=this.operation!;
    if(op.evidence.includes(record))return;
    op.evidence.push(record);
    this.markEvidence();
    this.weapons.armory.remember(record);
    this.broadcast('FILE '+op.evidence.length+'/3 / '+records[record][1]);
    if(op.evidence.length===3)this.hud.showKillfeed('DECODED · CHECK [K] FOR UPLINK','#deb4ff');
  }

  private orderText(){
    const index=this.dossier!.order(this.wave);
    const [name,,goal]=orders[index];
    return name+' '+this.operation!.progress[index]+'/'+goal;
  }

  private intel(archive=false){
    const op=this.operation!,a=this.weapons.armory,d=this.dossier!;
    const current=d.order(this.wave);
    const location=this.ward?'admissions phone':'courtyard beacon';
    const status=op.sent?'Sent · Finish unlocked':op.evidence.length===3?
      'Return to the '+location+' with power on. Press F before extraction. Loud · +200 mission XP':
      'Search cases with violet stripes. Files take no pack space.';
    const known=records.slice(this.ward?6:0,this.ward?12:6);
    if(archive){
      const files:Choice[]=known.map(([title,detail],i)=>{
        const read=a.knows(i+(this.ward?6:0));
        return {category:'File 0'+(i+1),name:read?title:'Sealed',detail:read?detail:'Try a different run seed.',
          color:read?'#deb4ff':'#899999',pick:()=>this.intel()};
      });
      if(a.linked)files.push({category:'317 / Decrypted',name:'Return address',color:'#ffc479',
        detail:'The second aircraft never left the roof. Its flight recorder contains the next eighteen years of your voice.',
        pick:()=>this.intel()});
      this.panel.show('Recovered files',(this.ward?'SAINT MERCY':'OUTPOST 13')+' · '+
        (a.linked?'CHANNEL 317 OPEN':'LINK BOTH UPLINKS TO DECRYPT CHANNEL 317'),files,()=>this.intel());
      return;
    }
    const cards:Choice[]=d.route.map(({slot,record})=>{
      const found=op.evidence.includes(record),c=this.sites.cases[slot];
      const sector=this.ward?mercyArea(c.z,c.x):sectorAt(c.x,c.z);
      return {category:found?'Recovered':'Search · '+Math.round(Math.hypot(c.x-this.player.x,c.z-this.player.z))+' m',
        name:found?records[record][0]:sector,detail:found?records[record][1]:'Check the supply cases on [M].',
        color:found?'#8de6ca':'#deb4ff',pick:()=>this.intel(true)};
    });
    cards.push({category:'Waves '+(1+5*d.schedule.indexOf(current))+'–'+(5+5*d.schedule.indexOf(current)),
      name:this.orderText(),detail:orders[current][1]+' · +75 mission XP',color:'#ffc479',pick:this.finishChoice},
      {category:'Uplink',name:op.sent?'Complete':op.evidence.length+'/3 files',detail:status,color:'#8de6ca',pick:this.finishChoice},
      {category:'Persistent archive',name:'Read files',detail:'View the six records for this location across all runs.',color:'#deb4ff',pick:()=>this.intel(true)});
    cards.push({category:'Signal · '+Math.floor(this.resonance.level)+'%',name:'Lost transmissions',
      detail:'Locate relays and previous deaths · '+this.echoes.entries.length+' echoes',color:'#ffbc68',pick:()=>this.signalLog()});
    cards.push({category:'Anomalies',name:'Discovery archive',
      detail:this.anomalyArchive.count+' / 24 documented across all runs · Signal Exposure recorded at first sighting',color:'#9de4ce',pick:()=>this.anomalyArchiveView()});
    cards.push({category:'Radio',name:'Transmissions',
      detail:this.portableRadio.discovered.length+' / '+FREQUENCIES.length+' frequencies documented · Raise the radio with '+this.settings.radioKey.replace('Key','')+' · , and . tune',color:'#ffbc68',pick:()=>this.radioArchiveView()});
    this.panel.show('Field dossier','OPTIONAL · '+(this.ward?'SAINT MERCY':'OUTPOST 13')+' · RUN '+this.runSeed,cards,this.finishChoice);
  }

  private fieldArchive(){
    this.panel.show('Field archive','RECOVERED ACROSS DEPLOYMENTS',[
      {category:'Anomalies',name:'Discovery archive',detail:this.anomalyArchive.count+' / 24 documented',color:'#9de4ce',pick:()=>this.anomalyArchiveView()},
      {category:'Radio',name:'Transmissions',detail:this.portableRadio.discovered.length+' / '+FREQUENCIES.length+' documented',color:'#ffbc68',pick:()=>this.radioArchiveView()}
    ],this.finishChoice);
  }

  private anomalyArchiveView(){
    const cards:Choice[]=this.anomalyArchive.entries.map(e=>({
      category:(e.location==='outpost'?'OUTPOST 13':e.location==='hospital'?'SAINT MERCY':'ORBIT SYSTEMS')+' · SIGNAL '+e.exposure+'%',
      name:new Date(e.date).toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric'}),
      detail:e.observation+' Evidence: '+e.evidence,color:'#9de4ce',pick:()=>this.anomalyArchiveView()}));
    const undiscovered=24-this.anomalyArchive.count;
    if(undiscovered)cards.push({category:'Undocumented',name:'??? · '+undiscovered+' remaining',detail:'Some things are only noticed the second time. The archive keeps what you can prove.',color:'#899999',pick:()=>this.anomalyArchiveView()});
    this.panel.show('Anomaly archive',this.anomalyArchive.count+' / 24 documented · Undiscovered encounters stay mysterious',cards,()=>this.dossier?this.intel():this.fieldArchive());
  }

  private radioArchiveView(){
    const cards:Choice[]=this.portableRadio.discovered.map(d=>{
      const f=FREQUENCIES.find(x=>x.id===d.id);
      if(!f)return null;
      return {category:f.mhz.toFixed(1)+' MHz · '+f.name, name:'Tune receiver',
        detail:d.transcript??f.lines[0], color:'#ffbc68', pick:()=>{
          this.portableRadio.tuned=f.mhz;
          this.radioLine=d.transcript??f.lines[0];this.radioLineTime=9;
          this.finishChoice();
        }};
    }).filter((c):c is Choice=>!!c);
    const undiscovered=FREQUENCIES.length-this.portableRadio.discovered.length;
    if(undiscovered)cards.push({category:'Undocumented',name:'??? · '+undiscovered+' frequencies',detail:'Silent frequencies may only open at higher Signal Exposure. Tune by ear.',color:'#899999',pick:()=>this.radioArchiveView()});
    this.panel.show('Radio transmissions',this.portableRadio.discovered.length+' / '+FREQUENCIES.length+' documented · Presets: '+(this.portableRadio.presets.length?this.portableRadio.presets.map(n=>n.toFixed(1)).join(', '):'none'),cards,()=>this.dossier?this.intel():this.fieldArchive());
  }

  private showPack(discard=false,message=''){
    const pack=this.session.pack!;
    const cards:Choice[]=[];
    for(const id of Object.keys(supplies) as Supply[]){
      const item=supplies[id];
      if(!pack.items[id])continue;
      cards.push({
        name:item.name+' ×'+pack.items[id],category:item.size+' SPACE EACH',
        color:discard?'#ff8064':'#95ead3',detail:discard?'Discard one permanently':item.detail,
        pick:()=>{
          if(discard){pack.items[id]--;this.showPack(false,'Discarded '+item.name);return;}
          const treat=id==='serum'&&this.linked&&this.resonance.level>0;
          const error=pack.use(id,this.player,()=>this.weapons.recoverAmmo(),treat);
          if(!error&&treat)this.resonance.level=Math.max(0,this.resonance.level-35);
          if(error){this.showPack(false,error);return;}
          this.finishChoice();
          this.audio.play('purchase');
        }
      });
    }
    if(!discard&&pack.items.scrap>=2)cards.push({
      name:'Pack loose rounds',category:'CRAFT · 2 SALVAGE',detail:'Make one ammo pouch for later use.',color:'#ffcd76',
      pick:()=>{if(pack.craftAmmo())this.showPack(false,'Packed loose rounds');}
    });
    const status=Math.ceil(this.player.health)+' HP · '+pack.condition+' · '+pack.used+'/'+pack.capacity+' SPACE';
    this.panel.show(discard?'Discard one item':'Field pack',status+' — '+(message||
      (cards.length?'Bleeding and infection prevent regeneration. Triage treats all wounds.':'Search S markers on the map.')),
      cards,this.finishChoice,cards.length?()=>this.showPack(!discard):undefined,true,discard);
  }

  private offerSkills(previous:Skill[] = []): void {
    const drawn = this.build.draw(previous,this.session.random.skills);
    const choices:Choice[] = drawn.map(id=>({
      ...skills[id],category:skills[id].category+' · rank '+(this.build.rank(id)+1)+'/3',
      pick:()=>{
        if (!this.build.take(id)) return;
        if (id==='field') {
          this.player.setMaxHealth(this.player.maxHealth+20);
          this.player.health = Math.min(this.player.maxHealth,this.player.health+20);
        }
        this.refreshBuild();
        this.audio.play('powerup');
        this.finishChoice();
      },
    }));
    // Endless runs can exhaust the draft. Fill empty slots with consumables.
    const supplies:Choice[] = [
      {name:'Payday',category:'Supply',color:'#ffc362',detail:'Receive 2,000 points.',pick:()=>{this.points+=2000;this.finishChoice();}},
      {name:'Ammo cache',category:'Supply',color:'#85cbff',detail:'Two magazines of reserve for the equipped gun and one grenade. Heavy ammo is scarce.',pick:()=>{this.weapons.issue(2);this.player.grenades=Math.min(4,this.player.grenades+1);this.finishChoice();}},
      {name:'Fortify',category:'Supply',color:'#81e4c1',detail:'Restore health and gain 15 maximum HP for this run.',pick:()=>{this.player.setMaxHealth(this.player.maxHealth+15);this.player.health=this.player.maxHealth;this.finishChoice();}},
    ];
    choices.push(...supplies.slice(0,3-choices.length));
    const roll = !previous.length && this.points>=500 && this.build.available(drawn).length>=3
      ? ()=>{this.points-=500;this.offerSkills(drawn);} : undefined;
    this.panel.show('Choose a field skill',
      `WAVE ${this.wave} CLEARED   /   ${this.points} PTS   /   LASTS THIS RUN`,choices,undefined,roll);
  }

  private reforge(): void {
    const gun = this.weapons.current;
    if (!gun || gun.def.fireMode==='melee') return;
    const tier = gun.tier;
    const next = REFORGE_TIERS[tier];
    if (!next || this.points<next.cost) return;
    const commit = (id?:Attachment|Branch) => {
      if (gun !== this.weapons.current || gun.tier!==tier || this.points<next.cost) return;
      if (this.weapons.reforgeCurrent(id)<0) return;
      this.points-=next.cost;
      this.audio.play('purchase');
      this.hud.showKillfeed(this.weapons.snapshot()!.name,'#ffd34d');
      this.finishChoice();
    };
    if (tier===1) { commit(); return; }
    const options = tier===0 ? attachments : branches;
    this.openChoice();
    this.panel.show(tier===0 ? 'Fit an attachment' : 'Choose a weapon branch',
      `${gun.def.name}  /  ${next.name.toUpperCase()}  /  ${next.cost} PTS  /  ${this.points} AVAILABLE`,
      Object.entries(options).map(([id,card])=>({...card,pick:()=>commit(id as Attachment|Branch)})),
      this.finishChoice);
  }

  private buildDefense() {
    const {x,z,yaw}=this.player;
    const unit=this.defenses.aimed(x,z,yaw,this.collision);
    const pack=this.session.pack;
    if(unit){
      const plan=plans[unit.kind];
      const refund=Math.floor(plan.cost*.25*unit.uses/plan.uses);
      const choices:Choice[]=[];
      if(pack&&unit.uses<plan.uses){
        const amount=Math.min(plan.uses-unit.uses,Math.ceil(plan.uses/2));
        choices.push({name:'Service',category:'1 SALVAGE',color:plan.color,detail:'Restore '+amount+' uses.',
          pick:()=>{
            if(this.phase!=='choosing')return;
            if(pack.items.scrap){
              pack.items.scrap--;
              unit.uses+=amount;
              this.audio.play('purchase');
            }else this.hud.showKillfeed('NEED 1 SALVAGE','#ffba72');
            this.finishChoice();
          }});
      }
      choices.push({name:'Dismantle',category:'RECOVER '+refund+' PTS',color:'#ffba72',
        detail:'Remove the device and free a construction slot.',
        pick:()=>{
          if(this.phase!=='choosing')return;
          this.points+=this.defenses.dismantle(unit);
          this.finishChoice();
        }});
      this.openChoice();
      this.panel.show(plan.name,unit.uses+'/'+plan.uses+' USES LEFT · '+(pack?.items.scrap??0)+' SALVAGE',choices,this.finishChoice);
      return;
    }
    if(pack){
      const board=this.barricadeBoxes.find(b=>{
        const dx=b.def.x-x,dz=b.def.z-z;
        return Math.hypot(dx,dz)<2.6&&-dx*Math.sin(yaw)-dz*Math.cos(yaw)>.55*Math.hypot(dx,dz)&&
          this.collision.clearSegment(x,this.player.position.y+.9,z,dx,0,dz,true);
      });
      if(board){
        const choices:Choice[]=[];
        for(const reinforced of [false,true]){
          if(!reinforced&&board.hp===board.maxHp||reinforced&&board.maxHp>board.def.maxHp)continue;
          choices.push({name:reinforced?'Reinforced barricade':board.alive?'Repair':'Wooden barricade',
            category:reinforced?'3 SALVAGE':'1 SALVAGE',color:'#ffc472',
            detail:reinforced?'Rebuild with double durability.':'Restore damaged boards.',
            pick:()=>{if(this.phase==='choosing'){this.repairBarricade(board.id,reinforced);this.finishChoice();}}});
        }
        if(choices.length){
          this.openChoice();
          this.panel.show(board.def.label,pack.items.scrap+' SALVAGE · '+Math.ceil(board.hp)+' / '+board.maxHp+' HP',choices,this.finishChoice);
          return;
        }
      }
    }
    const site=this.defenses.site(x,z,yaw,this.collision);
    if(!site){
      this.hud.showKillfeed(this.defenses.children.length>=6?'DEFENSE LIMIT · AIM AT DEVICE + B':'NEED CLEAR LEVEL GROUND AHEAD','#ffba72');
      return;
    }
    this.openChoice();
    const show=(salvage:boolean)=>{
      const cards:Choice[]=plans.slice(0,pack?plans.length:4).map((plan,kind)=>{
        const partsOnly=pack&&(kind<2||kind>=4);
        const cost=partsOnly?0:salvage?Math.ceil(plan.cost/2):plan.cost;
        const scrap=partsOnly||salvage?plan.scrap:0;
        return {...plan,category:[cost?cost+' PTS':'',scrap?scrap+' SALVAGE':''].filter(Boolean).join(' + '),
          pick:()=>{
            if(this.phase!=='choosing')return;
            if(this.points<cost)this.hud.showKillfeed('INSUFFICIENT POINTS','#ffba72');
            else if((pack?.items.scrap??0)<scrap)this.hud.showKillfeed('INSUFFICIENT SALVAGE','#ffba72');
            else{
              this.points-=cost;
              if(pack)pack.items.scrap-=scrap;
              this.defenses.deploy(kind,site,yaw);
              this.hud.showKillfeed(plan.name.toUpperCase()+' DEPLOYED',plan.color);
            }
            this.finishChoice();
          }};
      });
      if(pack)cards.splice(4,0,{name:salvage?'Pay full price':'Use salvage',category:'SWITCH PAYMENT',color:'#ffcf92',
        detail:salvage?'Keep your parts for repairs or crafting.':'Halve the point cost of sentries and lures.',
        pick:()=>show(!salvage)});
      this.panel.show('Field construction',this.points+' PTS · '+(pack?.items.scrap??0)+' SALVAGE · '+
        this.defenses.children.length+'/6 DEPLOYED · 1.8 M AHEAD',cards,this.finishChoice);
    };
    show(false);
  }

  private syncTerminal(def: TerminalDef){
    const state=this.terminals.state(def.id);
    if(def.kind==='camera'){this.monitors.selectFeed(state.camIndex);return;}
    const mesh=this.terminalMeshes.get(def.id);
    if(!mesh)return;
    if(def.kind==='breaker')this.officeFX?.setCircuit(def.id,state.on);
    if(def.kind==='extinguisher'){mesh.visible=!state.on;return;}
    const led=mesh.getObjectByName('led') as THREE.Mesh | undefined;
    if(led)(led.material as THREE.MeshBasicMaterial).color.setHex(state.on?0x40ff70:0xffb040);
  }

  private activateTerminal(def: TerminalDef): void {
    const state=this.terminals.state(def.id);
    const position=new THREE.Vector3(def.x,floorAt(def.x,def.z)+1.2,def.z);
    const gate=this.shutterBoxes.get(def.id);
    if(gate&&!state.on){
      const inside=(p:{x:number;z:number})=>p.x>gate.minX-.45&&p.x<gate.maxX+.45&&p.z>gate.minZ-.45&&p.z<gate.maxZ+.45;
      if(inside(this.player)||this.zombies.actorPositions().some(inside)||this.physicalProps.all.some(p=>p.box.active&&inside(p))){
        this.hud.showKillfeed('SHUTTER BLOCKED','#ffaa75');return;
      }
    }
    if (def.kind === 'extinguisher') {
      if(!state.on){
        state.on=true;
        this.syncTerminal(def);
        this.hud.showKillfeed('EXTINGUISHER TAKEN · [F] NEAR FIRE','#9fe8ff');
      }else if(this.routeFire.visible && this.player.position.distanceTo(this.routeFire.position)<4){
        this.routeFire.visible = this.routeFire.box.active = false;
        this.collision.reindexDynamics();
        this.refreshGeometry();
        this.audio.play('paper', { pos: this.player.position, volume: .8 });
        this.hud.showKillfeed('FIRE SUPPRESSED', '#9fe8ff');
        this.zombies.noise(this.player.position,'door',this.collision);
        state.on=false;
        this.syncTerminal(def);
      }
      return;
    }
    const result = this.terminals.activate(def);
    if (!result) return;
    if(result.effect==='camera'){
      const feed=this.monitors.nextFeed();
      state.camIndex=feed.index;
      result.caption=feed.label;
    }else this.syncTerminal(def);
    if (result.cue) this.audio.play(result.cue, { pos: position });
    if (result.caption && this.settings.captions) this.caption(result.caption, position, 2);
    else if(result.caption)this.hud.showKillfeed(result.caption,'#9fe8ff');
    if (result.effect === 'breaker') {
      this.setGridLighting();
    } else if (result.effect === 'intercom') {
      this.zombies.noise(position, 'scream', this.collision);
    } else if (result.effect === 'shutter') {
      const box = this.shutterBoxes.get(def.id);
      const door = this.terminalMeshes.get(def.id)?.getObjectByName('shutter-door');
      const on = this.terminals.state(def.id).on;
      if (box) { this.collision.setDynamicActive('shutter:' + def.id, on); box.active = on; }
      if (door) door.visible = on;
      this.collision.reindexDynamics();
      this.refreshGeometry();
    }
  }

  private updateHazards(dt: number): void {
    this.hazardTimer -= dt;
    if (this.hazardTimer > 0) return;
    for (const hz of HAZARD_PLANS[this.locationKey()]) {
      const d = Math.hypot(this.player.x - (hz.x + (this.ward ? mercyX : 0)), this.player.z - hz.z);
      if (d < hz.radius) {
        this.hazardTimer = 6;
        if (this.settings.captions) this.caption(hz.warning, this.player.position, 2);
        else this.hud.showKillfeed(hz.warning,'#ffaa75');
        this.audio.play(this.locationKey() === 'ward' ? 'machinery' : 'structural', { pos: this.player.position, volume: .4 });
        return;
      }
    }
    this.hazardTimer = .5;
  }

  private handleInteraction(dt:number): void {
    const interaction = this.getNearestInteraction();
    const c=interaction?.pry;
    const pack=this.session.pack;
    if(c&&pack&&pack.used<pack.capacity&&this.input.isDown('KeyF')){
      if(this.prying!==c&&this.input.pressed('KeyF')){
        this.prying=c;
        this.pryTime=0;
        const point=new THREE.Vector3(c.x,c.y,c.z);
        this.audio.play('door_unlock',{pos:point});
        this.zombies.noise(point,'generator',this.collision);
      }
      if(this.prying===c){
        this.pryTime+=dt;
        interaction.prompt='PRYING · '+Math.ceil(Math.max(0,2.5-this.pryTime)*10)/10+'s';
        if(this.pryTime>=2.5&&this.sites.pry(c,pack)){
          this.prying=undefined;
          this.audio.play('purchase');
          this.report.collected++;
          this.hud.showKillfeed('+1 SALVAGE · [I] CRAFT / [B] BUILD','#ffcd76');
          this.saveCheckpoint();
        }
      }
    }else this.prying=undefined;
    this.hud.setPrompt(this.activeModifiers.includes('realism')?null:interaction?.prompt??null);
    if (this.input.pressed('KeyF') && interaction) {
      interaction.action();
    }
  }

  private setGridLighting(): void {
    const {status,lamps} = this.builtMap!.expansion;
    const lit=this.grid.online&&!this.blackout;
    this.builtMap!.generator?.setPower(this.grid.online,this.grid.commissioned,lit);
    // Grid setup can precede the first roll on indoor maps.
    for(const station of this.map.stations){
      if(station.type!=='perk' && station.type!=='reforge')continue;
      const group=this.builtMap!.stationGroups.get(station.id)!;
      if(station.type==='reforge'){
        const lamp=group.getObjectByName('bench-lamp');
        if(lamp instanceof THREE.Mesh)lamp.material.emissiveIntensity=lit ? 1.65 : 0;
        const pool=group.getObjectByName('bench-light');
        if(pool instanceof THREE.PointLight)pool.intensity=lit ? 2.4 : 0;
        const panel=group.getObjectByName('reforge-sign');
        if(panel instanceof THREE.Mesh)panel.material.emissiveIntensity=lit ? .55 : .12;
        continue;
      }
      const sign=group.getObjectByName('perk-glow');
      if(sign instanceof THREE.Mesh)sign.material.emissiveIntensity=lit ? .82 : .085;
    }
    const tubes=this.builtMap!.panels.get('ward_tubes');
    if(tubes)for(const child of tubes.children){
      (child as THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>).material.color.setHex(lit?0xffffff:0x343d40);
    }
    status.color.setHex(this.grid.online ? 0x76ffcc : 0xff4828);
    for (const [i,lamp] of lamps.entries()) {
      if(this.ward&&!this.builtMap!.panels.get("fixture:"+i)?.visible){lamp.intensity=0;continue;}
      lamp.color.setHex(this.ward ? (lit?(lamp.userData.wardColor??0xb7fff4):0x91a8ae) : this.grid.online ? 0x97edff : 0xff5422);
      const breaker=lamp.userData.breakerId;
      lamp.intensity = breaker&&!this.terminals.state(breaker).on ? 0 : lit ? 34 : 7;
    }
  }

  private restorePower(): void {
    this.facility.restored();this.traces.emergency.visible=false;
    this.grid.start(this.wave);
    this.zombies.noise(this.player.position,'generator',this.collision);
    this.audio.play('grid_on');
    this.setGridLighting();
    this.unlockDoor('east_gate');
    this.audio.play('purchase');
    this.hud.showKillfeed('POWER RESTORED — PERKS, REFORGE & TRIAGE ONLINE', '#88ffcd');
  }

  private getNearestInteraction(): { pry?:FieldSites['cases'][number]; prompt: string; action: () => void } | null {
    const phone=this.anomalyFx.active?.anchor;
    const anomaly=this.anomalyFx.interaction();
    const px = this.player.x;
    const pz = this.player.z;
    const op=this.operation;
    const generator=this.ward?mercyPower:outpostGenerator;
    const hospital=this.ward?mercyMed:outpostMed;
    const recordings=this.ward?mercyTapes:outpostTapes;
    const target=op?.target(this.wave);
    if (op && target && Math.hypot(px-target.x,pz-target.z)<2.1) {
      if (op.extraction==='approach') return {prompt:'[F] CALL PICKUP · '+(op.zeroDead?({carrier:'KEEP SAMPLE',ashes:'BURN SAMPLE',silence:'SEND COUNTERTONE'})[op.choice]:'HOLD 90 SECONDS'),action:()=>{
        this.saveCheckpoint();
        if(op.zeroDead)this.report.decisions.push('Sample · '+op.choice);
        op.extraction='assault';
        this.broadcast(op.zeroDead?({carrier:'CONTROL / Package authorized. Keep it sealed.',ashes:'PILOT / Watch it burn. Do not answer the radio.',silence:'PILOT / I can hear my own thoughts again.'})[op.choice]:'CONTROL / We can take you. We cannot hold the sector.');
        this.audio.play('inbound');
        const rounds=this.weapons.issue(2);
        this.hud.showKillfeed('PICKUP CACHE · +'+rounds+' ROUNDS','#85ffdc');
        this.waveActive=true;
        this.approaches.reset();
        this.spawnTimer=0;
        this.hud.showWaveBanner('INBOUND','Stay inside the helipad ring');
      }};
      if (op.extraction==='none') return {prompt:'[F] '+target.label.toUpperCase(),action:()=>{
        if (target.x===generator.x && target.z===generator.z && !this.grid.online) this.restorePower();
        op.complete(this.wave,this.waveActive);
        this.applyOverride();
        if(!this.waveActive && this.wave===30 && op.zeroDead && op.step===op.tasks.length)op.extraction='approach';
        this.saveCheckpoint();
        this.audio.play('objective');
      }};
    }
    const candidates: Array<{ prompt: string; action: () => void; dist: number; prio: number }> = [];

    // Ambient props (prio 1) never shadow objective interactions (prio 0).
    const consider = (dist: number, prompt: string, action: () => void, prio = 0): void => {
      if (dist < 2.6) candidates.push({ prompt, action, dist, prio });
    };

    const pack=this.session.pack;
    if(op&&this.linked){
      const relay=this.relayIndex;
      if(relay>=0&&this.resonance.level>=40)consider(-1,'[F] DECODE AND DISCONNECT RELAY '+(relay+1),()=>{
        if(!this.resonance.decode(relay))return;
        op.bonus+=50;
        const clues=this.ward?
          ['The admissions desk logged you twice.','Your first bed was empty. The second was warm.','The pulse on the roof belongs to the building.']:
          ['The helicopter called for rescue before takeoff.','The clock stopped to let the second crew catch up.','The tower is receiving from tomorrow.'];
        this.broadcast('UNDERTRACK / '+clues[relay]);
        this.report.decisions.push('Relay '+(relay+1)+' cut');
        this.saveCheckpoint();
      });
      const copy=this.traces.research;
      if(copy.visible){
        const dx=copy.position.x-px,dz=copy.position.z-pz,dy=copy.position.y-this.player.position.y;
        const range=Math.hypot(dx,dy,dz);
        if(range<=2.1&&this.collision.clearSegment(px,this.player.position.y+1.4,pz,dx,dy-.9,dz))
          consider(range,'[F] RECOVER LOST '+(this.ward?'ARCHIVE':'DATA')+' · +75 XP',()=>{
            if(!this.facility.recoverResearch())return;
            copy.visible=false;
            this.operation!.bonus+=75;
            this.report.decisions.push('Recovered lost research');
            this.audio.play('purchase');
            this.saveCheckpoint();
          });
      }
      for(const e of this.echoes.entries){
        if(e.claimed||e===this.echoes.rising?.record||!this.weapons.canRecoverEcho(e.gun,e.rounds,e.attachment))continue;
        const dx=e.x-px,dz=e.z-pz,dy=floorAt(e.x,e.z)-this.player.position.y;
        const distance=Math.hypot(dx,dy,dz);
        if(distance>2.1||!this.collision.clearSegment(px,this.player.position.y+1.4,pz,dx,dy-.9,dz))continue;
        consider(distance,'[F] RECOVER W'+e.wave+' · '+WEAPONS[e.gun].name+(e.attachment?' + '+e.attachment:'')+' · '+e.rounds+' RDS',()=>{
          if(e.claimed)return;
          if(!this.weapons.recoverEcho(e.gun,e.rounds,e.attachment)){
            this.hud.showKillfeed('NO ROOM OR EMPTY MAGAZINE','#ffaa75');
            return;
          }
          this.echoes.claim(e);this.syncMemoryGun();
          this.report.collected++;
          this.audio.play('purchase');
          this.saveCheckpoint();
        });
      }
    }
    if(op&&this.dossier&&op.evidence.length===3&&!op.sent&&op.extraction==='none'){
      const hub=op.tasks[0],d=Math.hypot(px-hub.x,pz-hub.z);
      if(d<2.1&&this.grid.online&&!this.outage)consider(d,'[F] BROADCAST DOSSIER · LOUD',()=>{
        if(op.sent)return;
        op.sent=true;
        op.bonus+=200;
        this.weapons.armory.remember(this.ward?13:12);
        this.zombies.noise(this.player.position,'generator',this.collision);
        this.broadcast(this.ward?'SWITCHBOARD / Transmission received. The pilot has been discharged.':'CONTROL / We have the files. There was never a second helicopter.');
        this.hud.showKillfeed(finishes[this.ward?5:4].name+' FINISH UNLOCKED [J] · +200 MISSION XP','#ebbbff');
        this.saveCheckpoint();
      });
    }
    if(this.ward&&op){
      const use=(point:{x:number;z:number},title:string,act:()=>void,enabled=true)=>{
        const d=Math.hypot(px-point.x,pz-point.z);
        if(d>2.1)return;
        consider(d,enabled?'[F] '+title:title,()=>{
          if(!enabled)return;
          act();
          this.audio.play('grid_on');
          this.zombies.noise(this.player.position,'generator',this.collision);
          this.syncWard();
          this.saveCheckpoint();
        });
      };
      for(const {side,phone,message} of wings){
        if((px-phone.x)*side<0)continue;
        const d=Math.hypot(px-phone.x,pz-phone.z);
        if(d<1.8)consider(d,'[F] LISTEN · EXT 317',()=>{
          this.broadcast(message);
          this.zombies.noise(new THREE.Vector3(phone.x,floorAt(phone.x,phone.z)+1.5,phone.z),'door',this.collision);
        });
      }
      if(!this.region.pharmacy&&px>146.4&&px<154&&pz>8.25&&pz<10.45){
        consider(0,'[F] SECURE DISPENSARY · ANTIVIRAL + TREATMENT',()=>{
          this.region.pharmacy=true;
          this.session.pack!.treat();
          const taken=this.session.pack!.take('serum');
          this.hud.showKillfeed(taken?'TREATED · ANTIVIRAL STOCKED':'TREATED · PACK FULL','#88ffcd');
          this.audio.play('purchase');
          this.saveCheckpoint();
        });
      }
      if(!this.region.fans)use(purge,this.grid.online?'START SURGERY EXHAUST':'EXHAUST · NEED POWER',()=>{
        this.region.fans=true;
        this.broadcast('FACILITIES / Surgery clear. Keep the generator online.');
      },this.grid.online);
      if(!this.region.suppressed)use(sprinkler,'FLOOD LINEN CHUTE · CLEAR WARD C FIRE',()=>{
        this.region.suppressed=true;
        this.broadcast('FACILITIES / West passage clear.');
      });
      for(const [i,from] of lifts.entries()){
        const reverse=this.linked&&this.resonance.level>=60&&this.player.isCrouching;
        const destination=(i+(reverse?lifts.length-1:1))%lifts.length;
        const to=lifts[destination];
        if(Math.hypot(px-from.x,pz-from.z)>2.1)continue;
        const blocked=this.zombies.nearby(to.x,to.z,2)>0||this.nav.blocked[this.nav.cellIndex(to.x,to.z)]!==0;
        const issue=!this.grid.online||this.outage?'NO POWER':op.step<2?'READ SECURITY LEDGER':this.region.liftCooldown?'IN TRANSIT':blocked?'LANDING BLOCKED':'';
        use(from,(reverse?'REVERSE LIFT':'FREIGHT LIFT')+' · '+(issue||['ADMISSIONS','WARD C','SURGERY','ROOF'][destination]),()=>{
          this.region.liftCooldown=2;
          this.player.position.set(to.x,floorAt(to.x,to.z),to.z);
          this.player.vel.set(0,0,0);
          this.nav.computeFlow(to.x,to.z);
          this.audio.play('elevator');
        },!issue);
      }
    }
    let salvage:FieldSites['cases'][number]|undefined;
    if(pack)for(const c of this.sites.cases){
      const dist=Math.hypot(px-c.x,pz-c.z);
      const eye=this.player.camera.position.y;
      if(dist>=2.3||!this.collision.clearSegment(px,eye,pz,c.x-px,c.y-eye,c.z-pz))continue;
      const file=this.dossier?.route.find(r=>this.sites.cases[r.slot]===c&&!op!.evidence.includes(r.record));
      if(file&&!c.items.length){
        consider(dist,'[F] RECOVER FILE',()=>{this.collectEvidence(file.record);this.saveCheckpoint();});
        continue;
      }
      if(c===this.cachePoint){
        consider(dist-.1,file?'[F] SEARCH · FILE + EMERGENCY CACHE':'[F] EMERGENCY CACHE · ACTIVE AMMO + PARTS',()=>{
          if(c!==this.cachePoint)return;
          if(file)this.collectEvidence(file.record);
          const rounds=this.weapons.issue(3);
          let parts=0;
          while(parts<3&&pack.take('scrap'))parts++;
          if(!rounds&&!parts){
            if(file)this.saveCheckpoint();
            this.hud.showKillfeed('PACK AND RESERVE FULL','#ffba72');
            return;
          }
          this.report.collected+=parts+Number(rounds>0);
          this.cache=-1;
          this.hud.showKillfeed('CACHE · +'+rounds+' ROUNDS / +'+parts+' SALVAGE','#94ffdb');
          this.audio.play('purchase');
          this.saveCheckpoint();
        });
      }
      if(c.pried)continue;
      if(!c.items.length){
        if(!salvage||dist<Math.hypot(px-salvage.x,pz-salvage.z))salvage=c;
        continue;
      }
      const tape=c.tape;
      const recorded=tape>=0&&!op!.tapes.includes(tape);
      consider(dist,(file?'[F] SEARCH · FILE + ':recorded?'[F] REC + ':'[F] SEARCH · ')+c.items.map(id=>supplies[id].name).join(' + '),()=>{
        if(file)this.collectEvidence(file.record);
        const count=c.items.length;
        this.hud.showKillfeed(this.sites.search(c,pack),'#94ffdb');
        this.report.collected+=count-c.items.length;
        if(recorded){
          op!.tapes.push(tape);
          this.broadcast(recordings[tape].log);
          op!.bonus+=75;
        }
        this.saveCheckpoint();
        this.audio.play('purchase');
        this.zombies.noise(new THREE.Vector3(c.x,c.y,c.z),'door',this.collision);
      });
    }

    for(const a of this.alarms){
      const {x,y,z}=a.button.position;
      const dist=Math.hypot(px-x,pz-z),eye=this.player.camera.position.y;
      if(dist>1.65||!this.collision.clearSegment(px,eye,pz,x-px,y-eye,z-pz))continue;
      const prompt=!this.grid.online?'ALARM · NO POWER':a.remaining?'ALARM SOUNDING':
        a.cooldown?'RESET IN '+Math.ceil(a.cooldown)+'s':'[F] SOUND DECOY ALARM · 9s';
      consider(dist,prompt,()=>{
        if(!this.grid.online||a.cooldown)return;
        a.remaining=9;a.pulse=0;a.cooldown=45;
      });
    }
    const atGenerator = Math.hypot(px-generator.x,pz-generator.z);
    const atHospital = Math.hypot(px-hospital.x,pz-hospital.z);
    if(op&&this.wave>=11&&!this.region.rescued&&this.grid.online&&!this.outage){
      consider(atHospital-.01,'[F] CALL DR VALE · RESCUE + MEDICAL SUPPORT',()=>{
        this.region.rescued=true;
        this.session.pack!.treat();
        this.broadcast('VALE / I’m through the service hatch. I’ll send supplies to the next site.');
        this.saveCheckpoint();
      });
    }
    if(op&&this.region.dispatch.research&&!this.region.decoded&&this.wave>=16){
      const consolePoint=op.tasks[10];
      consider(Math.hypot(px-consolePoint.x,pz-consolePoint.z),'[F] DECRYPT ARCHIVE · BYPASS RELAYS',()=>{
        this.region.decoded=true;
        this.applyOverride();
        op.bonus+=250;
        this.broadcast('ANALYSIS / Remote isolation approved. Both relay overrides are armed.');
        this.saveCheckpoint();
      });
    }
    if (!this.officeFX && !this.grid.online) {
      if (this.ward || pz > 15) consider(atGenerator, '[F] START GENERATOR', () => this.restorePower());
      if (this.grid.commissioned) consider(atHospital, '[F] RESET GRID', () => this.restorePower());
    } else if(!this.officeFX) {
      const available = !this.outage&&this.grid.canTreat(this.wave);
      consider(atHospital, available ? '[F] TRIAGE — TREAT WOUNDS' : this.outage?'TRIAGE OFFLINE':'TRIAGE RECHARGING', () => {
        if (this.outage||!this.grid.treat(this.wave)) return;
        this.session.pack?.treat();
        this.player.health = this.player.maxHealth;
        this.audio.play('purchase');
        this.hud.showKillfeed('TREATED · NEXT WAVE TO RECHARGE','#88ffcd');
        this.saveCheckpoint();
      });
    }

    for (const [id, b] of this.barricades) {
      if (b.hp >= b.maxHp) continue;
      const {box,def}=b;
      const cx = (box.minX + box.maxX) / 2;
      const cz = (box.minZ + box.maxZ) / 2;
      const d = Math.hypot(px - Math.max(box.minX,Math.min(px,box.maxX)),
        pz - Math.max(box.minZ,Math.min(pz,box.maxZ)));
      if(d>=2.6||!this.collision.clearSegment(px,this.player.position.y+1.52,pz,cx-px,0,cz-pz,true))continue;
      consider(d, `[F] ${b.alive?'REPAIR':'REBUILD'} ${def.label}${pack?' · 1 SALVAGE':''}${b.repairCredit?' (+10)':''}`, () => this.repairBarricade(id));
    }

    for (const [id, d] of this.doors) {
      if (d.unlocked) continue;
      const dd = Math.hypot(px - d.def.x, pz - d.def.z);
      const link=links.find(l=>l.id===id);
      if(link){
        if(dd>2||Math.abs(px-d.def.x)>1.6)continue;
        const inside=(pz-d.def.z)*link.side>0;
        const override=this.linked&&this.resonance.level>=60;
        consider(dd,inside?'[F] UNLATCH '+link.label:override?'[F] SIGNAL OVERRIDE · '+link.label:link.label+' · LATCHED FROM INSIDE',()=>{
          if(inside||override)this.unlockDoor(id,true);
        });
        continue;
      }
      if(id==='b1_gate'||id==='pump_gate'){
        consider(dd,id==='b1_gate'?'OPEN BUNKER TO ACCESS B1':'OPEN GENERATOR TO ACCESS PUMPS',()=>{});
        continue;
      }
      if (id === 'east_gate') {
        consider(dd, 'EAST SHUTTER — START GENERATOR', () => {});
        continue;
      }
      const afford = this.points >= d.def.cost;
      consider(dd, `[F] UNLOCK ${d.def.label} (${d.def.cost})${afford ? '' : ' — DENIED'}`, () => this.unlockDoor(id));
    }

    for (const st of this.stations) {
      const group = this.builtMap!.stationGroups.get(st.id);
      if (!group) continue;
      const d = Math.hypot(px - group.position.x, pz - group.position.z);
      if(st.type==='ammo' || st.type==='crate'){
        const top=group.position.y+(st.type==='crate'?1.14:.73);
        if(d>=2.6 || !this.collision.clearSegment(px,this.player.camera.position.y,pz,
          st.x-px,top-this.player.camera.position.y,st.z-pz))continue;
      }
      if(st.type==='wallbuy' || st.type==='perk' || st.type==='reforge'){
        // End the sight line just in front of the station's own solid frame.
        const depth=supplyDepth(st.type);
        const nx=Math.sin(st.rot),nz=Math.cos(st.rot);
        if(d>=2.6 || (px-st.x)*nx+(pz-st.z)*nz<depth ||
          !this.collision.clearSegment(px,this.player.camera.position.y,pz,st.x+(depth+.02)*nx-px,
            group.position.y+1.4-this.player.camera.position.y,st.z+(depth+.02)*nz-pz))continue;
      }
      if(st.perk==='last_stand'&&this.activeModifiers.includes('one-life')){
        consider(d,'ONE LIFE · REVIVE DISABLED',()=>{});
        continue;
      }
      if ((st.type === 'perk' || st.type === 'reforge') && !this.grid.online) {
        consider(d, 'POWER REQUIRED — CHECK [M] MAP', () => {});
        continue;
      }
      const afford = this.canAfford(st);
      const action = (): void => this.useStation(st, afford);
      let prompt = '';
      switch (st.type) {
        case 'wallbuy': {
          const w = WEAPONS[st.weapon!];
          if (this.weapons.ownedWeapons.some(g=>g.def.id===w.id)) {
            prompt = w.name+' — OWNED · USE AMMO STATION';
            break;
          }
          prompt = afford ? `[F] BUY ${w.name} (${st.cost})` : `[F] BUY ${w.name} (${st.cost}) — DENIED`;
          break;
        }
        case 'ammo':
          prompt=this.dread.events.active==='supplies'?'SUPPLY FAILURE':!this.stock(st.id)?'EMPTY · NEXT CHAPTER':!this.weapons.current?.def.magSize?'EQUIP FIREARM':
            !this.weapons.canIssue?'RESERVE FULL':'[F] '+this.weapons.current.def.name+' AMMO ('+this.ammoPrice+')'+
            (this.operation?' · '+this.stock(st.id)+' LEFT':'')+(afford?'':' — DENIED');
          break;
        case 'perk': {
          const perk = PERKS[st.perk!];
          const owned = this.perksOwned.has(st.perk!);
          prompt = owned ? `[F] ${perk.name} — OWNED` : afford ? `[F] ${perk.name} (${st.cost})` : `[F] ${perk.name} (${st.cost}) — DENIED`;
          break;
        }
        case 'reforge': {
          const tier = this.weapons.current?.tier ?? 0;
          const next = REFORGE_TIERS[tier];
          if (this.weapons.current?.def.fireMode==='melee') { prompt='EQUIP A FIREARM'; break; }
          const title = ['FIT ATTACHMENT','REFORGE II · +50% DAMAGE / 2× MAG','CHOOSE BRANCH'][tier];
          prompt = next ? `[F] ${title} (${next.cost})${afford?'':' — DENIED'}` : 'REFORGE — MAXED';
          break;
        }
        case 'crate':
          prompt = afford ? '[F] MYSTERY CRATE (1500)' : '[F] MYSTERY CRATE — DENIED';
          break;
      }
      consider(d, prompt, action);
    }

    if(anomaly&&phone){
      const dx=phone.x-px,dz=phone.z-pz;
      if(Math.hypot(dx,dz)<2.2&&this.collision.clearSegment(px,this.player.position.y+1.4,pz,dx,-.3,dz))
        consider(Math.hypot(dx,dz),anomaly.prompt,anomaly.action,1);
    }
    // V5.6: carried distraction, loose furniture, environmental terminals.
    if(this.physicalProps?.carried){
      const c=this.physicalProps.carried;
      return {prompt:`[F] DROP ${c.def.label.toUpperCase()}${c.def.throwable?' · CLICK TO THROW':''}`,action:()=>{
        if(!this.physicalProps.drop(this.player.camera,this.collision))this.hud.showKillfeed('NO ROOM TO DROP','#ffaa75');
      }};
    }
    if(this.physicalProps){
      const near=this.physicalProps.nearest(px,pz,this.player.yaw);
      if(near&&near.action==='pickup'&&near.prop.def.carryable)consider(near.dist,near.prompt,()=>{
        if(this.physicalProps!.pickUp(near.prop,this.player.camera))this.audio.play('door_unlock',{pos:this.player.position,volume:.4});
      },1);
      else if(near&&near.action==='drag')consider(near.dist,near.prompt,()=>{this.draggingProp=true;},1);
    }
    for(const def of this.terminalDefs){
      const s=this.terminals.state(def.id);
      if(def.kind==='extinguisher'&&s.on){
        if(this.routeFire.visible&&this.player.position.distanceTo(this.routeFire.position)<4)
          consider(0,'[F] SUPPRESS FIRE',()=>this.activateTerminal(def));
        continue;
      }
      const d=Math.hypot(px-def.x,pz-def.z);
      if(d>2.1)continue;
      // Only offer controls the player is looking toward. Shutters can
      // be operated from either side, stopping the probe before the slats.
      const yaw=def.yaw??0, dx=px-def.x, dz=pz-def.z;
      if(def.kind!=='shutter'&&dx*Math.sin(yaw)+dz*Math.cos(yaw)<=0)continue;
      if(dx*Math.sin(this.player.yaw)+dz*Math.cos(this.player.yaw)<.66*d)continue;
      const probe=def.kind==='shutter'?Math.max(0,1-.2/Math.max(.2,d)):1;
      if(!this.collision.clearSegment(px,this.player.position.y+1.25,pz,
        -dx*probe,floorAt(def.x,def.z)-this.player.position.y,-dz*probe))continue;
      if(def.kind==='breaker')consider(d,`[F] ${def.label} · LIGHTS ${s.on?'ON':'OFF'}`,()=>this.activateTerminal(def));
      else if(def.kind==='intercom')consider(d,'[F] USE INTERCOM',()=>this.activateTerminal(def));
      else if(def.kind==='camera')consider(d,'[F] SWITCH SECURITY FEED',()=>this.activateTerminal(def));
      else if(def.kind==='extinguisher')consider(d,'[F] TAKE FIRE EXTINGUISHER',()=>this.activateTerminal(def));
      else if(def.kind==='shutter')consider(d,`[F] ${def.label} · ${s.on?'CLOSED':'OPEN'}`,()=>this.activateTerminal(def));
      else consider(d,`[F] ${def.label} · ${s.on?'RUNNING':'STOPPED'}`,()=>this.activateTerminal(def));
    }
    // Empty containers must never obscure a door or an objective.
    if(!candidates.some(c=>c.prio===0)&&salvage&&pack)return {pry:salvage,action:()=>{},
      prompt:pack.used>=pack.capacity?'PACK FULL · [I]':'HOLD [F] PRY · 2.5s · LOUD · +1 SALVAGE'};
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.prio - b.prio || a.dist - b.dist);
    return { prompt: candidates[0].prompt, action: candidates[0].action };
  }

  private canAfford(st: StationDef): boolean {
    if (st.type === 'ammo') return this.dread.events.active!=='supplies'&&this.stock(st.id)>0&&this.points>=this.ammoPrice&&this.weapons.canIssue;
    if (st.type === 'crate') return this.points >= 1500;
    if (st.type === 'reforge') {
      if (this.weapons.current?.def.fireMode==='melee') return false;
      const tier = this.weapons.current?.tier ?? 0;
      const next = REFORGE_TIERS[tier];
      return next ? this.points >= next.cost : false;
    }
    return st.cost !== undefined && this.points >= st.cost;
  }

  private useStation(st: StationDef, afford: boolean): void {
    if (!afford) {
      this.audio.play('empty', { volume: 0.4 });
      return;
    }
    switch (st.type) {
      case 'wallbuy': {
        if (this.weapons.ownedWeapons.some(g=>g.def.id===st.weapon)) return;
        if (this.weapons.addWeapon(st.weapon!)) {
          this.points -= st.cost!;
          this.audio.play('purchase');
          this.hud.showKillfeed(`BOUGHT ${WEAPONS[st.weapon!].name}`, '#7fb069');
        }
        break;
      }
      case 'ammo': {
        if(!this.canAfford(st))return;
        const rounds=this.weapons.issue(2,true);
        if(!rounds)return;
        if(this.operation){
          this.stocks[st.id]=this.stock(st.id)-1;
          this.updateAmmoTrays();
        }
        this.points-=this.ammoPrice;
        this.resupplies++;
        this.audio.play('purchase');
        this.hud.showKillfeed('+'+rounds+' ROUNDS · '+(this.stock(st.id)?'NEXT '+this.ammoPrice:'STATION EMPTY'), '#7fb069');
        this.saveCheckpoint();
        break;
      }
      case 'perk': {
        const perkId = st.perk!;
        if (this.perksOwned.has(perkId)) return;
        this.points -= st.cost!;
        this.perksOwned.add(perkId);
        this.applyPerk(perkId);
        this.audio.play('purchase');
        this.hud.showKillfeed(`${PERKS[perkId].name} ACQUIRED`, PERKS[perkId].color);
        this.refreshBuild();
        break;
      }
      case 'reforge':
        this.reforge();
        break;
      case 'crate': {
        if (this.crateTimer>0) return;
        this.points -= 1500;
        this.crateTimer = 2;
        this.audio.play('door_unlock', { volume: 0.5 });
        break;
      }
    }
  }

  private resolveMysteryCrate(): void {
    this.crateTimer = 0;
    const pool = ['mp5', 'm4', 'ak47', 'shotgun', 'lmg', 'marksman', 'viper', 'hammer', 'plasma'];
    const weighted = [...pool, ...pool.slice(0, -1)]; // plasma weighted lower
    const pick = weighted[Math.floor(this.session.random.crate() * weighted.length)];
    this.weapons.addWeapon(pick);
    this.audio.play('powerup');
    this.hud.showKillfeed(`MYSTERY: ${WEAPONS[pick].name}`, '#ff88ff');
  }

  private applyPerk(perkId: string): void {
    switch (perkId) {
      case 'iron_blood':
        this.player.setMaxHealth(this.player.maxHealth+50);
        this.player.health = Math.min(this.player.health + 50, this.player.maxHealth);
        break;
      case 'rapid_hands':
        this.weapons.reloadSpeedMult = 0.7;
        break;
      case 'overdrive':
        this.weapons.fireRateMult = 1.25;
        break;
      case 'marathon':
        this.player.speedMult = 1.15;
        break;
      case 'last_stand':
        break; // handled in handlePlayerDeath
      case 'deadeye':
        this.weapons.damageMult = 1.2;
        break;
    }
  }

  private showBoards(b:BarricadeState){
    const group=this.builtMap!.barricadeMeshes.get(b.id)!;
    group.visible=b.hp>0;
    const inherited=b.maxHp===b.def.maxHp&&this.facility.source?.boards.some(p=>p.id===b.id)&&!this.facility.maintained(b.id);
    const planks=group.children.length*b.hp/b.maxHp;
    const count=inherited?Math.max(1,Math.floor(planks)):Math.ceil(planks);
    setBoardDamage(group,count,planks,b.maxHp>b.def.maxHp);
  }

  private repairBarricade(id:string,reinforce=false): void {
    const b=this.barricades.get(id);
    if(!b||(reinforce?b.maxHp>b.def.maxHp:b.hp>=b.maxHp))return;
    const pack=this.session.pack,cost=reinforce?3:1;
    if(pack&&pack.items.scrap<cost){
      this.hud.showKillfeed('NEED '+cost+' SALVAGE · PRY CASES [M]','#ffba72');
      return;
    }
    const built=!b.alive||reinforce;
    if(!b.alive){
      const box=b.box;
      const inside=(p:THREE.Vector3)=>p.x>box.minX-.6&&p.x<box.maxX+.6&&p.z>box.minZ-.6&&p.z<box.maxZ+.6;
      if(inside(this.player.position)||this.zombies.actors.some(z=>z.active&&inside(z.pos))){
        this.hud.showKillfeed('CLEAR THE OPENING FIRST','#ffd26d');
        return;
      }
      b.alive=true;
      this.collision.setDynamicActive(id,true);
      this.refreshGeometry();
    }
    if(built)this.report.constructed++;
    if(pack)pack.items.scrap-=cost;
    if(reinforce)b.maxHp=b.def.maxHp*2;
    b.hp=pack?b.maxHp:Math.min(b.maxHp,b.hp+b.maxHp*.5);
    this.facility.board(id,b.def,b.hp/b.maxHp);
    this.showBoards(b);
    const paid=b.repairCredit;
    if(paid)this.addPoints(10,10);
    b.repairCredit=false;
    this.saveCheckpoint();
    this.audio.play('purchase', { volume: 0.5 });
    this.hud.showKillfeed(`REPAIRED ${b.def.label}${paid?' (+10)':''}`, '#7fb069');
  }

  private unlockDoor(id: string, free=false): void {
    const d = this.doors.get(id);
    if (!d || d.unlocked || (!free && this.points < d.def.cost)) return;
    if (!free) this.points -= d.def.cost;
    if(id==='bunker_door')this.unlockDoor('b1_gate',true);
    if(id==='annex_door')this.unlockDoor('pump_gate',true);
    d.unlocked = true;
    this.collision.setDynamicActive(id, false);
    this.refreshGeometry();
    const mesh = this.builtMap!.doorMeshes.get(id);
    if(mesh && this.settings.reducedMotion)mesh.visible=false;
    this.zombies.noise(new THREE.Vector3(d.def.x,0,d.def.z),'door',this.collision);
    // Distant doors are muffled by the zone between player and door.
    const doorDist=Math.hypot(this.player.x-d.def.x,this.player.z-d.def.z);
    this.audio.play(doorDist>18?'distant_door':'door_unlock', { pos: new THREE.Vector3(d.def.x, 1.5, d.def.z), volume: doorDist>18?.5:1 });

    this.hud.showKillfeed(!free && d.def.cost ? `${d.def.label} UNLOCKED (-${d.def.cost})` : `${d.def.label} OPEN`, '#7fb069');
  }

  private handleBarricadeBreak(bid: string, dmg: number, enemy=false): void {
    if (bid.startsWith('prop:')) {
      const destroyed = this.physicalProps?.damage(bid, dmg) ?? false;
      if (destroyed && this.physicalProps) this.propsNavDirty = true;
      return;
    }
    const b = this.barricades.get(bid);
    if (!b || !b.alive) return;
    if(enemy){b.repairCredit=true;if(this.operation&&this.wave>=11)dmg*=1.2;}
    const boards=this.builtMap!.barricadeMeshes.get(bid)!;
    const before=boards.children.filter(p=>p.visible).length;
    b.hp=Math.max(0,b.hp-dmg);
    this.facility.wear(b.id,b.hp/b.maxHp);
    this.showBoards(b);
    const after=boards.children.filter(p=>p.visible).length;
    // A glancing hit chips the current rail. Heavy hits can snap several at once.
    const firstHit=Math.max(0,Math.min(after,before-1));
    for(let i=before-1;i>=firstHit;i--){
      this.destruction.splinters(boards.position,boards.children[i].position.y,b.def.axis,i>=after);
    }
    const box = this.collision.dynamicBox(bid);
    const cx = box ? (box.minX + box.maxX) / 2 : b.def.x;
    const cz = box ? (box.minZ + box.maxZ) / 2 : b.def.z;
    if (b.hp <= 0) {
      this.report.lost++;
      b.alive = false;
      b.maxHp=b.def.maxHp;
      this.collision.setDynamicActive(bid, false);
      this.refreshGeometry();
      this.hud.showKillfeed('BREACH · '+b.def.label,'#ff985f');
      const breach=new THREE.Vector3(cx,floorAt(cx,cz),cz);
      this.zombies.noise(breach,'breach',this.collision);
      this.audio.play('barricade_break', {pos:breach.clone().setY(breach.y+1.2)});
    } else {
      this.audio.play(enemy?'door_pound':'wood_hit', { pos: new THREE.Vector3(cx, floorAt(cx,cz)+1.2, cz), volume: 0.85 });
    }
  }

  // --- Explosions -------------------------------------------------------------------

  private explodeGrenade(pos: THREE.Vector3,mine=false): void {
    const radius=4.5*(1+0.2*this.build.rank('demolition'));
    this.blastCover(pos,radius,300);
    this.particles.explosion(pos.x, pos.y, pos.z);
    this.zombies.noise(pos,'blast',this.collision);
    this.audio.play('explosion', { pos: pos });
    for (const z of this.zombies.debugInfo()) {
      const d = Math.hypot(z.x - pos.x, z.z - pos.z, floorAt(z.x,z.z) - pos.y);
      if (d >= radius) continue;
      // Keep the triggering shambler inside the lethal core
      // even at the late-wave health cap, then taper to zero at the edge.
      const falloff=mine ? Math.max(0,d-1.6)/(radius-1.6) : d/radius;
      this.zombies.blast(z.id,200*(1-falloff),pos);
    }
    for (const b of this.barrels) {
      if (!b.alive) continue;
      const d = Math.hypot(b.pos.x - pos.x, b.pos.z - pos.z);
      if (d < radius) {
        this.setBarrelActive(b,false);
        this.explodeBarrel(b.pos);
      }
    }
  }

  private setBarrelActive(barrel: BarrelState, active: boolean): void {
    barrel.mesh.visible = barrel.alive = active;
    const id = String(barrel.id);
    this.collision.setDynamicActive(id,active);
    this.destruction.changed=true;
  }

  private explodeBarrel(pos: THREE.Vector3): void {
    this.blastCover(pos,4,350);
    this.particles.barrelExplosion(pos.x, pos.y, pos.z);
    this.zombies.noise(pos,'blast',this.collision);
    this.audio.play('explosion', { pos: pos });
    for (const z of this.zombies.debugInfo()) {
      const d = Math.hypot(z.x - pos.x, z.z - pos.z, floorAt(z.x,z.z) - pos.y);
      if (d < 4) this.zombies.blast(z.id,300*(1-d/4),pos);
    }
    const pd = Math.hypot(pos.x - this.player.x, pos.z - this.player.z);
    if (pd < 3.5) {
      const before=this.player.health;
      this.player.takeDamage(40 * (1 - pd / 3.5), pos.x, pos.z);
      this.report.hurt(before,this.player.health);
      this.hud.damageFlash();
      if (this.player.health <= 0) this.handlePlayerDeath();
    }
    for (const b of this.barrels) {
      if (!b.alive) continue;
      const d = Math.hypot(b.pos.x - pos.x, b.pos.z - pos.z);
      if (d < 4) {
        this.setBarrelActive(b,false);
        this.explodeBarrel(b.pos);
      }
    }
  }

  // --- Spit projectiles -----------------------------------------------------------------

  private spawnSpit(from: THREE.Vector3, to: THREE.Vector3): void {
    const sp = this.spitProjectiles.find((s) => !s.active);
    if (!sp) return;
    sp.active=sp.mesh.visible=true;
    sp.pos.copy(from);
    const flight = Math.max(0.3,from.distanceTo(to)/15);
    sp.vel.copy(to).sub(from).divideScalar(flight);
    sp.vel.y+=3*flight;
    this.audio.play('spit',{pos:from});
  }

  private updateSpit(dt:number) {
    const eye=this.player.position.clone();
    eye.y+=1;
    for(const sp of this.spitProjectiles) {
      if (!sp.active) continue;
      sp.vel.y-=6*dt;
      const step=sp.vel.clone().multiplyScalar(dt);
      const clear=this.collision.clearSegment(sp.pos.x,sp.pos.y,sp.pos.z,step.x,step.y,step.z);
      sp.pos.add(step);
      const hit=clear && sp.pos.distanceTo(eye)<0.8;
      if (hit || !clear || sp.pos.y<floorAt(sp.pos.x,sp.pos.z)+0.1) {
        sp.active=sp.mesh.visible=false;
        if(hit) this.handleZombieAttack(15,sp.pos.x,sp.pos.z);
        this.particles.impactSparks(sp.pos.x,sp.pos.y,sp.pos.z,0,1,0);
      }
    }
  }

  // --- Power-ups -----------------------------------------------------------------------

  private applyPowerUp(kind: PowerUpKind): void {
    const info = POWERUP_INFO[kind];
    this.audio.play('powerup');
    this.hud.showKillfeed(info.name.toUpperCase(), `#${info.color.toString(16).padStart(6, '0')}`);
    switch (kind) {
      case 'resupply':
        this.weapons.issue(2);
        this.player.grenades = Math.min(this.player.grenades + 1, 4);
        break;
      case 'double_credits':
        this.creditsMult = 2;
        this.doubleCreditsTimer = info.duration;
        break;
      case 'critical_mass':
        this.zombies.killAllStandard();
        this.particles.shockwave(this.player.x, this.player.z);
        break;
      case 'shockwave':
        this.zombies.killAllStandard();
        this.particles.shockwave(this.player.x, this.player.z);
        break;
      case 'repair':
        this.player.health = this.player.maxHealth;
        break;
      case 'adrenaline':
        this.player.speedMult = 1.4;
        this.adrenalineTimer = info.duration;
        break;
    }
  }

  private getActivePowerUps(): Array<{ name: string; color: string; remaining: number }> {
    const out: Array<{ name: string; color: string; remaining: number }> = [];
    if (this.build.rush>0) out.push({name:'ADRENALINE RUSH',color:'#81e4c1',remaining:this.build.rush});
    if (this.doubleCreditsTimer > 0) out.push({ name: 'DOUBLE CREDITS', color: '#ffcc22', remaining: this.doubleCreditsTimer });
    if (this.adrenalineTimer > 0) out.push({ name: 'ADRENALINE', color: '#ff88ff', remaining: this.adrenalineTimer });
    return out;
  }

  // --- Debug ---------------------------------------------------------------------------

  private handleDebugKeys(): void {
    if (this.input.pressed('F3')) {
      this.debugEnabled = !this.debugEnabled;
      this.hud.setDebugVisible(this.debugEnabled);
    }
    if (!this.debugEnabled || this.daily) return;
    if (this.input.pressed('F1')) {
      const fwd = this.player.camera.getWorldDirection(new THREE.Vector3());
      this.zombies.spawn('shambler', this.player.x + fwd.x * 10, this.player.z + fwd.z * 10, 1, 1);
      this.hud.showKillfeed('DEBUG: ZOMBIE SPAWNED', '#9fd');
    }
    if (this.input.pressed('F2')) {
      this.zombies.clearAll();
      this.spawnBudget = 0;
      this.waveActive = false;
      this.waveTimer = 0.1;
      this.hud.showKillfeed('DEBUG: WAVE ADVANCED', '#9fd');
    }
    if (this.input.pressed('F5')) {
      this.points += 10000;
      this.hud.showKillfeed('DEBUG: +10000 PTS', '#9fd');
    }
    if (this.input.pressed('F6')) {
      this.debugInvuln = !this.debugInvuln;
      this.hud.showKillfeed(this.debugInvuln ? 'DEBUG: INVULN ON' : 'DEBUG: INVULN OFF', '#9fd');
    }
  }

  // --- Settings ----------------------------------------------------------------------------

  settingsStoreSet<K extends keyof Settings>(key: K, value: Settings[K]): void {
    this.settingsStore.set(key, value);
    this.settings = this.settingsStore.settings;
  }

  applySettings(): void {
    this.settings = this.settingsStore.settings;
    this.player.adsSensitivity = this.settings.adsSensitivity;
    this.player.sensitivity = BASE_SENSITIVITY * this.settings.sensitivity;
    this.player.setFOV(this.settings.fov);
    this.player.camera.userData.baseFov = this.settings.fov;
    this.audio.setVolumes(this.settings.masterVolume, this.settings.musicVolume, this.settings.sfxVolume,this.settings.ambienceVolume,this.settings.nightMix);
    this.audio.setRadioVolume(this.settings.radioVolume);
    this.audio.setReducedDynamicRange(this.settings.reducedDynamicRange);
    if(this.appliedGraphics!==this.settings.graphics) this.applyGraphicsPreset();
    this.applyComfort();
  }

  // --- Cleanup ------------------------------------------------------------------------------

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.resize);
    this.anomalyFx.dispose();
    this.radioModel?.dispose();
    this.lights.dispose();
    this.storm.lamp.map?.dispose();
    this.storm.lamp.dispose();
    document.removeEventListener('visibilitychange',this.onVisibility);
    window.removeEventListener('blur',this.onBlur);
    document.removeEventListener('pointerlockchange',this.onPointerLock);
    this.panel.close();
    this.input.dispose();
    this.audio.stop();
    this.particles.dispose();
    this.forms.dispose();
    this.brass.dispose();
    this.contacts.dispose();
    this.signalWindow.dispose();
    this.horde.dispose();
    this.traces.dispose();
    this.monitors.dispose();
    this.air.dispose();
    this.signal.dispose();
    this.renderer.dispose();
  }
}
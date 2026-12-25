import { Defenses, plans } from './systems/Defenses';
export type GameMode = 'operation'|'endless'|'siege'|'nightmare';
import { Operation } from './systems/Operation';
import { MissionMarkers } from './world/MissionMarkers';
import { bossFor, patientZero } from './systems/Bosses';
import { Destruction, distanceToBox } from './world/Destruction';
import { UpgradePanel, type Choice } from './ui/UpgradePanel';
import { Career, kits, RunSkills, skills, attachments, branches, type Skill, type Attachment, type Branch } from './systems/Progression';
import { spreadImpact } from './systems/BranchEffects';
import type { Shot } from './entities/WeaponSystem';
import { Director, waveSize, briefing, type Situation } from './systems/Director';
import { Approaches } from './systems/Approaches';
import { PowerGrid, hospital, generator } from './systems/PowerGrid';
import { FieldMap } from './ui/FieldMap';
import { floorAt } from './world/Elevation';
import { Storm } from './systems/Storm';
import { Brass } from './systems/Brass';
import { composeWave } from './systems/Waves';
import * as THREE from 'three';
import type { Settings } from './core/Settings';
import { SettingsStore, graphicsProfileFor } from './core/Settings';
import { saveScore } from './core/Settings';
import { InputState } from './core/Input';
import { OUTPOST_13, type BarricadeDef, type DoorDef, type StationDef } from './world/MapData';
import { CollisionWorld, aabbFromWall, aabbFromDoor, aabbFromBarricade, type DynamicBox } from './world/Collision';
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

const SIM_DT = 1 / 60;
const INTERMISSION = 12;
const BARREL_ID_BASE = 1_000_000;
const FLOW_RECOMPUTE_INTERVAL = 0.5;

interface BarricadeState {
  id:string;
  box:DynamicBox;
  def: BarricadeDef;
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

interface PerkDef {
  id: string;
  name: string;
  cost: number;
  color: string;
}

const PERKS: Record<string, PerkDef> = {
  iron_blood: { id: 'iron_blood', name: 'IRON BLOOD', cost: 2500, color: '#7fb069' },
  rapid_hands: { id: 'rapid_hands', name: 'RAPID HANDS', cost: 3000, color: '#6fb7ff' },
  overdrive: { id: 'overdrive', name: 'OVERDRIVE', cost: 3500, color: '#ff9d4d' },
  marathon: { id: 'marathon', name: 'MARATHON', cost: 2000, color: '#b48fff' },
  last_stand: { id: 'last_stand', name: 'LAST STAND', cost: 4000, color: '#ff5d5d' },
  deadeye: { id: 'deadeye', name: 'DEADEYE', cost: 3500, color: '#ffd34d' },
};

export interface GameCallbacks {
  onPhaseChange: (phase: GamePhase) => void;
  onGameOver: (stats: { wave: number; kills: number; headshots: number; points: number; duration: number; escaped:boolean; banked:number; lost:number }) => void;
}

export class Game {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  input = new InputState();
  audio = new AudioSystem();
  hud: HUD;
  settings: Settings;
  private settingsStore = new SettingsStore();

  phase: GamePhase = 'menu';
  private canvas: HTMLCanvasElement;
  private builtMap: BuiltMap | null = null;
  private grid = new PowerGrid();
  mode:GameMode='operation';
  private defenses=new Defenses();
  operation?:Operation;
  private markers = new MissionMarkers();
  private missionHud = document.getElementById('mission')!;
  private fieldMap = new FieldMap();
  private storm!: Storm;
  private brass: Brass;
  private moon: THREE.DirectionalLight | null = null;
  collision: CollisionWorld;
  nav: NavigationGrid;
  player: Player;
  weapons: WeaponSystem;
  zombies: ZombieSystem;
  particles: ParticleSystem;
  powerups: PowerUpManager;

  points = 0;
  wave = 0;
  kills = 0;
  headshots = 0;
  private creditsMult = 1;
  private perksOwned = new Set<string>();
  private reviveUsed = false;
  private doubleCreditsTimer = 0;
  private adrenalineTimer = 0;
  private survivalSeconds = 0;

  private barricadeBoxes:BarricadeState[]=[];
  private barricades = new Map<string, BarricadeState>();
  private doors = new Map<string, DoorState>();
  private barrels: BarrelState[] = [];
  private waveTimer = 0;
  private waveActive = false;
  private director = new Director();
  private approaches = new Approaches();
  private exits = 4;
  private spawnBudget = 0;
  private spawnTimer = 0;
  private spawnQueue: string[] = [];
  private flowTimer = 0;
  private time = 0;
  private fpsSamples: number[] = [];
  private lastFrameTime = performance.now();
  private accumulator = 0;
  private rafId = 0;
  private debugEnabled = false;
  private debugInvuln = false;
  private perf = { sim: 0, visuals: 0, render: 0, simSteps: 0, player: 0, weapons: 0, zombies: 0, flow: 0, waves: 0, other: 0 };
  private destruction!: Destruction;
  private fixedCells!: Uint8Array;
  private spitProjectiles: Array<{ mesh: THREE.Mesh; pos: THREE.Vector3; vel: THREE.Vector3; active: boolean }> = [];
  private callbacks: GameCallbacks;
  private flickerBase = new Map<string, number>();
  readonly career = new Career();
  private panel = new UpgradePanel();
  private build = new RunSkills();
  private waveKills = 0;
  private crateTimer = 0;

  constructor(canvas: HTMLCanvasElement, callbacks: GameCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.settings = this.settingsStore.settings;

    const profile = graphicsProfileFor(this.settings.graphics);
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: profile.antialias,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, profile.pixelRatio));
    this.renderer.shadowMap.enabled = profile.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.add(this.markers,this.defenses);
    this.hud = new HUD();
    this.collision = new CollisionWorld();
    this.nav = new NavigationGrid(OUTPOST_13.perimeter.minX - 10, OUTPOST_13.perimeter.minZ - 10, OUTPOST_13.perimeter.maxX + 10, OUTPOST_13.perimeter.maxZ + 10);
    this.player = new Player(window.innerWidth / window.innerHeight, this.settings.fov);
    this.player.camera.userData.baseFov = this.settings.fov;
    this.player.sensitivity = BASE_SENSITIVITY * this.settings.sensitivity;
    this.scene.add(this.player.camera);
    this.brass = new Brass(this.scene);
    this.particles = new ParticleSystem(this.scene, profile.maxParticles);
    this.powerups = new PowerUpManager(this.scene);

    this.weapons = new WeaponSystem({
      onHit: (id, dmg, isHead, point, shot) => this.handleHit(id, dmg, isHead, point, false, shot),
      onFire: (soundId, origin) => { this.director.shot(); this.audio.play(soundId, { pos: origin }); },
      onMuzzleFlash: (origin, fwd, color) => {
        if(this.settings.reducedFlashes) return;
        this.particles.muzzleFlash(
          origin.x, origin.y, origin.z,
          fwd.x, fwd.y, fwd.z, color,
        );
      },
      onTracer: (from, to, color) => this.particles.tracer(from.x, from.y, from.z, to.x, to.y, to.z, color),
      onShell: (pos, vel) => this.brass.eject(pos, vel),
      onCoverHit: (id,dmg) => this.destruction.hit(id,dmg),
      onWallImpact: (point, normal) => {
        this.particles.impactSparks(point.x, point.y, point.z, normal.x, normal.y, normal.z);
        this.audio.play('impact', { pos: point, volume: 0.35 });
      },
      onMeleeSwing: () => this.audio.play('melee'),
      onMeleeHit: (id, dmg) => this.handleHit(id, dmg, false, this.player.camera.getWorldPosition(new THREE.Vector3()), true),
      onGrenade: (pos) => this.explodeGrenade(pos),
      onEmptyClick: () => this.audio.play('empty'),
      onReloadStart: () => this.audio.play('reload', { volume: 0.8 }),
      onShotgunEmpty: () => this.audio.play('empty', { volume: 0.5 }),
    });

    this.zombies = new ZombieSystem({
      onAttackPlayer: (_zid, dmg, fx, fz) => this.handleZombieAttack(dmg, fx, fz),
      onZombieKilled: (_id, wasHead, isMelee, pos, type) => this.handleZombieKilled(type, wasHead, isMelee, pos),
      onBreakBarricade: (bid, dmg) => this.handleBarricadeBreak(bid, dmg),
      onLink: (p,z) => this.particles.tracer(p.x,p.y+0.8,p.z,z.x,z.y+1.4,z.z,0xdf75ff),
      onSmash: (pos,radius,damage) => {
        this.blastCover(pos,radius,damage);
        if (radius>2) {
          this.particles.explosion(pos.x,pos.y+0.25,pos.z);
          this.audio.play('explosion',{pos});
        }
      },
      onSpit: (from, to) => this.spawnSpit(from, to),
      onGroan: (pos) => this.audio.play('groan', { pos, volume: 0.45 }),
      onFootstep: (pos, sprint) => this.audio.play('zombie_footstep', { pos, volume: sprint ? 0.28 : 0.14 }),
      onBurn: pos => this.particles.impactSparks(pos.x,pos.y+1,pos.z,0,1,0),
      onScream: (pos) => {
        this.audio.play('scream', { pos });
        this.hud.showKillfeed('SCREAMER!', '#ff8844');
      },
    }, this.scene);

    this.buildWorld();
    this.applyGraphicsPreset();
    this.applyComfort();
    this.audio.setVolumes(this.settings.masterVolume,this.settings.musicVolume,this.settings.sfxVolume);
    this.setupInput();
    this.resize();
    window.addEventListener('resize', this.resize);
  }

  // --- World construction ----------------------------------------------------

  private buildWorld(): void {
    const map = OUTPOST_13;
    this.builtMap = buildMap(this.scene, map);

    // Base night lighting: cool hemisphere fill + directional moonlight w/ shadows.
    const hemi = new THREE.HemisphereLight(0x33415c, 0x161c16, 2.2);
    this.scene.add(hemi);
    const amb = new THREE.AmbientLight(0x2a3242, 0.6);
    this.scene.add(amb);
    const moon = new THREE.DirectionalLight(0x9fb6d9, 2.6);
    moon.position.set(-38, 55, 24);
    moon.castShadow = true;
    moon.shadow.camera.left = -60;
    moon.shadow.camera.right = 60;
    moon.shadow.camera.top = 55;
    moon.shadow.camera.bottom = -55;
    moon.shadow.camera.near = 5;
    moon.shadow.camera.far = 160;
    moon.shadow.bias = -0.0008;
    this.scene.add(moon);
    this.storm = new Storm(this.scene, this.player.camera, moon, hemi, this.builtMap.roofs);
    this.moon = moon;

    this.destruction = new Destruction(this.scene,this.collision,(p,id)=>{
      this.particles.impactSparks(p.x,p.y,p.z,0,1,0);
      this.audio.play('barricade_break',{pos:p});
      if (id.startsWith('breach_')) this.hud.showKillfeed('WALL BREACHED — ROUTE OPEN','#ffc369');
    });
    for (const w of map.walls) {
      if (w.breach) {
        this.destruction.add(w.breach,aabbFromWall(w),this.builtMap.panels.get(w.breach)!,280);
        continue;
      }
      this.collision.addStatic(aabbFromWall(w));
      if ((w.y ?? 0) < 2) this.nav.markSolid(aabbFromWall(w));
    }
    for (const d of map.doors) {
      const box = aabbFromDoor(d);
      this.collision.addDynamic({ ...box, id: d.id, active: true });
      this.doors.set(d.id, { def: d, unlocked: false });
    }
    for (const b of map.barricades) {
      const box = aabbFromBarricade(b);
      this.collision.addDynamic({ ...box, id: b.id, active: true, breakable:true });
      this.nav.markCost(box, BARRICADE_COST);
      const state={id:b.id,box:this.collision.dynamicBox(b.id)!,def:b,hp:b.maxHp,maxHp:b.maxHp,alive:true};
      this.barricades.set(b.id,state);
      this.barricadeBoxes.push(state);
    }
    for (const p of this.builtMap.propColliders) {
      // Rotate the half-extents by the prop's yaw so the collision box
      // matches the visible footprint (e.g. a truck rotated 90 degrees).
      const c = Math.abs(Math.cos(p.rot));
      const s = Math.abs(Math.sin(p.rot));
      const hx = c * p.hx + s * p.hz;
      const hz = s * p.hx + c * p.hz;
      const box = { minX: p.x - hx, maxX: p.x + hx, minZ: p.z - hz, maxZ: p.z + hz, minY: 0, maxY: p.top ?? 3 };
      if (p.cover) {
        this.destruction.add('cover_'+p.x+'_'+p.z,box,p.cover,p.hx<1 ? 100 : 180);
        continue;
      }
      if (p.barrel) {
        const id = BARREL_ID_BASE + this.barrels.length;
        this.barrels.push({id, mesh:p.barrel, pos:new THREE.Vector3(p.x,0.5,p.z), alive:true});
        this.collision.addDynamic({...box, id:String(id), active:true, separateHitbox:true});
      } else {
        this.collision.addStatic(box);
        this.nav.markSolid(box);
      }
    }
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

  private refreshGeometry() {
    // Reapply live objects over fixed scenery. Removing one prop must never
    // erase overlapping wall clearance or unlock an adjacent gate.
    this.nav.markDirty();
    this.nav.blocked.set(this.fixedCells);
    this.nav.cost.fill(1);
    for (const d of this.doors.values()) if(!d.unlocked) this.nav.markBlocked(aabbFromDoor(d.def));
    for (const b of this.barrels) if(b.alive) this.nav.markSolid(this.collision.dynamicBox(String(b.id))!);
    this.destruction.mark(this.nav);
    for (const b of this.barricades.values()) if(b.alive) this.nav.markCost(aabbFromBarricade(b.def),BARRICADE_COST);
    this.nav.computeFlow(this.player.x,this.player.z);
  }

  private blastCover(pos:THREE.Vector3,radius:number,damage:number) {
    this.destruction.blast(pos,radius,damage);
    for (const [id,b] of this.barricades) {
      if (b.alive && distanceToBox(pos,aabbFromBarricade(b.def))<=radius) this.handleBarricadeBreak(id,damage);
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
    this.storm.configure(p.fogDensity, p.shadowsEnabled);
    this.scene.fog = new THREE.FogExp2(0x0a0d12, p.fogDensity);
    if (this.moon) {
      const size = p.shadowsEnabled ? p.shadowMapSize : 512;
      this.moon.shadow.mapSize.set(size, size);
      this.moon.shadow.map?.dispose();
      this.moon.shadow.map = null as unknown as THREE.WebGLRenderTarget;
    }
    this.particles.setDecalCap(p.bloodDecalCap);
    this.zombies.setAnimDistance(p.zombieAnimDistance);
    this.hud.setDebugVisible(this.debugEnabled);
    this.appliedGraphics=this.settings.graphics;
  }

  private appliedGraphics?:Settings['graphics'];
  private applyComfort(){
    const {reducedMotion,reducedFlashes,largeReticle,filmGrain}=this.settings;
    this.player.reducedMotion=reducedMotion;
    this.particles.reducedFlashes=reducedFlashes;
    document.body.classList.toggle('grain',filmGrain);
    document.body.classList.toggle('steady',reducedMotion);
    document.body.classList.toggle('dim-flashes',reducedFlashes);
    document.body.classList.toggle('large-reticle',largeReticle);
  }

  // --- Input -----------------------------------------------------------------

  private setupInput(): void {
    this.input.attachCanvas(this.canvas);
    document.addEventListener('pointerlockchange', () => {
      if (this.phase === 'playing' && document.pointerLockElement !== this.canvas) {
        this.pause();
      }
    });
  }

  private resize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.player.camera.aspect = w / h;
    this.player.camera.updateProjectionMatrix();
  };

  /** Deterministic render-state hook for browser tests (via window.__deadSector). */
  getRenderInfo(): { calls: number; triangles: number } {
    return { calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles };
  }

  /** QA: frame timing split (sim / visuals / render, ms). */
  debugPerf(): { sim: number; visuals: number; render: number; steps: number; player: number; weapons: number; zombies: number; flow: number; waves: number; other: number } {
    return { sim: this.perf.sim, visuals: this.perf.visuals, render: this.perf.render, steps: this.perf.simSteps, player: this.perf.player, weapons: this.perf.weapons, zombies: this.perf.zombies, flow: this.perf.flow, waves: this.perf.waves, other: this.perf.other };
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

  // --- Lifecycle ---------------------------------------------------------------

  start(mode:GameMode='operation'): void {
    this.mode=mode;
    const campaign=mode==='operation';
    this.defenses.reset();
    this.operation = campaign ? new Operation() : undefined;
    this.markers.visible = campaign;
    this.markers.track();
    this.missionHud.textContent='';
    this.audio.init();
    this.resetRun();
    this.phase = 'playing';
    this.callbacks.onPhaseChange(this.phase);
    try {
      const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch(() => {});
    } catch {
      /* pointer lock unavailable (headless / unsupported) — keyboard/mouse still work */
    }
    this.audio.play('wave_start', { volume: 0.6 });
    this.hud.showWaveBanner('GET READY');
    this.hud.setHudVisible(true);
    this.waveTimer = 3;
    this.waveActive = false;
    this.survivalSeconds = 0;
  }

  private resetRun(): void {
    this.panel.close();
    this.input.setEnabled(true);
    this.input.endFrame();
    this.build = new RunSkills();
    this.waveKills = 0;
    this.director = new Director();
    this.exits = 4;
    this.grid.reset();
    this.setGridLighting();
    this.storm.reset();
    this.brass.reset();
    this.points = this.mode==='siege'?2000:0;
    this.wave = 0;
    this.kills = 0;
    this.headshots = 0;
    this.creditsMult = 1;
    this.perksOwned.clear();
    this.reviveUsed = false;
    this.doubleCreditsTimer = 0;
    this.adrenalineTimer = 0;
    this.waveActive = false;
    this.spawnBudget = 0;
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.crateTimer = 0;

    this.player.reset(OUTPOST_13.playerStart.x, OUTPOST_13.playerStart.z, OUTPOST_13.playerStart.yaw);
    this.player.setMaxHealth(this.mode==='nightmare'?65:100);
    this.player.health=this.player.maxHealth;
    this.player.invulnerable = false;
    this.player.speedMult = 1;
    this.player.staminaMult = 1;
    const kit = kits[this.career.kit];
    this.weapons.reset(this.player, this.collision, () => this.getHitboxes(),kit.weapon);
    if (kit.weapon !== 'm9') this.player.grenades = 1;
    this.weapons.reloadSpeedMult = 1;
    this.weapons.fireRateMult = 1;
    this.weapons.damageMult = 1;
    this.zombies.clearAll();
    this.powerups.clear();
    for (const sp of this.spitProjectiles) sp.active = sp.mesh.visible = false;
    this.destruction.reset();
    this.hud.setBoss(null);

    for (const b of this.barrels) this.setBarrelActive(b,true);
    // Reset barricades
    for (const [id, b] of this.barricades) {
      b.hp = b.maxHp;
      b.alive = true;
      this.collision.setDynamicActive(id, true);
      this.nav.markCost(aabbFromBarricade(b.def), BARRICADE_COST);
      const mesh = this.builtMap!.barricadeMeshes.get(id);
      if (mesh) {
        mesh.visible = true;
        mesh.rotation.set(0, 0, 0);
        mesh.position.y = 1.2;
      }
    }
    // Reset doors
    for (const [id, d] of this.doors) {
      d.unlocked = false;
      this.collision.setDynamicActive(id, true);
      this.nav.markBlocked(aabbFromDoor(d.def));
      const mesh = this.builtMap!.doorMeshes.get(id);
      if (mesh) {
        mesh.visible = true;
        mesh.position.x = d.def.x;
        mesh.rotation.set(0, 0, 0);
      }
    }
    this.refreshGeometry();



    this.hud.setPerks([]);
    this.hud.setPowerUps([]);
    this.hud.setWave(0);
    this.hud.setZombiesRemaining(0);
    this.hud.setPoints(this.points);
    this.hud.setHealth(this.player.health, this.player.maxHealth);
    this.hud.setWeapon(this.weapons.snapshot());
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
    document.getElementById('build-summary')!.textContent = summary.join('\n');
    this.phase = 'paused';
    this.callbacks.onPhaseChange(this.phase);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  resume(): void {
    if (this.phase !== 'paused') return;
    this.input.setEnabled(true);
    this.phase = 'playing';
    this.callbacks.onPhaseChange(this.phase);
    try {
      const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch(() => {});
    } catch {
      /* pointer lock unavailable (headless / unsupported) */
    }
  }

  restart(): void {
    this.start(this.mode);
  }

  quitToMenu(): void {
    this.phase = 'menu';
    this.callbacks.onPhaseChange(this.phase);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.zombies.clearAll();
    this.hud.setHudVisible(false);
    this.hud.setPrompt(null);
  }

  private gameOver(escaped=false): void {
    if (this.phase==='gameover') return;
    const pool=this.operation?.payout ?? 0;
    const banked=escaped ? pool : Math.floor(pool/2);
    if (banked) this.career.bank(banked);
    this.phase = 'gameover';
    this.callbacks.onPhaseChange(this.phase);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.hud.setPrompt(null);
    this.hud.showRevive(null);
    const stats = {
      escaped,banked,lost:pool-banked,
      wave: this.wave,
      kills: this.kills,
      headshots: this.headshots,
      points: this.points,
      duration: this.survivalSeconds,
    };
    saveScore({
      wave: stats.wave, kills: stats.kills, headshots: stats.headshots,
      points: stats.points, duration: stats.duration, date: new Date().toISOString(),
    });
    this.callbacks.onGameOver(stats);
  }

  // --- Main loop ---------------------------------------------------------------

  run(): void {
    const loop = (): void => {
      this.rafId = requestAnimationFrame(loop);
      const now = performance.now();
      let frameDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      if (frameDt > 0.25) frameDt = 0.25;

      this.trackFps(frameDt);

      let t0 = performance.now();
      let steps = 0;
      if (this.phase === 'playing') {
        this.accumulator += frameDt;
        while (this.phase === 'playing' && this.accumulator >= SIM_DT && steps < 5) {
          this.update(SIM_DT);
          this.accumulator -= SIM_DT;
          steps++;
        }
        if (steps === 5) this.accumulator = 0;
      }
      this.perf.sim = performance.now() - t0;
      this.perf.simSteps = steps;
      t0 = performance.now();
      this.updateVisuals(frameDt);
      this.perf.visuals = performance.now() - t0;
      t0 = performance.now();
      this.renderer.render(this.scene, this.player.camera);
      this.perf.render = performance.now() - t0;
    };
    loop();
  }

  private trackFps(dt: number): void {
    if(!this.debugEnabled) return;
    this.fpsSamples.push(dt);
    if (this.fpsSamples.length === 15) {
      const avg = this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length;
      this.fpsSamples.length=0;
      const info = this.renderer.info;
      this.hud.updateDebug({
        fps: 1 / avg,
        frameMs: avg * 1000,
        zombieCount: this.zombies.activeCount,
        drawCalls: info.render.calls,
        triangles: info.render.triangles,
        particles: this.particles.activeParticleCount,
        director: this.waveActive ? this.director : undefined,
      });
    }
  }

  private updateVisuals(dt: number): void {
    const activeDt = this.phase === 'playing' ? dt : 0;
    const weather = this.waveActive ? this.director.weather : 0;
    const blackout = this.director.encounter === 'Blackout' ? weather : 0;
    this.storm.update(activeDt, this.wave);
    if (this.moon) this.moon.intensity *= 1 - blackout * 0.76;
    if (this.director.encounter === 'Whiteout' && this.scene.fog instanceof THREE.FogExp2)
      this.scene.fog.density += weather * 0.044;
    this.fieldMap.update(this.player.x,this.player.z,this.player.yaw,this.grid,
      this.phase === 'playing' && this.input.isDown('KeyM'), id => this.collision.dynamicBox(id)?.active ?? false,this.operation?.target(this.wave));
    this.destruction.update(activeDt);
    this.brass.update(activeDt);
    this.time += activeDt;
    // Flicker lights
    for (const fl of this.builtMap!.flickerLights) {
      const base = this.flickerBase.get(fl.light.uuid) ?? fl.baseIntensity;
      const flick = fl.min + (base - fl.min) * (0.75 + 0.25 * Math.sin(this.time * fl.speed + fl.phase));
      const fault = fl.speed > 0 && Math.sin(this.time * 0.91 + fl.phase) > 0.97;
      const indoor = fl.light.position.y < 3.6;
      fl.light.intensity = indoor && this.grid.online ? base * 1.9 :
        (this.settings.reducedFlashes ? base : fault ? base * 0.12 : flick) * (indoor ? 0.42 : 1);
      fl.light.intensity *= 1 - 0.96 * blackout;
      fl.light.userData.lens.color.copy(fl.light.color).multiplyScalar(fl.light.intensity / base);
    }
    this.particles.update(dt);
    this.hud.update(dt);
    this.audio.update(dt, this.player.health);
  }

  // --- Core update --------------------------------------------------------------

  private update(dt: number): void {
    this.survivalSeconds += dt;
    this.flowTimer += dt;
    if (this.crateTimer>0 && (this.crateTimer-=dt)<=0) this.resolveMysteryCrate();
    if (this.doubleCreditsTimer>0 && (this.doubleCreditsTimer-=dt)<=0) this.creditsMult=1;
    this.adrenalineTimer = Math.max(0,this.adrenalineTimer-dt);
    this.build.rush = Math.max(0,this.build.rush-dt);
    this.player.speedMult = (this.adrenalineTimer>0 ? 1.4 : this.perksOwned.has('marathon') ? 1.15 : 1)
      * (this.build.rush>0 ? 1+0.08*this.build.rank('adrenaline') : 1);

    if (this.input.pressed('KeyT')) this.storm.toggle();
    this.handleDebugKeys();

    let t = performance.now();
    // Player
    this.player.update(dt, this.input, this.collision);
    if (this.debugInvuln) this.player.invulnerable = true;
    this.perf.player = performance.now() - t;
    t = performance.now();
    // Weapons
    this.weapons.update(dt, this.input, this.player, this.collision);
    this.hud.setGrenades(this.player.grenades);
    this.perf.weapons = performance.now() - t;
    t = performance.now();
    // Interaction (F)
    if(this.input.pressed('KeyB')) this.buildDefense();
    if(this.phase!=='playing') return;
    this.handleInteraction();
    if (this.phase !== 'playing') return;
    this.defenses.update(dt,this.zombies,this.collision,this.particles,p=>this.explodeGrenade(p,true));
    // Zombies
    this.zombies.update(dt, {
      playerY: this.player.position.y,
      velocity: this.player.vel,
      siege: this.waveActive && this.director.encounter === 'Siege',
      playerX: this.player.x,
      playerZ: this.player.z,
      nav: this.nav,
      collision: this.collision,
      barricadeBoxes: this.barricadeBoxes,
      time: this.time,
    });
    this.hud.setBoss(this.zombies.fight.status);
    if (this.destruction.changed) this.refreshGeometry();
    this.perf.zombies = performance.now() - t;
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
    this.perf.flow = performance.now() - t;
    t = performance.now();
    // Waves
    if (this.phase !== 'playing') return;
    this.updateWaves(dt);
    if (this.phase !== 'playing') return;
    this.perf.waves = performance.now() - t;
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
    this.audio.setMusicIntensity(Math.min(1, this.wave / 25));
    this.perf.other = performance.now() - t;
  }

  // --- Waves --------------------------------------------------------------------

  private situation(): Situation {
    let ammo = 0;
    for (const w of this.weapons.ownedWeapons)
      if (w.def.magSize) ammo += (w.mag + w.reserve)/w.def.magSize;
    return { x:this.player.x,z:this.player.z,health:this.player.health/this.player.maxHealth,
      ammo, kills:this.kills, nearby:this.zombies.nearby(this.player.x,this.player.z,9), exits:this.exits };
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
      this.director.update(dt,this.situation());
      this.spawnTimer-=dt;
      if (this.spawnTimer<=0 && this.zombies.activeCount<Math.min(72,24+this.wave)) {
        const site=this.approaches.pick(this.player.camera,this.nav,this.zombies,this.director);
        if (site) this.zombies.spawn('shambler',site.x,site.z,1+this.wave*0.025,1.35);
        this.spawnTimer=site ? 0.25+op.remaining/300 : 0.2;
      }
      hold=true;
    } else if (op.extraction==='approach') {
      line='Call pickup · '+line;
      hold=true;
    } else if (!this.waveActive && this.wave>0 && this.wave%5===0) {
      if (target) {
        line='Phase blocked · '+line;
        hold=true;
      } else if (op.decision) {
        line='[X] Extract · 90s   [N] Continue · ×'+(op.multiplier+0.25);
        if (this.input.pressed('KeyX')) op.choose(true);
        else if (this.input.pressed('KeyN')) op.choose(false);
        hold=true;
      }
    }
    const readout=line+'\n'+op.payout+' XP pending · ×'+op.multiplier+
      (op.messageTime>0?'\n'+op.message:'');
    if (this.missionHud.textContent!==readout) this.missionHud.textContent=readout;
    return hold;
  }

  private updateWaves(dt: number): void {
    if (this.operation && this.updateOperation(this.operation,dt)) return;
    if (!this.waveActive) {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) this.startWave();
      return;
    }
    this.director.update(dt,this.situation());
    const cap = this.director.cap;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.spawnBudget > 0 && this.zombies.activeCount < cap) {
      this.spawnTimer = this.spawnNextZombie() ? this.director.interval : 0.25;
    }
    if (this.spawnBudget === 0 && this.zombies.activeCount === 0) {
      this.waveActive = false;
      this.waveTimer = this.mode==='nightmare'?5:INTERMISSION;
      this.audio.play('wave_start', { volume: 0.4 });
      const xp = this.mode==='nightmare' ? this.career.bank(Math.floor((25+this.waveKills)*1.5)) : this.career.clearWave(this.waveKills);
      if(this.mode==='siege' && this.wave===10){
        this.career.bank(250);
        this.gameOver(true);
        return;
      }
      this.hud.showWaveBanner(`WAVE ${this.wave} COMPLETE`,`+${xp} XP   /   ${this.career.xp} CAREER XP`);
      if (this.operation && this.wave===30 && this.operation.zeroDead) {
        this.operation.extraction='approach';
        this.hud.showWaveBanner('SIGNAL SILENT','Reach the depot roof for pickup');
        return;
      }
      if (this.wave % 5 === 0) {
        if (this.operation && this.wave>=10) this.operation.decision=true;
        this.openChoice();
        this.offerSkills();
      }
    }
  }

  private startWave(): void {
    this.wave++;
    if (this.operation && this.wave===6) {
      // Keep the mandatory generator accessible even after spending all credits.
      this.unlockDoor('bunker_door',true);
      this.unlockDoor('annex_door',true);
    }
    this.waveKills=0;
    if (this.grid.advance(this.wave)) {
      this.setGridLighting();
      this.hud.showKillfeed('GRID TRIPPED — RESET AT TRIAGE OR ANNEX', '#ff7755');
    } else if (this.grid.online && this.grid.tripWave === this.wave + 1) {
      this.hud.showKillfeed('OVERLOAD WARNING — POWER FAILS NEXT WAVE', '#ffcc66');
    }
    this.waveActive = true;
    this.approaches.reset();
    this.director.start(this.wave,this.situation());
    if(this.mode==='siege') this.director.encounter='Siege';
    if(this.mode==='nightmare') this.director.encounter='Blackout';
    this.spawnBudget = Math.ceil(waveSize(this.wave)*(this.mode==='siege'?1.4:1));
    this.spawnQueue = composeWave(this.wave, this.spawnBudget, this.director.encounter);
    this.spawnTimer = 0.5;
    this.hud.setWave(this.wave);
    const isSupply = this.wave % 10 === 0;
    this.hud.showWaveBanner(isSupply ? `WAVE ${this.wave} — SUPPLY DROP` : `WAVE ${this.wave}`,
      (this.operation && this.wave===30 ? patientZero : bossFor(this.wave))?.name.toUpperCase() ?? briefing[this.director.encounter]);
    this.audio.play('wave_start');
    if (isSupply) {
      this.powerups.forceSpawn('resupply', this.player.x + 6, this.player.z + 6);
    }
  }

  private spawnNextZombie(): boolean {
    const site = this.approaches.pick(this.player.camera,this.nav,this.zombies,this.director);
    if (!site) return false;
    const id = this.spawnQueue[this.spawnQueue.length-1];
    const hp = Math.min(2,1+this.wave*0.025);
    const rush = this.director.encounter === 'Stampede' && id === 'shambler';
    const speed = Math.min(1.32,1+this.wave*0.01)*(rush ? 1.28 : 1)*(this.mode==='nightmare'?1.25:1);
    const spec = (this.operation && this.wave===30 ? patientZero : bossFor(this.wave));
    if (!this.zombies.spawn(id,site.x,site.z,hp,speed,spec)) return false;
    if (id==='boss' && spec) {
      this.hud.showWaveBanner(spec.name.toUpperCase(),spec.hint);
      this.audio.play('scream',{pos:new THREE.Vector3(site.x,1,site.z)});
    }
    this.spawnQueue.pop();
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
    dmg *= this.build.damage(isHead,isMelee,shot?.low ?? false);
    if (isHead && shot?.branch==='precision') dmg*=1.5;
    const wasKilled = this.zombies.damage(id, dmg, isHead, this.player.x, this.player.z, isMelee);
    if (shot?.branch==='fire' && !wasKilled) this.zombies.ignite(id,dmg*0.6);
    if (shot?.branch && shot.branch!=='fire')
      spreadImpact(shot,id,point,dmg,this.zombies,this.collision,this.particles);
    if (!wasKilled) {
      this.addPoints(10, 10);
      this.hud.showHitmarker(isHead);
      this.particles.bloodBurst(point.x, point.y, point.z, isHead);
      if (isHead) this.audio.play('headshot', { pos: point, volume: 0.4 });
    }
  }

  private handleZombieKilled(type: string, wasHead: boolean, isMelee: boolean, pos: THREE.Vector3): void {
    this.kills++;
    this.waveKills++;
    this.build.kills++;
    if (this.build.rank('adrenaline')) this.build.rush=4;
    if (Math.random()<0.12*this.build.rank('scavenger')) this.weapons.recoverAmmo();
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
    if (wasHead) this.audio.play('headshot', { pos: pos, volume: 0.4 });

    if (Math.random() < 0.02 && this.powerups.activeCount < 2) {
      this.powerups.forceSpawn('resupply', pos.x + 2, pos.z + 2);
    }
  }

  private addPoints(base: number, delta = base): void {
    const amount = Math.round(base * this.creditsMult);
    this.points += amount;
    if (delta > 0) this.hud.setPoints(this.points, amount);
    else this.hud.setPoints(this.points);
  }

  // --- Zombie attack on player ------------------------------------------------------

  private handleZombieAttack(dmg: number, fx: number, fz: number): void {
    if (this.phase !== 'playing') return;
    const took = this.player.takeDamage(dmg, fx, fz);
    if (took) {
      this.hud.damageFlash();
      this.audio.play('zombie_attack', { pos: new THREE.Vector3(this.player.x, 1.5, this.player.z) });
      const dx = fx - this.player.x;
      const dz = fz - this.player.z;
      const worldAngle = Math.atan2(dx, -dz) * (180 / Math.PI);
      const relAngle = worldAngle - this.player.yaw * (180 / Math.PI);
      this.hud.showDamageDirection(relAngle);
      if (this.player.health <= 0) this.handlePlayerDeath();
    }
  }

  private handlePlayerDeath(): void {
    if (this.perksOwned.has('last_stand') && !this.reviveUsed) {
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
  };

  private offerSkills(previous:Skill[] = []): void {
    const drawn = this.build.draw(previous);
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
      {name:'Ammo cache',category:'Supply',color:'#85cbff',detail:'Refill every weapon and grenade slot.',pick:()=>{this.weapons.resupplyAll();this.player.grenades=4;this.finishChoice();}},
      {name:'Fortify',category:'Supply',color:'#81e4c1',detail:'Restore health and gain 15 maximum HP for this run.',pick:()=>{this.player.setMaxHealth(this.player.maxHealth+15);this.player.health=this.player.maxHealth;this.finishChoice();}},
    ];
    choices.push(...supplies.slice(0,3-choices.length));
    const roll = !previous.length && this.points>=500 && this.build.draw(drawn).length===3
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
    const site=this.defenses.site(x,z,yaw,this.collision);
    if(!site){
      this.hud.showKillfeed(this.defenses.children.length>=6?'DEFENSE LIMIT · 6/6':'NEED CLEAR LEVEL GROUND AHEAD','#ffba72');
      return;
    }
    this.openChoice();
    this.panel.show('Field construction',
      this.points+' PTS · '+this.defenses.children.length+'/6 DEPLOYED · 1.8 M AHEAD',
      plans.map((plan,kind)=>({
        ...plan,category:plan.cost+' PTS'+(plan.cost>this.points?' · SHORT '+(plan.cost-this.points):''),
        pick:()=>{
          if(this.phase!=='choosing') return;
          if(this.points>=plan.cost){
            this.points-=plan.cost;
            this.defenses.deploy(kind,site,yaw);
            this.hud.showKillfeed(plan.name.toUpperCase()+' DEPLOYED',plan.color);
          } else this.hud.showKillfeed('INSUFFICIENT POINTS','#ffba72');
          this.finishChoice();
        },
      })),this.finishChoice);
  }

  private handleInteraction(): void {
    const interaction = this.getNearestInteraction();
    this.hud.setPrompt(interaction?.prompt ?? null);
    if (this.input.pressed('KeyF') && interaction) {
      interaction.action();
    }
  }

  private setGridLighting(): void {
    const {status,lamps} = this.builtMap!.expansion;
    status.color.setHex(this.grid.online ? 0x76ffcc : 0xff4828);
    for (const lamp of lamps) {
      lamp.color.setHex(this.grid.online ? 0x97edff : 0xff5422);
      lamp.intensity = this.grid.online ? 34 : 7;
    }
  }

  private restorePower(): void {
    this.grid.start(this.wave);
    this.setGridLighting();
    this.unlockDoor('east_gate');
    this.audio.play('purchase');
    this.hud.showKillfeed('POWER RESTORED — PERKS, REFORGE & TRIAGE ONLINE', '#88ffcd');
  }

  private getNearestInteraction(): { prompt: string; action: () => void } | null {
    const px = this.player.x;
    const pz = this.player.z;
    const op=this.operation;
    const target=op?.target(this.wave);
    if (op && target && Math.hypot(px-target.x,pz-target.z)<2.1) {
      if (op.extraction==='approach') return {prompt:'[F] CALL PICKUP · HOLD 90 SECONDS',action:()=>{
        op.extraction='assault';
        this.weapons.resupplyAll();
        this.hud.showKillfeed('PICKUP CACHE · AMMO REFILLED','#85ffdc');
        this.waveActive=true;
        this.approaches.reset();
        this.spawnTimer=0;
        this.hud.showWaveBanner('INBOUND','Stay inside the helipad ring');
      }};
      if (op.extraction==='none') return {prompt:'[F] '+target.label.toUpperCase(),action:()=>{
        if (target.x===generator.x && target.z===generator.z && !this.grid.online) this.restorePower();
        op.complete(this.wave,this.waveActive);
      }};
    }
    const candidates: Array<{ prompt: string; action: () => void; dist: number }> = [];

    const consider = (dist: number, prompt: string, action: () => void): void => {
      if (dist < 2.6) candidates.push({ prompt, action, dist });
    };

    const atGenerator = Math.hypot(px-generator.x,pz-generator.z);
    const atHospital = Math.hypot(px-hospital.x,pz-hospital.z);
    if (!this.grid.online) {
      if (pz > 15) consider(atGenerator, '[F] START GENERATOR', () => this.restorePower());
      if (this.grid.commissioned) consider(atHospital, '[F] RESET GRID', () => this.restorePower());
    } else {
      const available = this.grid.canTreat(this.wave);
      consider(atHospital, available ? '[F] TRIAGE — HEAL & RESTOCK GRENADES' : 'TRIAGE RECHARGING', () => {
        if (!this.grid.treat(this.wave)) return;
        this.player.health = this.player.maxHealth;
        this.player.grenades = 4;
        this.audio.play('purchase');
        this.hud.showKillfeed('TREATED — GRENADES RESTOCKED','#88ffcd');
      });
    }

    for (const [id, b] of this.barricades) {
      if (!b.alive || b.hp >= b.maxHp) continue;
      const def = b.def;
      const box = this.collision.dynamicBox(id);
      if (!box) continue;
      const cx = (box.minX + box.maxX) / 2;
      const cz = (box.minZ + box.maxZ) / 2;
      const d = Math.hypot(px - cx, pz - cz);
      consider(d, `[F] REPAIR ${def.label} (+10)`, () => this.repairBarricade(id));
    }

    for (const [id, d] of this.doors) {
      if (d.unlocked) continue;
      const dd = Math.hypot(px - d.def.x, pz - d.def.z);
      if (id === 'east_gate') {
        consider(dd, 'EAST SHUTTER — START GENERATOR', () => {});
        continue;
      }
      const afford = this.points >= d.def.cost;
      consider(dd, `[F] UNLOCK ${d.def.label} (${d.def.cost})${afford ? '' : ' — DENIED'}`, () => this.unlockDoor(id));
    }

    for (const st of OUTPOST_13.stations) {
      const group = this.builtMap!.stationGroups.get(st.id);
      if (!group) continue;
      const d = Math.hypot(px - group.position.x, pz - group.position.z);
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
          prompt = afford ? '[F] RESUPPLY AMMO (500)' : '[F] RESUPPLY AMMO — DENIED';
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

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.dist - b.dist);
    return { prompt: candidates[0].prompt, action: candidates[0].action };
  }

  private canAfford(st: StationDef): boolean {
    if (st.type === 'ammo') return this.points >= 500;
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
        this.points -= 500;
        this.weapons.resupplyAll();
        this.player.grenades = Math.min(this.player.grenades + 1, 4);
        this.audio.play('purchase');
        this.hud.showKillfeed('AMMO RESUPPLY', '#7fb069');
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
    const pick = weighted[Math.floor(Math.random() * weighted.length)];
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

  private repairBarricade(id: string): void {
    const b = this.barricades.get(id);
    if (!b || !b.alive) return;
    b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.5);
    this.addPoints(10, 10);
    this.audio.play('purchase', { volume: 0.5 });
    this.hud.showKillfeed(`REPAIRED ${b.def.label} (+10)`, '#7fb069');
  }

  private unlockDoor(id: string, free=false): void {
    const d = this.doors.get(id);
    if (!d || d.unlocked || (!free && this.points < d.def.cost)) return;
    if (!free) this.points -= d.def.cost;
    d.unlocked = true;
    this.collision.setDynamicActive(id, false);
    this.refreshGeometry();
    const mesh = this.builtMap!.doorMeshes.get(id);
    if (mesh) {
      mesh.visible = false;
    }
    this.audio.play('door_unlock', { pos: new THREE.Vector3(d.def.x, 1.5, d.def.z) });
    this.hud.showKillfeed(!free && d.def.cost ? `${d.def.label} UNLOCKED (-${d.def.cost})` : `${d.def.label} OPEN`, '#7fb069');
  }

  private handleBarricadeBreak(bid: string, dmg: number): void {
    const b = this.barricades.get(bid);
    if (!b || !b.alive) return;
    b.hp -= dmg;
    const box = this.collision.dynamicBox(bid);
    const cx = box ? (box.minX + box.maxX) / 2 : b.def.x;
    const cz = box ? (box.minZ + box.maxZ) / 2 : b.def.z;
    if (b.hp <= 0) {
      b.alive = false;
      this.collision.setDynamicActive(bid, false);
      this.nav.resetCost(aabbFromBarricade(b.def));
      this.nav.markDirty();
      this.nav.computeFlow(this.player.x, this.player.z);
      const mesh = this.builtMap!.barricadeMeshes.get(bid);
      if (mesh) {
        mesh.rotation.z = Math.PI / 2;
        mesh.position.y = 0.25;
      }
      this.particles.impactSparks(cx, 1.2, cz, 0, 1, 0);
      this.audio.play('barricade_break', { pos: new THREE.Vector3(cx, 1.2, cz) });
    } else {
      this.audio.play('impact', { pos: new THREE.Vector3(cx, 1.2, cz), volume: 0.5 });
    }
  }

  // --- Explosions -------------------------------------------------------------------

  private explodeGrenade(pos: THREE.Vector3,mine=false): void {
    const radius=4.5*(1+0.2*this.build.rank('demolition'));
    this.blastCover(pos,radius,300);
    this.particles.explosion(pos.x, pos.y, pos.z);
    this.audio.play('explosion', { pos: pos });
    for (const z of this.zombies.debugInfo()) {
      const d = Math.hypot(z.x - pos.x, z.z - pos.z, floorAt(z.x,z.z) - pos.y);
      if (d >= radius) continue;
      // A mine fires at 1.6 m. Keep its triggering shambler in the lethal core
      // even at the late-wave health cap, then taper to zero at the edge.
      const falloff=mine ? Math.max(0,d-1.6)/(radius-1.6) : d/radius;
      this.zombies.damage(z.id,200*(1-falloff),false,pos.x,pos.z,false);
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
    this.audio.play('explosion', { pos: pos });
    for (const z of this.zombies.debugInfo()) {
      const d = Math.hypot(z.x - pos.x, z.z - pos.z, floorAt(z.x,z.z) - pos.y);
      if (d < 4) this.zombies.damage(z.id, 300 * (1 - d / 4), false, pos.x, pos.z, false);
    }
    const pd = Math.hypot(pos.x - this.player.x, pos.z - this.player.z);
    if (pd < 3.5) {
      this.player.takeDamage(40 * (1 - pd / 3.5), pos.x, pos.z);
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
        this.weapons.resupplyAll();
        this.player.grenades = Math.min(this.player.grenades + 2, 4);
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
    if (!this.debugEnabled) return;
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
    this.player.sensitivity = BASE_SENSITIVITY * this.settings.sensitivity;
    this.player.setFOV(this.settings.fov);
    this.player.camera.userData.baseFov = this.settings.fov;
    this.audio.setVolumes(this.settings.masterVolume, this.settings.musicVolume, this.settings.sfxVolume);
    if(this.appliedGraphics!==this.settings.graphics) this.applyGraphicsPreset();
    this.applyComfort();
  }

  // --- Cleanup ------------------------------------------------------------------------------

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.resize);
    this.panel.close();
    this.input.dispose();
    this.audio.stop();
    this.particles.dispose();
    this.renderer.dispose();
  }
}
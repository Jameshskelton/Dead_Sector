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

export type GamePhase = 'menu' | 'playing' | 'paused' | 'gameover';

const SIM_DT = 1 / 60;
const INTERMISSION = 12;
const BARREL_ID_BASE = 1_000_000;
const FLOW_RECOMPUTE_INTERVAL = 0.5;

interface BarricadeState {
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
  onGameOver: (stats: { wave: number; kills: number; headshots: number; points: number; duration: number }) => void;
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
  private runStartTime = 0;

  private barricades = new Map<string, BarricadeState>();
  private doors = new Map<string, DoorState>();
  private barrels: BarrelState[] = [];
  private waveTimer = 0;
  private waveActive = false;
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
  private spitProjectiles: Array<{ pos: THREE.Vector3; vel: THREE.Vector3; active: boolean }> = [];
  private callbacks: GameCallbacks;
  private flickerBase = new Map<string, number>();
  private crateSpinning = false;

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
    this.hud = new HUD();
    this.collision = new CollisionWorld();
    this.nav = new NavigationGrid(OUTPOST_13.perimeter.minX - 10, OUTPOST_13.perimeter.minZ - 10, OUTPOST_13.perimeter.maxX + 10, OUTPOST_13.perimeter.maxZ + 10);
    this.player = new Player(window.innerWidth / window.innerHeight, this.settings.fov);
    this.player.camera.userData.baseFov = this.settings.fov;
    this.player.sensitivity = BASE_SENSITIVITY * this.settings.sensitivity;
    this.particles = new ParticleSystem(this.scene, profile.maxParticles);
    this.powerups = new PowerUpManager(this.scene);

    this.weapons = new WeaponSystem({
      onHit: (id, dmg, isHead, point) => this.handleHit(id, dmg, isHead, point),
      onFire: (soundId, origin) => this.audio.play(soundId, { pos: origin }),
      onMuzzleFlash: (origin, _dir, color) => {
        const fwd = this.player.camera.getWorldDirection(new THREE.Vector3());
        this.particles.muzzleFlash(
          origin.x + fwd.x * 0.3, origin.y + fwd.y * 0.3, origin.z + fwd.z * 0.3,
          fwd.x, fwd.y, fwd.z, color,
        );
      },
      onTracer: (from, to, color) => this.particles.tracer(from.x, from.y, from.z, to.x, to.y, to.z, color),
      onShell: () => { /* casings handled as sparks on impact; skip explicit shell mesh */ },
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
      onZombieKilled: (id, wasHead, isMelee, pos) => this.handleZombieKilled(id, wasHead, isMelee, pos),
      onBreakBarricade: (bid, dmg) => this.handleBarricadeBreak(bid, dmg),
      onSpit: (from, to) => this.spawnSpit(from, to),
      onGroan: (pos) => this.audio.play('groan', { pos, volume: 0.45 }),
      onFootstep: (pos, sprint) => this.audio.play('zombie_footstep', { pos, volume: sprint ? 0.28 : 0.14 }),
      onScream: (pos) => {
        this.audio.play('scream', { pos });
        this.hud.showKillfeed('SCREAMER!', '#ff8844');
      },
    }, this.scene);

    this.buildWorld();
    this.applyGraphicsPreset();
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
    this.moon = moon;

    for (const w of map.walls) {
      this.collision.addStatic(aabbFromWall(w));
      this.nav.markBlocked(aabbFromWall(w));
    }
    for (const d of map.doors) {
      const box = aabbFromDoor(d);
      this.collision.addDynamic({ ...box, id: d.id, active: true });
      this.doors.set(d.id, { def: d, unlocked: false });
      this.nav.markBlocked(box);
    }
    for (const b of map.barricades) {
      const box = aabbFromBarricade(b);
      this.collision.addDynamic({ ...box, id: b.id, active: true });
      this.nav.markCost(box, BARRICADE_COST);
      this.barricades.set(b.id, { def: b, hp: b.maxHp, maxHp: b.maxHp, alive: true });
    }
    for (const p of this.builtMap.propColliders) {
      // Rotate the half-extents by the prop's yaw so the collision box
      // matches the visible footprint (e.g. a truck rotated 90 degrees).
      const c = Math.abs(Math.cos(p.rot));
      const s = Math.abs(Math.sin(p.rot));
      const hx = c * p.hx + s * p.hz;
      const hz = s * p.hx + c * p.hz;
      const box = { minX: p.x - hx, maxX: p.x + hx, minZ: p.z - hz, maxZ: p.z + hz, minY: 0, maxY: 3 };
      this.collision.addStatic(box);
      this.nav.markBlocked(box);
    }
    this.barrels = [];
    let barrelId = 0;
    for (const p of map.props) {
      if (p.type === 'barrel') {
        this.barrels.push({ pos: new THREE.Vector3(p.x, 0.5, p.z), alive: true, id: BARREL_ID_BASE + barrelId++ });
      }
    }
    for (const fl of this.builtMap.flickerLights) {
      this.flickerBase.set(fl.light.uuid, fl.baseIntensity);
    }
    for (let i = 0; i < 4; i++) {
      this.spitProjectiles.push({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), active: false });
    }
  }

  private applyGraphicsPreset(): void {
    const p = graphicsProfileFor(this.settings.graphics);
    this.renderer.shadowMap.enabled = p.shadowsEnabled;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, p.pixelRatio));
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
    document.body.classList.toggle('grain', this.settings.filmGrain);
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

  start(): void {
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
    this.runStartTime = performance.now();
  }

  private resetRun(): void {
    this.points = 0;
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
    this.crateSpinning = false;

    this.player.reset(OUTPOST_13.playerStart.x, OUTPOST_13.playerStart.z, OUTPOST_13.playerStart.yaw);
    this.player.setMaxHealth(100);
    this.player.invulnerable = false;
    this.player.speedMult = 1;
    this.player.staminaMult = 1;
    this.weapons.reset(this.player, this.collision, () => this.getHitboxes());
    this.weapons.reloadSpeedMult = 1;
    this.weapons.fireRateMult = 1;
    this.weapons.damageMult = 1;
    this.zombies.clearAll();
    this.powerups.clear();
    for (const sp of this.spitProjectiles) sp.active = false;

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
        mesh.position.x = d.def.x;
        mesh.rotation.set(0, 0, 0);
      }
    }
    this.nav.markDirty();
    this.nav.computeFlow(this.player.x, this.player.z);

    for (const b of this.barrels) b.alive = true;

    this.hud.setPerks([]);
    this.hud.setPowerUps([]);
    this.hud.setWave(0);
    this.hud.setZombiesRemaining(0);
    this.hud.setPoints(0);
    this.hud.setHealth(this.player.health, this.player.maxHealth);
    this.hud.setWeapon(this.weapons.snapshot());
    this.hud.setGrenades(this.player.grenades);
    this.hud.setPrompt(null);
    this.hud.showRevive(null);
  }

  pause(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.callbacks.onPhaseChange(this.phase);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  resume(): void {
    if (this.phase !== 'paused') return;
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
    this.start();
  }

  quitToMenu(): void {
    this.phase = 'menu';
    this.callbacks.onPhaseChange(this.phase);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.zombies.clearAll();
    this.hud.setHudVisible(false);
    this.hud.setPrompt(null);
  }

  private gameOver(): void {
    this.phase = 'gameover';
    this.callbacks.onPhaseChange(this.phase);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.hud.setPrompt(null);
    this.hud.showRevive(null);
    const stats = {
      wave: this.wave,
      kills: this.kills,
      headshots: this.headshots,
      points: this.points,
      duration: (performance.now() - this.runStartTime) / 1000,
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
        while (this.accumulator >= SIM_DT && steps < 5) {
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
    this.fpsSamples.push(dt);
    if (this.fpsSamples.length > 60) this.fpsSamples.shift();
    if (this.debugEnabled && this.fpsSamples.length % 15 === 0) {
      const avg = this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length;
      const info = this.renderer.info;
      this.hud.updateDebug({
        fps: 1 / avg,
        frameMs: avg * 1000,
        zombieCount: this.zombies.activeCount,
        drawCalls: info.render.calls,
        triangles: info.render.triangles,
        particles: this.particles.activeParticleCount,
      });
    }
  }

  private updateVisuals(dt: number): void {
    this.time += dt;
    // Flicker lights
    for (const fl of this.builtMap!.flickerLights) {
      const base = this.flickerBase.get(fl.light.uuid) ?? fl.baseIntensity;
      const flick = fl.min + (base - fl.min) * (0.75 + 0.25 * Math.sin(this.time * fl.speed + fl.phase));
      fl.light.intensity = flick;
    }
    this.particles.update(dt);
    this.hud.update(dt);
    this.audio.update(dt, this.player.health);
  }

  // --- Core update --------------------------------------------------------------

  private update(dt: number): void {
    this.flowTimer += dt;
    if (this.doubleCreditsTimer > 0) this.doubleCreditsTimer -= dt;
    if (this.adrenalineTimer > 0) {
      this.adrenalineTimer -= dt;
      if (this.adrenalineTimer <= 0 && this.perksOwned.has('marathon')) this.player.speedMult = 1.15;
      else if (this.adrenalineTimer <= 0) this.player.speedMult = 1;
    }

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
    this.handleInteraction();
    // Zombies
    this.zombies.update(dt, {
      playerX: this.player.x,
      playerZ: this.player.z,
      nav: this.nav,
      collision: this.collision,
      barricadeBoxes: Array.from(this.barricades.entries())
        .map(([id, b]) => ({ id, box: this.collision.dynamicBox(id), alive: b.alive }))
        .filter((e): e is { id: string; box: DynamicBox; alive: boolean } => !!e.box),
      time: this.time,
    });
    this.perf.zombies = performance.now() - t;
    t = performance.now();
    // Flow field recompute
    if (this.flowTimer >= FLOW_RECOMPUTE_INTERVAL) {
      this.flowTimer = 0;
      this.nav.computeFlow(this.player.x, this.player.z);
    }
    this.perf.flow = performance.now() - t;
    t = performance.now();
    // Waves
    this.updateWaves(dt);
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
    this.hud.setZombiesRemaining(this.waveActive ? this.spawnBudget + this.zombies.activeCount : 0);
    this.input.endFrame();
    this.audio.setMusicIntensity(Math.min(1, this.wave / 25));
    this.perf.other = performance.now() - t;
  }

  // --- Waves --------------------------------------------------------------------

  private waveCount(w: number): number {
    if (w <= 30) return Math.round(6 + (w - 1) * ((350 - 6) / 29));
    return Math.round(350 * (1 + (w - 30) * 0.08));
  }

  private waveComposition(w: number): string[] {
    const queue: string[] = [];
    if (w >= 15 && w % 5 === 0) {
      const bosses = 1 + Math.floor(w / 25);
      for (let i = 0; i < bosses; i++) queue.push('abomination');
    }
    const weights: Array<[string, number]> = [
      ['shambler', 100],
      ['runner', w >= 3 ? 60 : 0],
      ['armored', w >= 5 ? 30 : 0],
      ['crawler', w >= 6 ? 40 : 0],
      ['brute', w >= 8 ? 15 : 0],
      ['screamer', w >= 10 ? 20 : 0],
    ];
    const total = weights.reduce((a, [, wt]) => a + wt, 0);
    // Cache the target count — queue.length changes as we push, so a live
    // bound would stop at ~half the intended number.
    const wanted = Math.max(0, this.waveCount(w) - queue.length);
    for (let i = 0; i < wanted; i++) {
      let r = Math.random() * total;
      for (const [id, wt] of weights) {
        r -= wt;
        if (r <= 0) {
          queue.push(id);
          break;
        }
      }
    }
    for (let i = queue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [queue[i], queue[j]] = [queue[j], queue[i]];
    }
    return queue;
  }

  private updateWaves(dt: number): void {
    if (!this.waveActive) {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) this.startWave();
      return;
    }
    const cap = Math.min(100, 15 + this.wave * 3);
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.spawnBudget > 0 && this.zombies.activeCount < cap) {
      this.spawnTimer = Math.max(0.4, 1.4 - this.wave * 0.04);
      this.spawnNextZombie();
    }
    if (this.spawnBudget === 0 && this.zombies.activeCount === 0) {
      this.waveActive = false;
      this.waveTimer = INTERMISSION;
      this.audio.play('wave_start', { volume: 0.4 });
      this.hud.showWaveBanner(`WAVE ${this.wave} COMPLETE`);
    }
  }

  private startWave(): void {
    this.wave++;
    this.waveActive = true;
    this.spawnBudget = this.waveCount(this.wave);
    this.spawnQueue = this.waveComposition(this.wave);
    this.spawnTimer = 0.5;
    this.hud.setWave(this.wave);
    const isSupply = this.wave % 10 === 0;
    this.hud.showWaveBanner(isSupply ? `WAVE ${this.wave} — SUPPLY DROP` : `WAVE ${this.wave}`);
    this.audio.play('wave_start');
    if (isSupply) {
      this.powerups.forceSpawn('resupply', this.player.x + 6, this.player.z + 6);
    }
  }

  private spawnNextZombie(): void {
    const id = this.spawnQueue.pop();
    if (!id) return;
    const spawns = OUTPOST_13.spawns;
    let best = spawns[0];
    let bestDist = -1;
    for (let tries = 0; tries < 6; tries++) {
      const s = spawns[Math.floor(Math.random() * spawns.length)];
      const d = Math.hypot(s.x - this.player.x, s.z - this.player.z);
      if (d > 25 && d > bestDist) {
        bestDist = d;
        best = s;
      }
    }
    const hpScale = Math.min(3, 1 + this.wave * 0.04);
    const speedScale = Math.min(1.5, 1 + this.wave * 0.01);
    this.zombies.spawn(id, best.x, best.z, hpScale, speedScale);
    this.spawnBudget--;
  }

  // --- Hit / kill handling --------------------------------------------------------

  private getHitboxes(): HitboxEntry[] {
    const boxes = this.zombies.getHitboxes();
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

  private handleHit(id: number, dmg: number, isHead: boolean, point: THREE.Vector3, isMelee = false): void {
    if (id >= BARREL_ID_BASE) {
      const barrel = this.barrels.find((b) => b.id === id);
      if (barrel && barrel.alive) {
        barrel.alive = false;
        this.explodeBarrel(barrel.pos);
      }
      return;
    }
    const wasKilled = this.zombies.damage(id, dmg, isHead, point.x, point.z, isMelee);
    if (!wasKilled) {
      this.addPoints(10, 10);
      this.hud.showHitmarker(isHead);
      this.particles.bloodBurst(point.x, point.y, point.z, isHead);
      if (isHead) this.audio.play('headshot', { pos: point, volume: 0.4 });
    }
  }

  private handleZombieKilled(id: number, wasHead: boolean, isMelee: boolean, pos: THREE.Vector3): void {
    this.kills++;
    if (wasHead) this.headshots++;
    this.particles.bloodBurst(pos.x, pos.y + 1, pos.z, wasHead);
    this.particles.bloodDecal(pos.x, pos.z, 1.2);

    const info = this.zombies.debugInfo().find((z) => z.id === id);
    let reward = 60;
    let label = '+60';
    let color = '#ffcc22';
    if (info) {
      const def = ARCHETYPES[info.def];
      if (def.isBoss) {
        reward = 1500; label = 'BOSS +1500'; color = '#ff4422';
      } else if (isMelee) {
        reward = 130; label = 'MELEE +130'; color = '#ff8844';
      } else if (wasHead) {
        reward = 100; label = 'HEADSHOT +100'; color = '#ff5555';
      } else if (def.elite) {
        reward = 250; label = 'ELITE +250'; color = '#aa88ff';
      }
    } else if (isMelee) {
      reward = 130; label = 'MELEE +130'; color = '#ff8844';
    } else if (wasHead) {
      reward = 100; label = 'HEADSHOT +100'; color = '#ff5555';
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

  private handleInteraction(): void {
    const interaction = this.getNearestInteraction();
    this.hud.setPrompt(interaction?.prompt ?? null);
    if (this.input.pressed('KeyF') && interaction) {
      interaction.action();
    }
  }

  private getNearestInteraction(): { prompt: string; action: () => void } | null {
    const px = this.player.x;
    const pz = this.player.z;
    const candidates: Array<{ prompt: string; action: () => void; dist: number }> = [];

    const consider = (dist: number, prompt: string, action: () => void): void => {
      if (dist < 2.6) candidates.push({ prompt, action, dist });
    };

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
      const afford = this.points >= d.def.cost;
      consider(dd, `[F] UNLOCK ${d.def.label} (${d.def.cost})${afford ? '' : ' — DENIED'}`, () => this.unlockDoor(id));
    }

    for (const st of OUTPOST_13.stations) {
      const group = this.builtMap!.stationGroups.get(st.id);
      if (!group) continue;
      const d = Math.hypot(px - group.position.x, pz - group.position.z);
      const afford = this.canAfford(st);
      const action = (): void => this.useStation(st, afford);
      let prompt = '';
      switch (st.type) {
        case 'wallbuy': {
          const w = WEAPONS[st.weapon!];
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
          prompt = next ? afford ? `[F] REFORGE (${next.cost})` : `[F] REFORGE (${next.cost}) — DENIED` : '[F] REFORGE — MAXED';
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
        this.hud.setPerks(Array.from(this.perksOwned).map((id) => ({ name: PERKS[id].name, color: PERKS[id].color })));
        break;
      }
      case 'reforge': {
        const tier = this.weapons.reforgeCurrent();
        if (tier >= 0) {
          this.points -= REFORGE_TIERS[tier - 1].cost;
          this.audio.play('purchase');
          this.hud.showKillfeed(`REFORGED — TIER ${tier}`, '#ffd34d');
        }
        break;
      }
      case 'crate': {
        if (this.crateSpinning) return;
        this.points -= 1500;
        this.crateSpinning = true;
        this.audio.play('door_unlock', { volume: 0.5 });
        setTimeout(() => this.resolveMysteryCrate(), 2000);
        break;
      }
    }
  }

  private resolveMysteryCrate(): void {
    this.crateSpinning = false;
    const pool = ['mp5', 'm4', 'ak47', 'shotgun', 'lmg', 'marksman', 'plasma'];
    const weighted = [...pool, ...pool.slice(0, 6)]; // plasma weighted lower
    const pick = weighted[Math.floor(Math.random() * weighted.length)];
    this.weapons.addWeapon(pick);
    this.audio.play('powerup');
    this.hud.showKillfeed(`MYSTERY: ${WEAPONS[pick].name}`, '#ff88ff');
  }

  private applyPerk(perkId: string): void {
    switch (perkId) {
      case 'iron_blood':
        this.player.setMaxHealth(150);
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

  private unlockDoor(id: string): void {
    const d = this.doors.get(id);
    if (!d || d.unlocked || this.points < d.def.cost) return;
    this.points -= d.def.cost;
    d.unlocked = true;
    this.collision.setDynamicActive(id, false);
    this.nav.resetCost(aabbFromDoor(d.def));
    this.nav.markDirty();
    this.nav.computeFlow(this.player.x, this.player.z);
    const mesh = this.builtMap!.doorMeshes.get(id);
    if (mesh) {
      mesh.position.x += d.def.w * 0.9;
    }
    this.audio.play('door_unlock', { pos: new THREE.Vector3(d.def.x, 1.5, d.def.z) });
    this.hud.showKillfeed(`${d.def.label} UNLOCKED (-${d.def.cost})`, '#7fb069');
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

  private explodeGrenade(pos: THREE.Vector3): void {
    this.particles.explosion(pos.x, pos.y, pos.z);
    this.audio.play('explosion', { pos: pos });
    for (const z of this.zombies.debugInfo()) {
      const d = Math.hypot(z.x - pos.x, z.z - pos.z);
      if (d < 4.5) this.zombies.damage(z.id, 200 * (1 - d / 4.5), false, pos.x, pos.z, false);
    }
    for (const b of this.barrels) {
      if (!b.alive) continue;
      const d = Math.hypot(b.pos.x - pos.x, b.pos.z - pos.z);
      if (d < 4.5) {
        b.alive = false;
        this.explodeBarrel(b.pos);
      }
    }
  }

  private explodeBarrel(pos: THREE.Vector3): void {
    this.particles.barrelExplosion(pos.x, pos.y, pos.z);
    this.audio.play('explosion', { pos: pos });
    for (const z of this.zombies.debugInfo()) {
      const d = Math.hypot(z.x - pos.x, z.z - pos.z);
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
        b.alive = false;
        this.explodeBarrel(b.pos);
      }
    }
  }

  // --- Spit projectiles -----------------------------------------------------------------

  private spawnSpit(from: THREE.Vector3, to: THREE.Vector3): void {
    const sp = this.spitProjectiles.find((s) => !s.active);
    if (!sp) return;
    sp.active = true;
    sp.pos.copy(from);
    sp.vel.copy(to.clone().sub(from).normalize()).multiplyScalar(18);
    this.audio.play('spit', { pos: from });
  }

  private updateSpit(dt: number): void {
    const playerEye = new THREE.Vector3(this.player.x, this.player.position.y + 1, this.player.z);
    for (const sp of this.spitProjectiles) {
      if (!sp.active) continue;
      sp.vel.y -= 6 * dt;
      const step = sp.vel.length() * dt;
      sp.pos.addScaledVector(sp.vel, dt);
      if (sp.pos.distanceTo(playerEye) < 0.8) {
        sp.active = false;
        this.player.takeDamage(15, sp.pos.x, sp.pos.z);
        this.hud.damageFlash();
        this.particles.bloodBurst(sp.pos.x, sp.pos.y, sp.pos.z, false);
        continue;
      }
      if (sp.pos.y < 0.1) {
        sp.active = false;
        this.particles.impactSparks(sp.pos.x, 0.1, sp.pos.z, 0, 1, 0);
        continue;
      }
      const dir = sp.vel.clone().normalize();
      const wallHit = this.collision.raycast(sp.pos, dir, step + 0.2);
      if (wallHit.dist <= step + 0.1) {
        sp.active = false;
        this.particles.impactSparks(sp.pos.x, sp.pos.y, sp.pos.z, wallHit.normal?.x ?? 0, wallHit.normal?.y ?? 1, wallHit.normal?.z ?? 0);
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
      this.zombies.killAllStandard();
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
    this.applyGraphicsPreset();
  }

  // --- Cleanup ------------------------------------------------------------------------------

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.resize);
    this.input.dispose();
    this.audio.stop();
    this.particles.dispose();
    this.renderer.dispose();
  }
}
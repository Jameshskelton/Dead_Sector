import { floorAt, inMercy, mercyX } from '../world/Elevation';
import * as THREE from 'three';
import type { InputState } from '../core/Input';
import type { CollisionWorld } from '../world/Collision';

const PLAYER_RADIUS = 0.35;
const STAND_HEIGHT = 1.7;
const CROUCH_HEIGHT = 1.15;
const EYE_STAND = 1.62;
const EYE_CROUCH = 1.05;
const WALK_SPEED = 5.2;
const SPRINT_SPEED = 7.8;
const CROUCH_SPEED = 2.6;

/** Tuned base mouse sensitivity (radians per pixel). The settings slider is a multiplier on this. */
export const BASE_SENSITIVITY = 0.0022;
const ACCEL = 42;
const FRICTION = 12;
const GRAVITY = -24;
const JUMP_VELOCITY = 7.6;
const SPRINT_DRAIN = 20;
const STAMINA_REGEN = 15;
const REGEN_DELAY = 6;
const REGEN_RATE = 12;
const INVULN_TIME = 0.9;

export interface PlayerSnapshot {
  x: number; z: number; yaw: number; health: number; maxHealth: number;
  stamina: number; grenades: number; crouching: boolean; sprinting: boolean;
  grounded: boolean; invuln: boolean; lastDamageDir: { x: number; z: number } | null;
}

export class Player {
  readonly camera: THREE.PerspectiveCamera;
  readonly position = new THREE.Vector3(); // feet position
  yaw = 0;
  pitch = 0;
  private recovery = 0;
  private lateralRecovery = 0;
  private returnRate = 10;
  aim = 0;
  adsSensitivity = 1;
  vel = new THREE.Vector3();
  grounded = false;
  private crouching = false;
  private sprinting = false;
  private exhausted=false;
  private jumpBuffer=0;
  private eye=EYE_STAND;
  get staminaPoints(){return this.stamina;}
  get staminaFraction(){return this.stamina/this.maxStamina;}
  get winded(){return this.exhausted;}
  private stamina = 100;
  private maxStamina = 100;
  reducedMotion=false;
  private bobPhase = 0;
  private bobAmp = 0;
  wounded=false;
  recoveryCap=1;
  recoveryRate=1;
  health = 100;
  maxHealth = 100;
  grenades = 2;
  lastDamageTime = -99;
  private lastDamageDir: { x: number; z: number } | null = null;
  private invulnUntil = 0;
  private time = 0;
  invulnerable = false;
  dead = false;
  // Perk modifiers (set by PerkSystem)
  speedMult = 1;
  staminaMult = 1;
  sensitivity = BASE_SENSITIVITY;
  // Movement state flags for HUD
  isSprinting = false;
  isCrouching = false;

  get x(): number {
    return this.position.x;
  }

  get z(): number {
    return this.position.z;
  }

  restoreStamina(amount:number) {
    this.stamina = Math.min(this.maxStamina,this.stamina+amount);
  }

  grantInvulnerability(seconds: number): void {
    this.invulnUntil = this.time + seconds;
  }

  constructor(aspect: number, fov: number) {
    this.camera = new THREE.PerspectiveCamera(fov, aspect, 0.05, 220);
  }

  reset(x: number, z: number, yaw: number): void {
    this.position.set(x, 0, z);
    this.yaw = yaw;
    this.pitch = this.recovery = this.lateralRecovery = this.aim = 0;
    this.vel.set(0, 0, 0);
    this.health = this.maxHealth;
    this.stamina = this.maxStamina;
    this.exhausted=this.isSprinting=this.isCrouching=this.sprinting=false;
    this.jumpBuffer=this.bobAmp=this.bobPhase=0;
    this.eye=EYE_STAND;
    this.grenades = 2;
    this.grounded = true;
    this.crouching = false;
    this.invulnUntil = 0;
    this.dead = false;
    this.time = 0;
    this.lastDamageTime = -99;
    this.lastDamageDir = null;
  }

  get eyeHeight(): number {
    return this.eye;
  }

  applyRecoil(pitchDeg: number, yawRad: number, rate = 10): void {
    this.returnRate = rate;
    const kick = Math.min(THREE.MathUtils.degToRad(pitchDeg), Math.PI / 2 - 0.05 - this.pitch);
    this.pitch += kick;
    this.recovery += kick;
    this.lateralRecovery += yawRad;
    this.yaw += yawRad;
  }

  setMaxHealth(v: number): void {
    this.maxHealth = v;
    this.health = Math.min(this.health, v);
  }

  setFOV(fov: number): void {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  spendStamina(amount:number){
    if(this.stamina<amount)return false;
    this.stamina-=amount;
    if(this.stamina===0)this.exhausted=true;
    return true;
  }

  update(dt: number, input: InputState, collision: CollisionWorld, restrained=false): void {
    this.time += dt;

    // --- Look ---
    const halfDegree = Math.PI / 360;
    const zoom = Math.tan(this.camera.fov * halfDegree) /
      Math.tan((this.camera.userData.baseFov ?? this.camera.fov) * halfDegree);
    const sens = this.sensitivity * zoom * THREE.MathUtils.lerp(1, this.adsSensitivity, this.aim);
    this.yaw -= input.mouse.dx * sens;
    // Manual pull-down consumes the outstanding climb to avoid dipping below target.
    this.recovery = Math.max(0, this.recovery - Math.max(0, input.mouse.dy * sens));
    const decay = 1 - Math.exp(-dt * this.returnRate);
    const recovered = this.recovery * decay;
    this.yaw -= this.lateralRecovery * decay;
    this.lateralRecovery *= 1 - decay;
    this.recovery -= recovered;
    this.pitch -= input.mouse.dy * sens + recovered;
    this.pitch = Math.max(-Math.PI / 2 + 0.05, Math.min(Math.PI / 2 - 0.05, this.pitch));

    // --- Crouch ---
    this.crouching = input.isDown('ControlLeft') || input.isDown('KeyC');

    // --- Sprint ---
    const eyeTarget=this.crouching?EYE_CROUCH:EYE_STAND;
    this.eye=this.reducedMotion?eyeTarget:THREE.MathUtils.damp(this.eye,eyeTarget,18,dt);
    if(this.stamina>=25) this.exhausted=false;
    const wantSprint = !restrained && input.isDown('ShiftLeft') && !this.crouching && !input.aiming && !input.mouse.left && !this.exhausted;
    this.sprinting = wantSprint && this.stamina > 0 && this.isMovingForward(input);
    if (this.sprinting) {
      this.stamina = Math.max(0, this.stamina - SPRINT_DRAIN * dt * this.staminaMult);
      if(this.stamina===0) this.exhausted=true;
    } else {
      this.stamina = Math.min(this.maxStamina, this.stamina + STAMINA_REGEN * dt * this.staminaMult);
    }
    this.isSprinting = this.sprinting;
    this.isCrouching = this.crouching;

    // --- Desired movement direction (camera-relative) ---
    let mx = 0;
    let mz = 0;
    if (input.isDown('KeyW')) mz += 1;
    if (input.isDown('KeyS')) mz -= 1;
    if (input.isDown('KeyA')) mx -= 1;
    if (input.isDown('KeyD')) mx += 1;
    if(restrained){
      mx=mz=this.vel.x=this.vel.z=0;
    }
    const moving = mx !== 0 || mz !== 0;
    if (moving) {
      const len = Math.hypot(mx, mz);
      mx /= len;
      mz /= len;
      // yaw convention: forward = -z rotated by yaw
      const sin = Math.sin(this.yaw);
      const cos = Math.cos(this.yaw);
      const dx = mx * cos - mz * sin;
      const dz = -mx * sin - mz * cos;
      const speed = (this.sprinting ? SPRINT_SPEED : this.crouching ? CROUCH_SPEED : WALK_SPEED) * this.speedMult;
      const accel=ACCEL*(this.grounded?1:0.32);
      // Accelerate toward desired velocity
      const targetVx = dx * speed;
      const targetVz = dz * speed;
      this.vel.x += THREE.MathUtils.clamp(targetVx - this.vel.x, -accel * dt, accel * dt);
      this.vel.z += THREE.MathUtils.clamp(targetVz - this.vel.z, -accel * dt, accel * dt);
    } else {
      // Friction
      const f = Math.max(0, 1 - FRICTION * dt*(this.grounded?1:0.1));
      this.vel.x *= f;
      this.vel.z *= f;
      if (Math.abs(this.vel.x) < 0.01) this.vel.x = 0;
      if (Math.abs(this.vel.z) < 0.01) this.vel.z = 0;
    }

    // --- Jump ---
    this.jumpBuffer=restrained?0:input.pressed('Space')?0.12:Math.max(0,this.jumpBuffer-dt);
    if (this.jumpBuffer>0 && this.grounded && !this.crouching) {
      this.jumpBuffer=0;
      this.vel.y = JUMP_VELOCITY;
      this.grounded = false;
    }

    // --- Gravity ---
    this.vel.y += GRAVITY * dt;

    // --- Integrate + collide ---
    const prevX = this.position.x;
    const prevZ = this.position.z;
    this.position.x += this.vel.x * dt;
    this.position.z += this.vel.z * dt;
    this.position.y += this.vel.y * dt;

    const height = this.crouching ? CROUCH_HEIGHT : STAND_HEIGHT;
    const resolved = collision.resolve(this.position.x, this.position.y, this.position.z, PLAYER_RADIUS, height, prevX, prevZ);
    if(Math.abs(resolved.x-this.position.x)>1e-6) this.vel.x=0;
    if(Math.abs(resolved.z-this.position.z)>1e-6) this.vel.z=0;
    this.position.x = resolved.x;
    this.position.z = resolved.z;

    const floor = floorAt(this.position.x, this.position.z);
    if (this.grounded || this.position.y <= floor) {
      this.position.y = floor;
      this.vel.y = 0;
      this.grounded = true;
    }

    // Hard clamp inside perimeter (safety net against tunneling)
    const ward=inMercy(prevX);
    this.position.x = THREE.MathUtils.clamp(this.position.x,ward?mercyX-25.4:-46,ward?mercyX+25.4:46);
    this.position.z = THREE.MathUtils.clamp(this.position.z,ward?-51.4:-38,ward?39.4:38);

    // --- Camera bob ---
    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    const targetAmp = this.grounded && horizSpeed > 0.5 ? Math.min(1, horizSpeed / SPRINT_SPEED) : 0;
    this.bobAmp += (targetAmp - this.bobAmp) * Math.min(1, dt * 8);
    if(this.reducedMotion) this.bobAmp=0;
    this.bobPhase += dt * (6 + horizSpeed * 1.1);
    const bobY = Math.sin(this.bobPhase * 2) * 0.035 * this.bobAmp;
    const bobX = Math.cos(this.bobPhase) * 0.02 * this.bobAmp;

    // --- Health regen ---
    this.invulnerable = this.time < this.invulnUntil;
    const ceiling=this.maxHealth*this.recoveryCap;
    if (!this.wounded && this.time - this.lastDamageTime > REGEN_DELAY && this.health < ceiling && !this.dead) {
      this.health = Math.min(ceiling, this.health + REGEN_RATE * this.recoveryRate * dt);
    }

    // --- Apply to camera ---
    this.camera.position.set(
      this.position.x + bobX,
      this.position.y + this.eyeHeight + bobY,
      this.position.z,
    );
    this.camera.rotation.set(0, 0, 0);
    this.camera.rotateY(this.yaw);
    const breath = this.reducedMotion ? 0 : this.aim * (this.crouching ? .00045 : .001);
    this.camera.rotateX(this.pitch + Math.sin(this.time * 2.2) * breath);
    this.camera.rotateY(Math.sin(this.time * 1.1) * breath * .5);
  }

  private isMovingForward(input: InputState): boolean {
    return input.isDown('KeyW') && !input.isDown('KeyS');
  }

  takeDamage(amount: number, fromX: number, fromZ: number): boolean {
    if (this.invulnerable || this.dead) return false;
    this.health -= amount;
    this.invulnerable=true;
    this.invulnUntil = this.time + INVULN_TIME;
    this.lastDamageTime = this.time;
    this.lastDamageDir = { x: fromX - this.position.x, z: fromZ - this.position.z };
    if (this.health <= 0) {
      this.health = 0;
      this.dead = true;
    }
    return true;
  }

  consumeLastDamageDir(): { x: number; z: number } | null {
    const d = this.lastDamageDir;
    this.lastDamageDir = null;
    return d;
  }

  snapshot(): PlayerSnapshot {
    return {
      x: this.position.x, z: this.position.z, yaw: this.yaw,
      health: this.health, maxHealth: this.maxHealth,
      stamina: this.stamina, grenades: this.grenades,
      crouching: this.isCrouching, sprinting: this.isSprinting,
      grounded: this.grounded, invuln: this.invulnerable,
      lastDamageDir: this.lastDamageDir,
    };
  }
}
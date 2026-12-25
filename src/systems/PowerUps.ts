import { floorAt } from '../world/Elevation';
import * as THREE from 'three';

export type PowerUpKind = 'resupply' | 'double_credits' | 'critical_mass' | 'shockwave' | 'repair' | 'adrenaline';

export const POWERUP_INFO: Record<PowerUpKind, { name: string; color: number; duration: number }> = {
  resupply: { name: 'Full Resupply', color: 0x44aaff, duration: 0 },
  double_credits: { name: 'Double Credits', color: 0xffcc22, duration: 30 },
  critical_mass: { name: 'Critical Mass', color: 0xff4422, duration: 0 },
  shockwave: { name: 'Shockwave', color: 0x88ccff, duration: 0 },
  repair: { name: 'Emergency Repair', color: 0x44ff88, duration: 0 },
  adrenaline: { name: 'Adrenaline', color: 0xff88ff, duration: 20 },
};

const POWERUP_KINDS: PowerUpKind[] = ['resupply', 'double_credits', 'critical_mass', 'shockwave', 'repair', 'adrenaline'];

interface PowerUpInstance {
  kind: PowerUpKind;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  time: number;
  collected: boolean;
}

export class PowerUpManager {
  private active: PowerUpInstance[] = [];
  private spawnTimer = 20; // seconds until next random spawn
  private scene: THREE.Scene;
  private geometry: THREE.CylinderGeometry;
  private spawnFn: () => PowerUpKind;

  constructor(scene: THREE.Scene, spawnFn?: () => PowerUpKind) {
    this.scene = scene;
    this.geometry = new THREE.CylinderGeometry(0.35, 0.35, 0.12, 12);
    this.spawnFn = spawnFn ?? (() => POWERUP_KINDS[Math.floor(Math.random() * POWERUP_KINDS.length)]);
  }

  /** Update spawns and pickup detection. Returns collected kinds this frame. */
  update(dt: number, playerX: number, playerZ: number, onCollect: (kind: PowerUpKind) => void): PowerUpKind[] {
    const collected: PowerUpKind[] = [];

    // Spawn logic: ensure 1-2 on map, spawn every ~25s otherwise
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.active.length < 2) {
      this.spawnTimer = 22 + Math.random() * 15;
      this.spawnAt(playerX + (Math.random() - 0.5) * 30, playerZ + (Math.random() - 0.5) * 30);
    }

    for (let i = this.active.length - 1; i >= 0; i--) {
      const pu = this.active[i];
      pu.time += dt;
      // Rotate + hover
      pu.mesh.rotation.y += dt * 2;
      pu.mesh.position.y = pu.pos.y + 0.35 + Math.sin(pu.time * 3) * 0.08;
      // Pickup: within 1.3m
      const d = Math.hypot(playerX - pu.pos.x, playerZ - pu.pos.z);
      if (d < 1.3 && !pu.collected) {
        pu.collected = true;
        collected.push(pu.kind);
        onCollect(pu.kind);
        this.scene.remove(pu.mesh);
        this.active.splice(i, 1);
        continue;
      }
      // Expire after 45s
      if (pu.time > 45) {
        this.scene.remove(pu.mesh);
        this.active.splice(i, 1);
      }
    }

    return collected;
  }

  private spawnAt(x: number, z: number, forcedKind?: PowerUpKind): void {
    const kind = forcedKind ?? this.spawnFn();
    const info = POWERUP_INFO[kind];
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: info.color });
    const disc = new THREE.Mesh(this.geometry, mat);
    group.add(disc);
    // Glow ring
    const ringGeo = new THREE.TorusGeometry(0.45, 0.03, 6, 20);
    const ringMat = new THREE.MeshBasicMaterial({ color: info.color, transparent: true, opacity: 0.6 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    group.add(ring);
    const light = new THREE.PointLight(info.color, 1.5, 6);
    group.add(light);
    group.position.set(x, 0.35, z);
    this.scene.add(group);
    this.active.push({ kind, mesh: group, pos: new THREE.Vector3(x, floorAt(x,z), z), time: 0, collected: false });
  }

  /** Force-spawn a specific power-up near the player (debug / guaranteed drops). */
  forceSpawn(kind: PowerUpKind, x: number, z: number): void {
    this.spawnAt(x, z, kind);
  }

  clear(): void {
    for (const pu of this.active) this.scene.remove(pu.mesh);
    this.active = [];
    this.spawnTimer = 20;
  }

  get activeCount(): number {
    return this.active.length;
  }
}
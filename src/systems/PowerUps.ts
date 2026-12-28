import {safePickup} from '../world/RunLayout';
import {CELL_SIZE,type NavigationGrid} from './Navigation';
import type {CollisionWorld} from '../world/Collision';
import { floorAt } from '../world/Elevation';
import * as THREE from 'three';

export type PowerUpKind = 'resupply' | 'double_credits' | 'critical_mass' | 'shockwave' | 'repair' | 'adrenaline';

export const POWERUP_INFO: Record<PowerUpKind, { name: string; color: number; duration: number }> = {
  resupply: { name: 'Field Resupply', color: 0x44aaff, duration: 0 },
  double_credits: { name: 'Double Credits', color: 0xffcc22, duration: 30 },
  critical_mass: { name: 'Critical Mass', color: 0xff4422, duration: 0 },
  shockwave: { name: 'Shockwave', color: 0x88ccff, duration: 0 },
  repair: { name: 'Emergency Repair', color: 0x44ff88, duration: 0 },
  adrenaline: { name: 'Adrenaline', color: 0xff88ff, duration: 20 },
};

const POWERUP_KINDS: PowerUpKind[] = ['resupply', 'double_credits', 'critical_mass', 'shockwave', 'repair', 'adrenaline'];

const DROP_CHANCE=0.05;
const MAX_ACTIVE=2;
const DROP_RADIUS=3;

interface PowerUpInstance {
  kind: PowerUpKind;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  time: number;
}

export class PowerUpManager {
  private active: PowerUpInstance[] = [];
  private pool=new Map<PowerUpKind,THREE.Group[]>();
  private geometry=new THREE.CylinderGeometry(0.35, 0.35, 0.12, 12);

  constructor(private scene:THREE.Scene,private nav:NavigationGrid,private collision:CollisionWorld,
    private random:()=>number=Math.random){}

  private recycle(pu:PowerUpInstance){
    pu.mesh.removeFromParent();
    if(!this.pool.has(pu.kind))this.pool.set(pu.kind,[]);
    this.pool.get(pu.kind)!.push(pu.mesh);
  }

  /** Update pickup detection and expiry. Returns collected kinds this frame. */
  update(dt: number, playerX: number, playerZ: number, onCollect: (kind: PowerUpKind) => void): PowerUpKind[] {
    const collected: PowerUpKind[] = [];

    for (let i = this.active.length - 1; i >= 0; i--) {
      const pu = this.active[i];
      pu.time += dt;
      // Rotate + hover
      pu.mesh.rotation.y += dt * 2;
      pu.mesh.position.y = pu.pos.y + 0.35 + Math.sin(pu.time * 3) * 0.08;
      // Pickup: within 1.3m
      const d = Math.hypot(playerX - pu.pos.x, playerZ - pu.pos.z);
      if (d < 1.3 && this.collision.clearSegment(playerX,floorAt(playerX,playerZ)+.52,playerZ,
          pu.pos.x-playerX,pu.pos.y-floorAt(playerX,playerZ),pu.pos.z-playerZ)) {
        collected.push(pu.kind);
        onCollect(pu.kind);
        this.recycle(pu);
        this.active.splice(i, 1);
        continue;
      }
      // Expire after 45s
      if (pu.time >= 45) {
        this.recycle(pu);
        this.active.splice(i, 1);
      }
    }

    return collected;
  }

  /** Roll once per confirmed kill, keeping the reward close to the body. */
  skipKill=false;
  onKill(x:number,z:number){
    if(this.skipKill){this.skipKill=false;return;}
    if(this.active.length>=MAX_ACTIVE || this.random()>=DROP_CHANCE)return;
    const nav=this.nav;
    const col=Math.floor((x-nav.minX)/CELL_SIZE),row=Math.floor((z-nav.minZ)/CELL_SIZE);
    const radius=Math.ceil(DROP_RADIUS/CELL_SIZE);
    let best=Infinity;
    let point:{x:number;z:number}|undefined;
    for(let v=Math.max(0,row-radius);v<=Math.min(nav.rows-1,row+radius);v++){
      for(let u=Math.max(0,col-radius);u<=Math.min(nav.cols-1,col+radius);u++){
        const p=nav.cellCenter(v*nav.cols+u);
        const distance=(x-p.x)**2+(z-p.z)**2;
        if(distance>DROP_RADIUS**2||distance>=best||!safePickup(nav,p.x,p.z))continue;
        if(this.active.some(a=>Math.hypot(a.pos.x-p.x,a.pos.z-p.z)<2.1))continue;
        if(!this.collision.clearSegment(x,floorAt(x,z)+.5,z,p.x-x,floorAt(p.x,p.z)-floorAt(x,z),p.z-z))continue;
        best=distance;
        point=p;
      }
    }
    if(!point)return;
    x=point.x;
    z=point.z;
    const kind=POWERUP_KINDS[Math.floor(this.random()*POWERUP_KINDS.length)];
    const group=this.pool.get(kind)?.pop()??this.buildPickup(kind);
    const y=floorAt(x,z);
    group.position.set(x,y+.35,z);
    this.scene.add(group);
    this.skipKill=true;
    this.active.push({kind,mesh:group,pos:new THREE.Vector3(x,y,z),time:0});
  }

  private buildPickup(kind:PowerUpKind){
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
    const canvas=document.createElement('canvas');
    canvas.width=384;canvas.height=96;
    const ctx=canvas.getContext('2d')!;
    ctx.fillStyle='#0b1114';
    ctx.fillRect(0,0,384,96);
    ctx.fillStyle='#'+info.color.toString(16).padStart(6,'0');
    ctx.fillRect(0,0,384,7);
    ctx.font='bold 38px monospace';
    ctx.textAlign='center';
    ctx.fillText(info.name.toUpperCase(),192,65,364);
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    const tag=new THREE.Sprite(new THREE.SpriteMaterial({map,depthWrite:false}));
    tag.position.y=.55;tag.scale.set(1.33,.33,1);
    group.add(tag);
    return group;
  }

  clear(): void {
    this.skipKill=false;
    for (const pu of this.active) this.recycle(pu);
    this.active = [];
  }

  get pickups(){return this.active as readonly PowerUpInstance[];}

  get activeCount(): number {
    return this.active.length;
  }
}
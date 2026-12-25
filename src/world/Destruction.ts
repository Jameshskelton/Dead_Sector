import * as THREE from 'three';
import type { CollisionWorld, AABB } from './Collision';
import type { NavigationGrid } from '../systems/Navigation';
import { floorAt } from './Elevation';

interface Cover {
  hp:number;
  max:number;
  mesh:THREE.Object3D;
  box:AABB;
}

export function distanceToBox(p:THREE.Vector3,b:AABB) {
  return Math.hypot(Math.max(0,b.minX-p.x,p.x-b.maxX),
    Math.max(0,b.minY-p.y,p.y-b.maxY), Math.max(0,b.minZ-p.z,p.z-b.maxZ));
}

export class Destruction {
  private targets = new Map<string,Cover>();
  private chunks = new THREE.InstancedMesh(new THREE.BoxGeometry(),
    new THREE.MeshLambertMaterial({color:0xa58a64}),128);
  private debris = Array.from({length:128},()=>({
    mesh:new THREE.Object3D(),vel:new THREE.Vector3(),life:0,
  }));
  private index = 0;
  changed = false;

  constructor(scene:THREE.Scene,private world:CollisionWorld,
    private onBreak:(point:THREE.Vector3,id:string)=>void) {
    this.chunks.frustumCulled=false;
    this.chunks.count=0;
    scene.add(this.chunks);
  }

  add(id:string,box:AABB,mesh:THREE.Object3D,hp:number) {
    const target={...box,id,active:true,breakable:true};
    this.targets.set(id,{box:target,mesh,hp,max:hp});
    this.world.addDynamic(target);
  }

  snapshot(){return [...this.targets].map(([id,t])=>({id,hp:t.hp}));}
  restore(data:ReturnType<Destruction['snapshot']>){
    for(const {id,hp} of data){
      const t=this.targets.get(id);
      if(!t)continue;
      t.hp=hp;
      t.mesh.visible=hp>0;
      this.world.setDynamicActive(id,hp>0);
    }
  }

  mark(nav:NavigationGrid) {
    for(const t of this.targets.values()) if(t.hp>0) nav.markSolid(t.box);
    this.changed=false;
  }

  reset() {
    this.chunks.count=this.index=0;
    for(const [id,t] of this.targets) {
      t.mesh.visible=true;
      t.hp=t.max;
      this.world.setDynamicActive(id,true);
    }
    this.changed=true;
  }

  hit(id:string,damage:number) {
    const t=this.targets.get(id);
    if(!t || t.hp<=0) return;
    t.hp-=damage;
    if(t.hp>0) return;
    t.mesh.visible=false;
    this.world.setDynamicActive(id,false);
    this.changed=true;
    const b=t.box;
    if(b.material==='glass'){
      this.onBreak(new THREE.Vector3((b.minX+b.maxX)/2,1.4,(b.minZ+b.maxZ)/2),id);
      return;
    }
    for(let i=0;i<18;i++) {
      const d=this.debris[this.index++%this.debris.length];
      d.life=1+Math.random();
      d.mesh.position.set(THREE.MathUtils.randFloat(b.minX,b.maxX),
        THREE.MathUtils.randFloat(b.minY,b.maxY),THREE.MathUtils.randFloat(b.minZ,b.maxZ));
      d.mesh.scale.set(0.12+Math.random()*0.28,0.07,0.14);
      d.vel.set(Math.random()*6-3,1+Math.random()*4,Math.random()*6-3);
    }
    this.onBreak(new THREE.Vector3((b.minX+b.maxX)/2,b.maxY/2,(b.minZ+b.maxZ)/2),id);
  }

  blast(p:THREE.Vector3,radius:number,damage:number) {
    for(const [id,t] of this.targets)
      if(t.hp>0 && distanceToBox(p,t.box)<=radius) this.hit(id,damage);
  }

  update(dt:number) {
    if(!dt) return;
    let count=0;
    for(const d of this.debris) {
      if(d.life<=0) continue;
      d.life-=dt;
      const p=d.mesh.position;
      d.vel.y-=12*dt;
      p.addScaledVector(d.vel,dt);
      const floor=floorAt(p.x,p.z)+0.05;
      if(p.y<floor) {p.y=floor; d.vel.multiplyScalar(0.35);d.vel.y*=-1;}
      d.mesh.rotation.set(d.life*6,d.life*4,d.life*3);
      if(d.life<0.35) d.mesh.scale.multiplyScalar(Math.exp(-dt*9));
      d.mesh.updateMatrix();
      this.chunks.setMatrixAt(count++,d.mesh.matrix);
    }
    this.chunks.count=count;
    if(count) this.chunks.instanceMatrix.needsUpdate=true;
  }
}

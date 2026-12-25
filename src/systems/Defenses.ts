import * as THREE from 'three';
import { floorAt } from '../world/Elevation';
import type { CollisionWorld } from '../world/Collision';
import type { ZombieSystem } from '../entities/Zombies';
import type { ParticleSystem } from './Particles';

export const plans = [
  {name:'Razor wire',cost:350,color:'#78f4dc',uses:40,detail:'Slows and cuts ordinary infected within 1.6 m. Holds for 40 hits.'},
  {name:'Proximity mine',cost:500,color:'#ff925f',uses:1,detail:'Detonates on contact. Blasts enemies within 4.5 m and breaks cover.'},
  {name:'Sentry',cost:1250,color:'#ffda72',uses:60,detail:'Tracks the nearest visible infected within 14 m. Carries 60 rounds.'},
];
const cube=new THREE.BoxGeometry();
const steel=new THREE.MeshStandardMaterial({color:0x415052});
const lamps=plans.map(p=>new THREE.MeshBasicMaterial({color:p.color}));

function model(kind:number) {
  const root=new THREE.Group();
  function box(x:number,y:number,z:number,w:number,h:number,d:number,lit=false){
    const part=new THREE.Mesh(cube,lit?lamps[kind]:steel);
    part.position.set(x,y,z);
    part.scale.set(w,h,d);
    root.add(part);
    return part;
  }
  if(kind===0) {
    for(const x of [-0.55,0.55]) box(x,0.25,0,0.08,0.5,0.08);
    for(const side of [-1,1]) box(0,0.26,0,1.2,0.035,0.035,true).rotation.z=side*0.32;
    for(let i=-2;i<=2;i++) box(i*0.2,0.25,0,0.035,0.33,0.035).rotation.z=0.5;
  } else {
    box(0,0.08,0,0.55,0.16,0.55);
    box(0,0.17,0,0.3,0.04,0.3,true);
    if(kind===2) {
      box(0,0.45,0,0.12,0.7,0.12);
      box(0,0.82,0,0.4,0.32,0.46);
      box(0,0.84,0.38,0.12,0.12,0.45);
      box(0,0.95,0.24,0.23,0.055,0.04,true);
    }
  }
  return root;
}

export class Defenses extends THREE.Group {
  private units:{mesh:THREE.Group;kind:number;uses:number;cooldown:number}[]=[];
  reset(){ this.clear(); this.units=[]; }

  snapshot(){
    return this.units.map(({mesh,uses,kind})=>({kind,uses,x:mesh.position.x,z:mesh.position.z,yaw:mesh.rotation.y}));
  }
  restore(data:ReturnType<Defenses['snapshot']>){
    this.reset();
    for(const u of data){
      this.deploy(u.kind,new THREE.Vector3(u.x,floorAt(u.x,u.z),u.z),u.yaw);
      this.units[this.units.length-1].uses=u.uses;
    }
  }

  site(x:number,z:number,yaw:number,world:CollisionWorld){
    if(this.units.length>=6) return;
    const dx=-Math.sin(yaw)*1.8,dz=-Math.cos(yaw)*1.8;
    const y=floorAt(x,z);
    if(!world.clearSegment(x,y+0.3,z,dx,0,dz)) return;
    x+=dx; z+=dz;
    if(this.units.some(u=>Math.hypot(u.mesh.position.x-x,u.mesh.position.z-z)<1.5)) return;
    for(const a of [-0.65,0,0.65]) for(const b of [-0.65,0,0.65]){
      if(floorAt(x+a,z+b)!==y || !world.clearSegment(x,y+0.15,z,a,0,b)) return;
    }
    return new THREE.Vector3(x,y,z);
  }

  deploy(kind:number,point:THREE.Vector3,yaw:number){
    const mesh=model(kind);
    mesh.position.copy(point);
    mesh.rotation.y=yaw;
    this.add(mesh);
    this.units.push({mesh,kind,uses:plans[kind].uses,cooldown:0});
  }

  update(dt:number,horde:ZombieSystem,world:CollisionWorld,fx:ParticleSystem,explode:(p:THREE.Vector3)=>void){
    for(let i=this.units.length-1;i>=0;i--){
      const u=this.units[i];
      if((u.cooldown-=dt)>0) continue;
      u.cooldown=0.15;
      const p=u.mesh.position;
      const target=horde.nearestVisible(p,u.kind===2?14:1.6,world,u.kind===0);
      if(!target) continue;
      if(u.kind===1) explode(p);
      else {
        if(u.kind===0){
          target.speedMod=0.32;
          target.speedModTimer=1.1;
          u.cooldown=0.45;
        } else {
          horde.noise(p,'sentry',world);
          const q=target.pos;
          u.mesh.rotation.y=Math.atan2(q.x-p.x,q.z-p.z);
          fx.tracer(p.x,p.y+0.84,p.z,q.x,q.y+0.85,q.z,0xffda72);
          u.cooldown=0.22;
        }
        horde.damage(target.id,u.kind===0?24:52,false,p.x,p.z);
      }
      if(--u.uses===0){this.remove(u.mesh);this.units.splice(i,1);}
    }
  }
}

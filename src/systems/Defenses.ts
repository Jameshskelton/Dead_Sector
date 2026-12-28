import * as THREE from 'three';
import { floorAt } from '../world/Elevation';
import type { CollisionWorld } from '../world/Collision';
import type { ZombieSystem } from '../entities/Zombies';
import type { ParticleSystem } from './Particles';

export const plans = [
  {name:'Barbed wire',scrap:2,cost:350,color:'#78f4dc',uses:40,detail:'Slows and cuts ordinary infected within 1.6 m. Holds for 40 hits.'},
  {name:'Tripwire explosive',scrap:4,cost:500,color:'#ff925f',uses:1,detail:'Detonates on contact. Blasts enemies within 4.5 m and breaks cover.'},
  {name:'Sentry',scrap:3,cost:1250,color:'#ffda72',uses:60,detail:'Tracks the nearest visible infected within 14 m. Carries 60 rounds.'},
  {name:'Signal lure',scrap:1,cost:250,color:'#83caff',uses:6,detail:'Six radio pulses, three seconds apart. Draws infected that have lost sight of you.'},
  {name:'Noise trap',scrap:1,cost:0,color:'#ffd385',uses:8,detail:'Rings when an infected comes within 5 m. Eight warnings.'},
  {name:'Portable floodlight',scrap:3,cost:0,color:'#fff5d1',uses:90,detail:'Battery lamp. Runs for 90 combat seconds, including blackouts.'},
  {name:'Electrified barrier',scrap:5,cost:0,color:'#92d9ff',uses:30,detail:'Slows and shocks infected at close range. Requires grid power.'},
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
  if(kind===6||kind===1||kind===4){
    for(const x of [-.59,.59])box(x,.29,0,.06,.58,.07);
    box(0,.22,0,1.2,.015,.015,true);
    if(kind===6)for(const y of [.36,.5])box(0,y,0,1.2,.024,.024,true);
    if(kind===4)for(const x of [-.26,0,.26])box(x,.14,0,.08,.17,.075,true);
    if(kind===1)box(.5,.13,0,.21,.25,.15);
  }else if(kind===5){
    box(0,.08,0,.55,.16,.42);
    box(0,.7,0,.06,1.3,.06);
    box(0,1.38,0,.54,.32,.18);
    box(0,1.38,-.1,.46,.24,.04,true);
    const light=new THREE.SpotLight(0xffebc5,72,14,.76,.52,1.6);
    light.position.set(0,1.38,-.15);
    light.target.position.set(0,.45,-6);
    root.add(light,light.target);
  }else if(kind===0) {
    for(const x of [-0.55,0.55]) box(x,0.25,0,0.08,0.5,0.08);
    for(const side of [-1,1]) box(0,0.26,0,1.2,0.035,0.035,true).rotation.z=side*0.32;
    for(let i=-2;i<=2;i++) box(i*0.2,0.25,0,0.035,0.33,0.035).rotation.z=0.5;
  } else {
    box(0,0.08,0,0.55,0.16,0.55);
    box(0,0.17,0,0.3,0.04,0.3,true);
    if(kind===3){
      box(0,.36,0,.34,.4,.24);
      box(.11,.72,0,.025,.48,.025);
      box(.11,.96,0,.06,.06,.06,true);
      for(let i=0;i<3;i++)box(0,.32+i*.06,.126,.24,.022,.016,true);
    }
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
  get hasSentry(){return this.units.some(u=>u.kind===2);}
  reset(){ this.clear(); this.units=[]; }

  snapshot(){
    return this.units.map(({mesh,uses,kind,cooldown})=>({kind,uses,cooldown,x:mesh.position.x,z:mesh.position.z,yaw:mesh.rotation.y}));
  }
  restore(data:ReturnType<Defenses['snapshot']>){
    this.reset();
    for(const u of data){
      this.deploy(u.kind,new THREE.Vector3(u.x,floorAt(u.x,u.z),u.z),u.yaw);
      const unit=this.units[this.units.length-1];
      unit.uses=u.uses;
      unit.cooldown=u.cooldown??0;
    }
  }

  aimed(x:number,z:number,yaw:number,world:CollisionWorld){
    const y=floorAt(x,z);
    return this.units.find(({mesh})=>{
      const p=mesh.position,dx=p.x-x,dz=p.z-z,d=Math.hypot(dx,dz);
      return d<2.6&&Math.abs(p.y-y)<.45&&-Math.sin(yaw)*dx-Math.cos(yaw)*dz>d*.92&&
        world.clearSegment(x,y+.45,z,dx,0,dz);
    });
  }

  dismantle(unit:typeof this.units[number]){
    const index=this.units.indexOf(unit);
    if(index<0)return 0;
    this.units.splice(index,1);
    this.remove(unit.mesh);
    const plan=plans[unit.kind];
    return Math.floor(plan.cost*.25*unit.uses/plan.uses);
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

  wear(x:number,z:number,radius:number){
    for(const unit of this.units){
      const p=unit.mesh.position;
      if(Math.hypot(p.x-x,p.z-z)>radius)continue;
      unit.uses=Math.max(1,unit.uses-Math.ceil(plans[unit.kind].uses*.3));
    }
  }

  update(dt:number,horde:ZombieSystem,world:CollisionWorld,fx:ParticleSystem,explode:(p:THREE.Vector3)=>void,jammed=false,pulse?:(p:THREE.Vector3)=>void,engaged=true,powered=true,alarm?:(p:THREE.Vector3)=>void){
    for(let i=this.units.length-1;i>=0;i--){
      const u=this.units[i];
      if(u.kind===6){
        u.mesh.children.forEach(m=>{if((m as THREE.Mesh).material===lamps[6])m.visible=powered;});
        if(!powered)continue;
      }
      if((jammed&&u.kind===2)||(!engaged&&(u.kind===3||u.kind===5)))continue;
      if((u.cooldown-=dt)>0) continue;
      u.cooldown=0.15;
      const p=u.mesh.position;
      if(u.kind===5){
        u.cooldown=1;
      }else if(u.kind===3){
        u.cooldown=3;
        horde.noise(p,'generator',world);
        pulse?.(p);
      }else{
        const target=horde.nearestVisible(p,u.kind===2?14:u.kind===4?5:1.6,world,u.kind===0,u.kind===1?u.mesh.rotation.y:undefined);
        if(!target) continue;
        if(u.kind===4){alarm?.(p);u.cooldown=4;}
        else if(u.kind===1) explode(p);
        else {
          if(u.kind===0||u.kind===6){
            target.speedMod=u.kind===6?.12:.32;
            if(u.kind===6)fx.impactSparks(p.x,p.y+.4,p.z,0,1,0);
            target.speedModTimer=1.1;
            u.cooldown=0.45;
          } else {
            horde.noise(p,'sentry',world);
            const q=target.pos;
            u.mesh.rotation.y=Math.atan2(q.x-p.x,q.z-p.z);
            fx.tracer(p.x,p.y+0.84,p.z,q.x,q.y+0.85,q.z,0xffda72);
            u.cooldown=0.22;
          }
          horde.damage(target.id,u.kind===0?24:u.kind===6?95:52,false,p.x,p.z);
        }
      }
      if(--u.uses===0){this.remove(u.mesh);this.units.splice(i,1);}
    }
  }
}

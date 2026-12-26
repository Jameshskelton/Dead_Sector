import * as THREE from 'three';
import type { Zombie, ZombieCallbacks } from './Zombies';
import type { CollisionWorld } from '../world/Collision';
import { floorAt,inMercy } from '../world/Elevation';
import { bosses, patientZero, type BossSpec } from '../systems/Bosses';

const cube = new THREE.BoxGeometry();
const growth = new THREE.IcosahedronGeometry(1,0);
const iron = new THREE.MeshStandardMaterial({color:0x434d56,roughness:0.52});
const bone = new THREE.MeshLambertMaterial({color:0xc9baa0});
const leather = new THREE.MeshLambertMaterial({color:0x722c26});
const forms:BossSpec[] = [...bosses,patientZero];
const glow = forms.map(b=>new THREE.MeshBasicMaterial({color:b.color}));
const nestBase = new THREE.MeshLambertMaterial({color:0x542551,emissive:0x39112a});

function piece(parent:THREE.Object3D,material:THREE.Material,x:number,y:number,z:number,
  w:number,h:number,d:number,geo:THREE.BufferGeometry=cube) {
  const mesh = new THREE.Mesh(geo,material);
  mesh.scale.set(w,h,d);
  mesh.position.set(x,y,z);
  parent.add(mesh);
  return mesh;
}

function outfit(z:Zombie,spec:BossSpec) {
  const {root,armR,armL} = z.parts;
  const light = glow[forms.indexOf(spec)];
  const plates = new THREE.Group();
  root.add(plates);
  if (spec===bosses[0]) {
    piece(root,leather,0,1.03,0.22,0.65,1.02,0.08);
    piece(root,iron,0,1.77,0.17,0.42,0.35,0.15).userData.headshot=true;
    piece(root,light,0,1.83,0.255,0.33,0.04,0.02).userData.headshot=true;
    for (const x of [-0.1,0,0.1]) piece(root,bone,x,1.69,0.26,0.035,0.11,0.02).userData.headshot=true;
    piece(root,light,0,1.25,-0.24,0.24,0.52,0.08);
    piece(armR,leather,0,-0.86,0,0.085,0.09,0.95).userData.ignoreShots=true;
    piece(armR,iron,0,-1.1,0.28,0.09,0.48,0.45).userData.ignoreShots=true;
    piece(armR,bone,0,-1.35,0.28,0.1,0.055,0.46).userData.ignoreShots=true;
  } else if (spec===bosses[1]) {
    piece(root,bone,0,1.2,0.18,0.58,0.74,0.12);
    for (const side of [-1,1]) {
      piece(root,iron,side*0.4,1.66,-0.22,0.05,1.56,0.06);
      piece(root,light,side*0.4,2.15,-0.22,0.2,0.38,0.18);
      for (let i=0;i<3;i++)
        piece(root,light,side*(0.32+i*0.12),1.27+i*0.17,-0.21,0.21,0.23,0.24,growth);
    }
    piece(root,light,0,1.3,0.27,0.34,0.09,0.025);
    piece(root,light,0,1.3,0.27,0.09,0.34,0.025);
  } else {
    for (const side of [-1,1]) {
      piece(plates,iron,side*0.35,1.39,0.12,0.38,0.52,0.55).rotation.z=side*0.3;
      piece(side<0?armL:armR,leather,0,-0.65,0,0.26,0.48,0.25,growth);
      for (let i=0;i<3;i++)
        piece(root,bone,side*(0.31+i*0.1),1.6,-0.17,0.09,0.68-i*0.09,0.13).rotation.z=-side*(0.35+i*0.25);
    }
    piece(root,light,0,1.24,0.21,0.28,0.36,0.15,growth);
    piece(plates,iron,0,1.22,0.32,0.59,0.72,0.14);
    for (let i=0;i<3;i++) piece(plates,light,0,1.04+i*0.15,0.4,0.37,0.035,0.03);
  }
  return plates;
}

type Action = 'hunt'|'aim'|'charge'|'stunned'|'slam'|'volley'|'seed'|'manifest';
export class BossFight {
  private plates?:THREE.Group;
  private line = new THREE.Mesh(cube,new THREE.MeshBasicMaterial({color:0xff6139,transparent:true,opacity:0.48,depthWrite:false}));
  private ring = new THREE.Mesh(new THREE.RingGeometry(4.72,5,64),
    new THREE.MeshBasicMaterial({color:0xff512a,side:THREE.DoubleSide}));
  private nests = [-1,-2].map(id=>{
    const group = new THREE.Group();
    piece(group,nestBase,0,0.36,0,0.75,0.48,0.75,growth);
    piece(group,glow[1],0,0.77,0,0.44,0.59,0.44,growth);
    for(let i=0;i<6;i++)
      piece(group,bone,0.58*Math.cos(i),0.54,0.58*Math.sin(i),0.09,0.89,0.09).rotation.z=Math.cos(i)*0.45;
    return {id,group,hp:0};
  });
  private target = new THREE.Vector3();
  private heading = new THREE.Vector3();
  private timer = 0;
  private cooldown = 0;
  private nestLife = 0;
  private phase = 1;
  private manifestCd = 0;
  private actor?:Zombie;
  private spec:BossSpec = bosses[0];
  private action:Action = 'hunt';

  constructor(scene:THREE.Scene) {
    this.ring.rotation.x=-Math.PI/2;
    scene.add(this.line,this.ring,...this.nests.map(n=>n.group));
    this.reset();
  }

  reset() {
    this.actor=undefined;
    this.plates=undefined;
    this.line.visible=this.ring.visible=false;
    for(const n of this.nests) { n.hp=0; n.group.visible=false; }
    this.phase=1;
    this.cooldown=1.8;
    this.nestLife=this.timer=0;
    this.action='hunt';
  }

  start(z:Zombie,spec:BossSpec) {
    this.reset();
    this.actor=z;
    this.spec=spec;
    this.plates=outfit(z,spec);
  }

  get status() {
    const z=this.actor;
    if (!z) return null;
    const warning:Record<Action,string>={
      aim:'CHARGE  /  SIDESTEP',charge:'CHARGING',stunned:'STUNNED  /  SHOOT THE BACK',
      slam:'SLAM  /  LEAVE THE RING',volley:'ACID  /  MOVE',seed:'NESTS FORMING',manifest:'MANIFESTATION  /  RADIO DISTORTION',
      hunt:this.nests.some(n=>n.hp>0) ? 'DESTROY VIOLET NESTS' :
        this.phase===3 ? 'ENRAGED  /  TRIPLE VOLLEY' : this.phase===2 ? 'ARMOR SHATTERED' : this.spec.hint,
    };
    return {name:this.spec.name,health:z.hp,max:z.maxHp,color:this.spec.color,
      phase:this.phase,action:this.action,hint:warning[this.action]};
  }

  multiplier(z:Zombie,head:boolean,x:number,zPos:number) {
    if (z!==this.actor) return 1;
    if ((this.spec===bosses[2] || this.spec===patientZero) && this.phase===1 && !head) return 0.55;
    if (this.spec!==bosses[0]) return 1;
    const behind=(x-z.pos.x)*Math.sin(z.yaw)+(zPos-z.pos.z)*Math.cos(z.yaw)<0;
    return behind ? 2.5 : this.action==='stunned' ? 1.5 : 1;
  }

  hitboxes() {
    return this.nests.filter(n=>n.hp>0).map(n=>{
      const {x,y,z}=n.group.position;
      return {id:n.id,model:n.group,head:{x,y:y+1,z},body:[{x,y:y+0.55,z}],radius:0.65};
    });
  }

  damageNest(id:number,dmg:number) {
    const n=this.nests.find(item=>item.id===id);
    if (!n || n.hp<=0) return false;
    n.hp-=dmg;
    n.group.visible=n.hp>0;
    return n.hp<=0;
  }

  private plant(z:Zombie,world:CollisionWorld) {
    this.nestLife=14;
    for (const n of this.nests) {
      for (let i=0;i<10;i++) {
        const angle=z.yaw+(n.id===-1?1:-1)*(1+i*0.34);
        const dx=2.6*Math.sin(angle),dz=2.6*Math.cos(angle);
        const x=z.pos.x+dx,zz=z.pos.z+dz;
        if ((!inMercy(x)&&(Math.abs(x)>45 || Math.abs(zz)>37)) || Math.abs(floorAt(x,zz)-z.pos.y)>0.5) continue;
        if (!world.clearSegment(z.pos.x,z.pos.y+0.5,z.pos.z,dx,0,dz)) continue;
        const resolved=world.resolve(x,z.pos.y,zz,0.65,1,x,zz);
        if (resolved.x!==x || resolved.z!==zz) continue;
        n.hp=160;
        n.group.position.set(x,floorAt(x,zz),zz);
        n.group.visible=true;
        break;
      }
    }
  }

  // Return true while the special move owns motion instead of the flow field.
  update(dt:number,player:THREE.Vector3,world:CollisionWorld,events:ZombieCallbacks):boolean {
    const z=this.actor;
    if (!z) return false;
    this.phase = (this.spec===bosses[2] || this.spec===patientZero) ? (z.hp<=z.maxHp*0.32?3:z.hp<=z.maxHp*0.67?2:1) : 1;
    if (this.plates) this.plates.visible=this.phase===1;
    this.nestLife-=dt;
    for(const n of this.nests) {
      if(n.hp<=0) continue;
      const p=n.group.position;
      if(this.nestLife<=0 || p.distanceTo(z.pos)>12) {n.hp=0;n.group.visible=false;continue;}
      if (world.clearSegment(p.x,p.y+0.8,p.z,z.pos.x-p.x,z.pos.y-p.y,z.pos.z-p.z)) {
        z.hp=Math.min(z.maxHp,z.hp+dt*18);
        events.onLink?.(p,z.pos);
      }
    }
    this.cooldown-=dt;
    this.manifestCd-=dt;
    this.timer-=dt;
    const delta=player.clone().sub(z.pos);
    const distance=delta.length();
    if (this.action==='hunt') {
      if (this.cooldown>0 || z.state==='attack' || distance>19 ||
          !world.clearSegment(z.pos.x,z.pos.y+1,z.pos.z,delta.x,delta.y,delta.z,this.spec===bosses[0])) return false;
      this.target.copy(player);
      this.heading.copy(delta).setY(0).normalize();
      z.yaw=Math.atan2(delta.x,delta.z);
      this.timer=1.2;
      if (this.spec===bosses[0]) {
        if(distance<3 || Math.abs(delta.y)>1.2) return false;
        this.action='aim';
        this.line.visible=true;
        this.line.scale.set(1.65,0.035,16);
        this.line.position.copy(z.pos).addScaledVector(this.heading,8);
        this.line.position.y+=0.06;
        this.line.rotation.y=z.yaw;
      } else if (this.spec===patientZero && this.phase===3 && this.manifestCd<=0) {
        this.action='manifest';
        this.ring.visible=true; this.ring.position.copy(z.pos); this.ring.position.y+=0.06;
      } else if (this.spec===bosses[1] && this.nestLife<=0) {
        this.action='seed';
      } else if ((this.spec===bosses[2] || this.spec===patientZero) && distance<5.8) {
        this.action='slam';
        this.ring.visible=true;
        this.ring.position.copy(z.pos);
        this.ring.position.y+=0.06;
      } else {
        this.action='volley';
      }
    } else if (this.action==='charge') {
      const step=dt*13;
      const next=z.pos.clone().addScaledVector(this.heading,step);
      events.onSmash?.(next,1.05,350);
      const resolved=world.resolve(next.x,next.y,next.z,0.45,1.7,z.pos.x,z.pos.z);
      const impact=Math.hypot(resolved.x-next.x,resolved.z-next.z)>0.001 ||
        (!inMercy(next.x)&&(Math.abs(next.x)>54 || Math.abs(next.z)>46));
      if (!impact) {
        z.pos.copy(next);
        z.pos.y=floorAt(next.x,next.z);
      }
      const hit=player.distanceTo(z.pos)<1.3 && world.clearSegment(z.pos.x,z.pos.y+1,z.pos.z,delta.x,delta.y,delta.z);
      if (hit) events.onAttackPlayer(z.id,35,z.pos.x,z.pos.z);
      if (impact || hit || this.timer<=0) {
        this.action='stunned';
        this.timer=impact ? 3.2 : 1.85;
      }
    } else if(this.timer<=0) {
      this.line.visible=this.ring.visible=false;
      if(this.action==='aim') {
        this.action='charge';
        this.timer=16/13;
        return true;
      }
      if(this.action==='manifest') {
        this.manifestCd=6;
        const from=z.pos.clone().setY(z.pos.y+1.8);
        for(let i=0;i<5;i++) {
          const offset=i-2;
          events.onSpit(from,new THREE.Vector3(this.target.x+this.heading.z*offset*1.6,
            this.target.y+1,this.target.z-this.heading.x*offset*1.6));
        }
      } else if(this.action==='slam') {
        events.onSmash?.(z.pos,5,300);
        if(distance<=5 && world.clearSegment(z.pos.x,z.pos.y+1,z.pos.z,delta.x,delta.y,delta.z))
          events.onAttackPlayer(z.id,42,z.pos.x,z.pos.z);
      } else if(this.action==='seed') this.plant(z,world);
      else if(this.action==='volley') {
        const from=z.pos.clone().setY(z.pos.y+1.8);
        const count=this.phase===3 ? 3 : 1;
        for(let i=0;i<count;i++) {
          const offset=i-(count-1)/2;
          events.onSpit(from,new THREE.Vector3(this.target.x+this.heading.z*offset*1.6,
            this.target.y+1,this.target.z-this.heading.x*offset*1.6));
        }
      }
      this.action='hunt';
      this.cooldown=this.phase===3 ? 2.5 : 4.5;
      z.attackCooldown=1;
    }
    return true;
  }
}

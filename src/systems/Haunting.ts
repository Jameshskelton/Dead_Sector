import * as T from 'three';
import {randomStream} from '../core/SeededRandom';
import {buildCorpse} from '../entities/Corpse';
import {landings} from '../world/MercyData';
import {floorAt,inMercy,mercyX,sectorAt} from '../world/Elevation';
import type {CollisionWorld} from '../world/Collision';

type WindowSite={alive:boolean;def:{label:string;x:number;z:number;axis:string}};
type Cue='footstep'|'far_rifle'|'door_pound';
type Play=(cue:Cue,at:T.Vector3)=>void;

// Private random stream. Phantom sounds never enter infected perception.
export class Haunting extends T.Group {
  allowed=false;
  canRise=false;
  private random=randomStream(1);
  private remaining=0;
  private timer=0;
  private next=0;
  private steps=0;
  private stride=0;
  private sound=new T.Vector3();
  private look=new T.Vector3();
  private delta=new T.Vector3();
  private watcher?:T.Group;
  private linger=0;
  private seen=0;
  private entry=new T.Vector3();
  private room='';
  private visits=new Map<string,T.Vector3>();
  private prints=new T.InstancedMesh(new T.CircleGeometry(1,8),
    new T.MeshBasicMaterial({color:0x331411,transparent:true,opacity:.72,depthWrite:false}),24);

  constructor(){
    super();
    this.prints.count=0;
    this.prints.frustumCulled=false;
    this.add(this.prints);
  }
  reset(){
    this.begin(0,0);
    this.room='';
    this.visits.clear();
    this.prints.count=0;
  }
  begin(seed:number,wave:number){
    this.stop();
    this.random=randomStream(seed^Math.imul(wave,0x542db7));
    this.canRise=wave>=4&&this.random()<.44;
    this.remaining=wave>=3?2:0;
    this.timer=5+this.random()*5;
    this.next=Math.floor(this.random()*4);
  }
  private stop(){
    this.allowed=false;
    this.steps=0;
    if(this.watcher)this.watcher.visible=false;
  }
  private visit(p:T.Vector3){
    const y=floorAt(p.x,p.z);
    if(!Number.isInteger(y)||floorAt(p.x,p.z+.6)!==y||floorAt(p.x,p.z-.6)!==y)return;
    const room=inMercy(p.x)?'ward'+y:sectorAt(p.x,p.z);
    const old=this.visits.get(room);
    if(room===this.room){
      // Remember a point inside the room, even if the player doubles back.
      if(old&&old.distanceToSquared(this.entry)<16)old.set(p.x,y,p.z);
      return;
    }
    this.room=room;
    this.entry.set(p.x,y,p.z);
    if(!old){this.visits.set(room,new T.Vector3(p.x,y,p.z));return;}
    if(this.prints.count>=24||Math.hypot(old.x-p.x,old.z-p.z)<4)return;
    // Heel and forefoot marks on a previously traversed stretch of floor.
    const shoe=new T.Object3D();
    for(let i=0;i<4;i++)for(const heel of [false,true]){
      shoe.position.set(old.x+(i%2?.1:-.1),old.y+.018,old.z+(i-1.5)*.32+(heel?.09:-.05));
      shoe.rotation.set(-Math.PI/2,0,i%2?-.14:.14);
      shoe.scale.set(heel?.043:.057,heel?.048:.086,1);
      shoe.updateMatrix();
      this.prints.setMatrixAt(this.prints.count++,shoe.matrix);
    }
    this.prints.instanceMatrix.needsUpdate=true;
    this.visits.delete(room);
  }
  private appear(p:T.Vector3,world:CollisionWorld,windows:WindowSite[]){
    const ward=inMercy(p.x);
    let best=17,spot:T.Vector3|undefined;
    const check=(x:number,z:number)=>{
      const y=floorAt(x,z)+(ward?.34:0);
      const d=this.delta.set(x-p.x,y+1.7-p.y,z-p.z);
      const range=d.length();
      if(range<4||range>best||d.dot(this.look)<range*.42)return;
      if(!world.clearSegment(p.x,p.y,p.z,d.x,d.y,d.z))return;
      best=range;spot=new T.Vector3(x,y,z);
    };
    if(ward){
      for(const z of landings.slice(0,3))for(const side of [-1,1])for(const end of [-1,1]){
        const face=z+end*3.32;
        if((p.z-face)*end>0)check(mercyX+side*8,face+end*.093);
      }
    }else for(const {alive,def} of windows){
      if(!alive||!def.label.includes('WINDOW'))continue;
      const {x,z,axis}=def;
      check(x+(axis==='z'?Math.sign(x-p.x)*.55:0),z+(axis==='x'?Math.sign(z-p.z)*.55:0));
    }
    if(!spot)return false;
    if(!this.watcher){
      const body=buildCorpse('shambler',7);
      body.head.rotation.z=.39;
      body.armL.rotation.x=-2.35;
      body.armL.rotation.z=-.24;
      if(ward)for(const part of body.root.children)part.visible=part===body.head;
      this.watcher=body.root;
      this.add(body.root);
    }
    const root=this.watcher;
    root.position.copy(spot);
    root.scale.z=ward?.075:1;
    root.rotation.y=ward?(p.z<spot.z?Math.PI:0):Math.atan2(p.x-spot.x,p.z-spot.z);
    root.visible=true;
    this.seen=0;this.linger=5;
    return true;
  }
  update(dt:number,camera:T.Camera,world:CollisionWorld,windows:WindowSite[],
    safeToScare:boolean,door:()=>T.Vector3|undefined,play:Play){
    if(!safeToScare){this.stop();return;}
    this.allowed=true;
    const p=camera.position;
    this.visit(p);
    if(!this.steps&&!this.watcher?.visible&&(!this.remaining||(this.timer-=dt)>0))return;
    camera.getWorldDirection(this.look);
    this.look.y=0;this.look.normalize();
    if(this.watcher?.visible){
      const d=this.delta.subVectors(this.watcher.position,p);
      d.y=0;
      if(d.dot(this.look)>.93*d.length())this.seen+=dt;
      if(this.seen>.72||(this.linger-=dt)<=0||d.length()<3)this.watcher.visible=false;
      return;
    }
    if(this.steps){
      const d=this.delta.subVectors(this.sound,p);
      if(d.dot(this.look)>=0){this.steps=0;return;}
      if((this.stride-=dt)<=0){
        this.sound.lerp(p,.16);
        play('footstep',this.sound.clone());
        this.stride=.46;this.steps--;
      }
      return;
    }
    this.remaining--;
    this.timer=20+this.random()*8;
    const kind=this.next;
    this.next=(kind+1+Math.floor(this.random()*3))%4;
    if(kind===2&&this.appear(p,world,windows))return;
    if(kind===3){
      const source=door();
      if(source){play('door_pound',source);return;}
    }
    if(kind===0||kind===2){
      this.sound.copy(p).addScaledVector(this.look,-6);
      this.steps=4;this.stride=0;
    }else{
      const angle=this.random()*Math.PI*2;
      play('far_rifle',new T.Vector3(p.x+15*Math.cos(angle),p.y,p.z+15*Math.sin(angle)));
    }
  }
}

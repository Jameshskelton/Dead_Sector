import * as T from 'three';
import {buildCorpse} from '../entities/Corpse';
import {flightGear} from '../entities/FlightGear';
import {floorAt,inMercy,mercyX} from '../world/Elevation';
import type {CollisionWorld} from '../world/Collision';

export class Transmission {
  readonly figure=buildCorpse('pilot',3);
  private delay=0;
  private kind=0;
  private life=0;
  private duration=0;
  constructor(){
    flightGear(this.figure);
    this.figure.root.visible=false;
    this.figure.head.rotation.z=.42;
    this.figure.armL.rotation.x=-1.64;
    this.figure.armR.rotation.x=-.2;
  }
  reset(){
    this.figure.root.visible=false;
    this.delay=this.life=0;
  }
  apparition(){
    this.reset();
    this.kind=2;
    this.delay=.001;
  }
  schedule(wave:number,rng:()=>number){
    this.reset();
    if(wave<3||wave%5===0||wave%3!==0)return;
    this.delay=4+rng()*5;
    this.kind=Math.floor(rng()*3);
  }
  get dim(){
    return this.life>0&&this.kind===0?Math.min(1,this.duration-this.life,this.life)*.87:0;
  }
  update(dt:number,camera:T.Camera,world:CollisionWorld){
    const ghost=this.figure.root;
    this.life=Math.max(0,this.life-dt);
    if(ghost.visible){
      if(!this.life||camera.position.distanceTo(ghost.position)<3)ghost.visible=false;
      else ghost.rotation.y=Math.atan2(camera.position.x-ghost.position.x,camera.position.z-ghost.position.z);
    }
    if(this.delay<=0||(this.delay-=dt)>0)return;
    this.life=this.duration=this.kind===0?10:4;
    const p=camera.position;
    if(this.kind===0)return {line:'DISPATCH / Voltage drop. Ten seconds to backup power.',cue:'grid_off'};
    if(this.kind===1){
      const point=inMercy(p.x)?new T.Vector3(mercyX, floorAt(mercyX,p.z)+1,p.z-2):new T.Vector3(p.x>0?21.5:-31.5,1,p.x>0?-10.5:11);
      return {line:'PILOT / Follow my beacon. I’m still breathing.',point,cue:'alarm'};
    }
    const f=camera.getWorldDirection(new T.Vector3()).setY(0).normalize();
    for(const distance of [12,8,5]){
      const x=p.x+f.x*distance,z=p.z+f.z*distance,y=floorAt(x,z);
      if(!world.clearSegment(p.x,p.y,p.z,x-p.x,y+1-p.y,z-p.z))continue;
      ghost.position.set(x,y,z);
      ghost.rotation.y=Math.atan2(-f.x,-f.z);
      ghost.visible=true;
      break;
    }
    return {line:'PILOT / You left my belt fastened.',cue:'radio'};
  }
}

import type {CollisionWorld} from '../world/Collision';

type Point={x:number;y:number;z:number};
export interface PlayerSignal {
  crouching:boolean;
  sprinting:boolean;
  moving:boolean;
  darkness:number;
  beam?:Point;
}

export const sounds={
  breach:19,crouch:1.4,walk:5,sprint:14,landing:16,knife:3,pistol:23,gun:35,heavy:46,
  blast:62,door:12,generator:36,sentry:26,scream:21,radio:9,metal:8
};
export type Sound=keyof typeof sounds;

export function heard(listener:Point,source:Point,sound:Sound,world:CollisionWorld,perception=1,acousticFactor?:number){
  const dx=source.x-listener.x,dz=source.z-listener.z,dy=source.y-listener.y;
  const distance=Math.hypot(dx,dy*1.7,dz);
  const radius=sounds[sound]*perception;
  if(distance>=radius) return 0;
  const clear=world.clearSegment(listener.x,listener.y+.85,listener.z,dx,dy,dz);
  // acousticFactor (from the shared AcousticSystem) replaces the flat
  // blocked penalty: open doors, reinforced doors and floor transmission
  // each get their own attenuation for both player and infected.
  const blocked=acousticFactor??(clear?1:.38);
  return Math.max(0,radius*(clear?1:blocked)-distance);
}

// Vision uses the same solid geometry as attacks. A beam must actually
// intersect the listener, so turning a light away can keep a body asleep.
export function sees(pos:Point,yaw:number,eye:number,player:Point,signal:PlayerSignal|undefined,
  world:CollisionWorld,prone=false,perception=1){
  const dx=player.x-pos.x,dz=player.z-pos.z;
  const dy=player.y+(signal?.crouching ? .91 : 1.52)-pos.y-eye;
  const d=Math.hypot(dx,dy,dz);
  const beam=signal?.beam;
  const lit=beam && d< (prone?9:21) && -(beam.x*dx+beam.y*dy+beam.z*dz)>d*.94;
  if(prone){
    if(!lit && Math.hypot(dx,dz,player.y-pos.y)>(signal?.crouching ? .85 : 1.85))return false;
  }else if(d>2.15 && !lit){
    const range=signal?.sprinting?32:signal?.crouching?9:signal?.moving?23:17;
    if(d>range*perception*(1-.57*(signal?.darkness??0)))return false;
    if(dx*Math.sin(yaw)+dz*Math.cos(yaw)<.34*Math.hypot(dx,dz))return false;
  }
  return world.clearSegment(pos.x,pos.y+eye,pos.z,dx,dy,dz);
}

export class Awareness {
  pattern?:import('./Collective').Pattern;
  delay=0;
  x=0;
  z=0;
  memory=0;
  sight=false;
  scan=0;
  strength=0;
  trail:number[]=[];
  retry=0;

  reset(){
    this.pattern=undefined;this.delay=0;
    this.sight=false;
    this.x=this.z=0;
    this.memory=this.scan=this.strength=this.retry=0;
    this.trail.length=0;
  }

  remember(x:number,z:number,seconds:number){
    this.pattern=undefined;this.delay=0;
    if(Math.hypot(x-this.x,z-this.z)>.55){
      this.trail.length=0;
      this.retry=0;
    }
    this.x=x;
    this.z=z;
    this.memory=seconds;
  }

  listen(source:Point,strength:number){
    if(this.sight || strength<=0 || strength<this.strength) return false;
    this.strength=strength;
    this.remember(source.x,source.z,7+Math.min(10,strength*.32));
    return true;
  }
}

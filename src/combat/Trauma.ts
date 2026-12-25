import * as T from 'three';
import type {PartRefs} from '../entities/Corpse';
import type {Shot} from '../entities/WeaponSystem';

export type Limb='armL'|'armR'|'legL'|'legR';
const local=new T.Vector3();

// Read the actual struck mesh and the contact in its joint's coordinate space.
// This keeps knees and hands attached to the pose even during a lunge.
export function contact(parts:PartRefs,shot:Shot){
  const mesh=shot.surface;
  if(!mesh)return;
  const parent=mesh.parent;
  const limb:Limb|undefined=mesh.userData.shoulder ??
    (parent===parts.armL?'armL':parent===parts.armR?'armR':
     parent===parts.legL?'legL':parent===parts.legR?'legR':undefined);
  if(!limb)return;
  const arm=limb==='armL'||limb==='armR';
  const depth=shot.point ? -parts[limb].worldToLocal(local.copy(shot.point)).y : -mesh.position.y;
  const joint=arm ? depth>.73 || depth<.09 : Math.abs(depth-.35)<.095;
  return {limb,arm,joint};
}

export class Trauma {
  readonly load={armL:0,armR:0,legL:0,legR:0};
  jaw=false;
  reaction=0;
  lateral=0;
  forward=0;
  collapse=0;
  attempts=0;

  get down(){return this.load.legL>=1 || this.load.legR>=1;}
  get arms(){return Number(this.load.armL<.45)+Number(this.load.armR<.45);}
  get canGrab(){return !this.down && this.arms===2;}
  get pace(){
    if(this.down)return this.arms===0 ? .18 : .38;
    return Math.max(this.load.legL,this.load.legR)>=.35 ? .58 : 1;
  }
  get strike(){return this.arms===2 ? 1 : this.arms===1 ? .72 : this.jaw ? .25 : .48;}

  // Tissue thresholds rise more slowly than health on later waves.
  injure(part:Limb,damage:number,health:number){
    const previous=this.load[part];
    const threshold=Math.min(145,54*Math.sqrt(health/100));
    this.load[part]=Math.min(1,previous+damage/threshold);
    return previous<1 && this.load[part]>=1;
  }

  recoil(yaw:number,dx:number,dz:number,force:number){
    const scale=1/(Math.hypot(dx,dz)||1);
    this.lateral=(dx*Math.cos(yaw)-dz*Math.sin(yaw))*scale;
    this.forward=(dx*Math.sin(yaw)+dz*Math.cos(yaw))*scale;
    this.reaction=force;
  }

  pose(parts:PartRefs,dt:number,phase:number){
    const {torso,armL,armR,legL,legR}=parts;
    torso.rotation.set(this.forward*this.reaction,0,-this.lateral*this.reaction);
    this.reaction*=Math.exp(-dt*12);
    if(this.load.armL>=.45)armL.rotation.x=-.13+.09*Math.sin(phase);
    if(this.load.armR>=.45)armR.rotation.x=-.13-.09*Math.sin(phase);
    if(!this.down){
      if(this.load.legL>=.35)legL.rotation.x*=.45;
      if(this.load.legR>=.35)legR.rotation.x*=.45;
    }
  }
}

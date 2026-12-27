// Ordinary infected keep their normal health, hitboxes, rewards and wave slot.
export type Trait='ordinary'|'lunger'|'clinger'|'follower'|'breacher'|'lurker'|'corpse';
export function traitFor(wave:number,roll:number):Trait{
  if(wave>=4&&roll<.11)return 'lunger';
  if(wave>=3&&roll>=.11&&roll<.2)return 'clinger';
  if(wave>=2&&roll>=.2&&roll<.36)return 'follower';
  if(wave>=2&&roll>=.36&&roll<.48)return 'breacher';
  return 'ordinary';
}

export class Tactics {
  trait:Trait='ordinary';
  breach=false;
  divert=0;
  gateX=0;
  gateZ=0;
  nextScan=0;
  lunge=0;
  cooldown=0;
  x=0;
  z=0;
  reset(){
    this.trait='ordinary';
    this.breach=false;
    this.divert=this.gateX=this.gateZ=0;
    this.lunge=this.cooldown=this.nextScan=this.x=this.z=0;
  }
  // Lock the heading before the windup. Once committed the zombie cannot
  // steer toward a sidestep or initiate a second attack during recovery.
  commit(dx:number,dz:number){
    const d=Math.hypot(dx,dz);
    this.x=dx/d;this.z=dz/d;
    this.lunge=.92;
    this.cooldown=6;
  }
}

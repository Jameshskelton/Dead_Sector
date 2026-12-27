import type {Zombie} from '../entities/Zombies';

const warning=.68,hold=1.6;

// One reservation covers both the telegraph and the actual hold. Other
// attackers can swing normally, but cannot chain a second restraint.
export class Grab {
  actor?:Zombie;
  private elapsed=0;
  private cooldown=0;
  get held(){return !!this.actor && this.elapsed>=warning;}
  get progress(){return this.held?(this.elapsed-warning)/hold:this.elapsed/warning;}

  reset(){
    this.actor=undefined;
    this.elapsed=this.cooldown=0;
  }

  tick(dt:number){this.cooldown=Math.max(0,this.cooldown-dt);}

  tryStart(z:Zombie){
    if(this.actor || this.cooldown>0 || z.def.id!=='shambler'||!z.trauma.canGrab)return;
    if(z.tactics.trait!=='clinger'&&(z.id+z.trauma.attempts++)%3!==0)return;
    this.actor=z;
    this.elapsed=0;
  }

  release(){
    if(!this.actor)return;
    this.actor.attackCooldown=this.actor.def.attackCooldown;
    if(this.actor.state==='attack')this.actor.state='pursue';
    this.cooldown=this.held?5:2;
    this.actor=undefined;
    this.elapsed=0;
  }

  advance(dt:number,reachable:boolean){
    if(!this.actor)return false;
    if(!reachable || !this.actor.trauma.canGrab){
      this.release();
      return false;
    }
    this.elapsed+=dt;
    if(this.elapsed<warning+hold)return false;
    this.release();
    return true;
  }
}

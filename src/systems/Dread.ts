import {Complications} from './Complications';
import {randomStream} from '../core/SeededRandom';
import type {Situation} from './Director';

type Conditions=Situation & {dark:boolean;weather:number;hazard:boolean;reinforce:boolean;protected:boolean};
export type Beat='blackout'|'radio'|'scream'|'ambush'|'alarm'|'silence';

// A separate stream keeps the mood track independent of loot and wave composition.
export class Dread {
  readonly events=new Complications();
  private rng;
  stress=0;
  exploration=0;
  combat=0;
  hush=0;
  delay:number;
  last?:Beat;
  private health=1;
  private kills=0;
  private x?:number;
  private z=0;
  constructor(seed:number){
    this.rng=randomStream(seed^0x03171842);
    this.delay=13+this.rng()*12;
  }
  shot(){this.combat=5;}
  snapshot(){
    const {stress,exploration,combat,hush,delay,last,health,kills,x,z}=this;
    return {previous:this.events.last,stress,exploration,combat,hush,delay,last,health,kills,x,z,seed:this.rng.state()};
  }
  restore(data:ReturnType<Dread['snapshot']>){
    const {seed,previous,...state}=data;
    this.events.last=previous;
    Object.assign(this,state);
    this.rng.restore(seed);
  }
  update(dt:number,s:Conditions):Beat|undefined{
    const injury=Math.max(0,this.health-s.health);
    if(injury||this.kills<s.kills)this.shot();
    this.health=s.health;
    this.kills=s.kills;
    this.combat=Math.max(0,this.combat-dt);
    this.hush=Math.max(0,this.hush-dt);
    const walking=this.x!==undefined&&Math.hypot(s.x-this.x,s.z-this.z)>.2*dt;
    this.x=s.x;this.z=s.z;
    if(this.combat||s.nearby>2)this.exploration=0;
    else if(walking&&!s.protected)this.exploration+=dt;
    const danger=(1-s.health)*.43+Math.min(.45,s.nearby*.08)+(s.ammo<.8?.22:0)
      +(this.combat?.19:0)+(s.dark?.09:0)+s.weather*.08+(s.hazard?.16:0);
    const target=s.protected?0:Math.min(1,danger);
    this.stress=Math.min(1,this.stress+(target-this.stress)*(1-Math.exp(-dt/(target>this.stress?3:10)))+injury*.6);
    if(s.protected||this.hush||this.events.current)return;
    this.delay-=dt*(1+Math.min(.65,this.exploration/25));
    if(this.delay>0)return;
    const relief=this.stress>.68||s.health<.32||s.ammo<.35;
    const choices:Beat[]=['radio','scream','alarm'];
    if(!s.dark&&this.stress<.48)choices.push('blackout');
    if(s.reinforce&&this.combat===0&&s.nearby<3)choices.push('ambush');
    if(this.exploration>6)choices.push('scream','radio');
    const pool=choices.filter(b=>b!==this.last);
    this.last=relief?'silence':pool[Math.floor(this.rng()*pool.length)];
    this.delay=20+this.rng()*22;
    this.exploration=0;
    if(relief)this.hush=6;
    return this.last;
  }
}

import {randomStream} from '../core/SeededRandom';
import type {Difficulty} from './Modifiers';
import type {Situation} from './Director';

export const threats={
  signal:'RADIO FEEDBACK · Move 6 m to break the signal',
  pincer:'CROSS ATTACK · Watch alternate entrances',
  hearing:'HEIGHTENED HEARING · Crouch and use your knife',
  jam:'INTERFERENCE · Cover your sentries',
  siege:'BOARD SURGE · Protect damaged entrances',
};
type Threat=keyof typeof threats;
type State=Situation & {
  stress:number;camp:number;looping?:boolean;protected:boolean;recovering:boolean;
  sentry:boolean;boards:boolean;reinforce:boolean;
};

// One draw per eligible wave, independent of frame count, loot and scare RNG.
// Checkpoints are between waves, so only the previous selection carries over.
export class Complications {
  last?:Threat;
  current?:Threat;
  private delay=Infinity;
  private roll=0;
  private origin={x:0,z:0};
  private pulse=0;
  remaining=0;
  get active(){return this.remaining>0&&this.remaining<=12?this.current:undefined;}
  get line(){
    if(!this.current)return '';
    const time=this.active?this.remaining:this.remaining-12;
    return (this.active?'ACTIVE':'WARNING')+' '+Math.ceil(time)+'s / '+threats[this.current];
  }
  clear(){
    this.current=undefined;
    this.remaining=0;
    this.delay=Infinity;
  }
  start(seed:number,wave:number,level:Difficulty){
    this.clear();
    const rng=randomStream(seed^Math.imul(wave,0x19ac3f5));
    if(wave<3||rng()>({story:.28,normal:.55,hard:.78,nightmare:.93})[level])return;
    this.delay=6+rng()*7;
    this.roll=rng();
  }
  update(dt:number,s:State){
    if(s.protected||s.health<.32||s.ammo<.35||s.stress>.72){
      if(this.current)this.clear();
      return;
    }
    if(!this.current){
      if(s.recovering||s.stress>.55||s.nearby>5||(this.delay-=dt)>0)return;
      const pool:Threat[]=['hearing','signal'];
      if(s.reinforce)pool.push('pincer');
      if(s.sentry)pool.push('jam','jam');
      if(s.boards)pool.push('siege');
      if(s.looping&&s.reinforce)pool.push('pincer','pincer');
      if(s.camp>=8)pool.push('signal',s.reinforce?'pincer':'signal');
      const eligible=pool.filter(id=>id!==this.last);
      this.current=this.last=eligible[Math.floor(this.roll*eligible.length)];
      this.origin={x:s.x,z:s.z};
      this.remaining=16;
      this.pulse=0;
      return 'warning';
    }
    const moved=Math.hypot(s.x-this.origin.x,s.z-this.origin.z);
    if(this.current==='signal'&&moved>=6){
      this.clear();
      return 'evaded';
    }
    this.remaining-=dt;
    if(this.remaining<=0){this.clear();return;}
    if(this.active==='signal'&&(this.pulse-=dt)<=0){
      this.pulse=3;
      return 'ping';
    }
  }
}

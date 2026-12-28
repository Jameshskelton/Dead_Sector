import {randomStream} from '../core/SeededRandom';
import type {Difficulty} from './Modifiers';
import type {Situation} from './Director';

export const threats={
  blackout:'ROLLING BLACKOUT · Emergency lighting only',
  fog:'THE FOG · Visibility 10 m',
  deadAir:'DEAD AIR · Listen for footsteps',
  breach:'MASS BREACH · Multiple entrances under attack',
  contamination:'CONTAMINATION · Move 9 m from the release',
  supplies:'SUPPLY FAILURE · Ammo stations offline',
  migration:'MIGRATION · Infected crossing the sector',
  fire:'ELECTRICAL FIRE · Go around the burning route',
  rescue:'DISTRESS SIGNAL · Investigate ? on the map',
  awakening:'AWAKENING · Dormant infected are rising',
  signal:'RADIO FEEDBACK · Move 6 m to break the signal',
  pincer:'CROSS ATTACK · Watch alternate entrances',
  hearing:'HEIGHTENED HEARING · Crouch and use your knife',
  jam:'INTERFERENCE · Cover your sentries',
  siege:'BOARD SURGE · Protect damaged entrances',
};
export type Threat=keyof typeof threats;
type State=Situation & {
  stress:number;camp:number;looping?:boolean;protected:boolean;recovering:boolean;
  wave?:number;daily?:boolean;exterior?:boolean;offline?:boolean;sleepers?:boolean;
  sentry:boolean;boards:boolean;reinforce:boolean;
};

// One draw per eligible wave, independent of frame count, loot and scare RNG.
// Checkpoints are between waves, so only the previous selection carries over.
export class Complications {
  last?:Threat;
  current?:Threat;
  private delay=Infinity;
  private roll=0;
  origin={x:0,z:0};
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
  start(seed:number,wave:number,level:Difficulty,daily=false){
    this.clear();
    const rng=randomStream(seed^Math.imul(wave,0x19ac3f5));
    if(wave<3||(daily?wave%2===0:rng()>({story:.28,normal:.55,hard:.78,nightmare:.93})[level]+(wave>=26?.2:0)))return;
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
      if(s.wave){
        const extra:Threat[]=['fog','deadAir','supplies','rescue','fire','migration'];
        if(!s.offline)extra.push('blackout');
        if(s.exterior)extra.push('breach');
        if(s.sleepers)extra.push('awakening');
        if(s.wave>=16)extra.push('contamination','fog','fire');
        if(s.wave>=21)extra.push('migration','pincer');
        if(s.daily){
          // Same schedule regardless of the player's loadout or current room.
          pool.length=0;
          extra.length=0;
          extra.push('deadAir','fog','supplies','signal','hearing','migration','rescue','fire','blackout');
          if(s.wave>=16)extra.push('contamination');
        }
        pool.push(...extra,...extra);
      }
      const eligible=pool.filter(id=>s.daily||id!==this.last);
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

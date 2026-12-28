import { bossFor } from './Bosses';
import type { SpawnDef } from '../world/MapData';

export type Encounter = 'Patrol' | 'Horde' | 'Stampede' | 'Siege' | 'Blackout' | 'Whiteout' | 'Breach';
export type Phase = 'quiet' | 'build' | 'assault' | 'peak' | 'recovery';
export interface Situation {
  x: number; z: number;
  health: number; // Fraction of maximum
  ammo: number;   // Remaining magazines across all firearms
  nearby: number;
  exits: number;
  kills: number;
}

export function waveSize(wave: number) {
  if (wave <= 3) return [0,8,14,22][wave];
  if (wave <= 10) return Math.round(22+(wave-3)*53/7);
  if (wave <= 30) return 75 + (wave-10)*5;
  return 175 + (wave-30)*3;
}

export const briefing: Record<Encounter,string> = {
  Patrol: 'PERIMETER CONTACT',
  Horde: 'HORDE  /  MASSING AT ONE BREACH',
  Stampede: 'STAMPEDE  /  FAST APPROACH',
  Siege: 'SIEGE  /  BARRICADES UNDER PRESSURE',
  Blackout: 'BLACKOUT  /  T FOR FLASHLIGHT',
  Whiteout: 'WHITEOUT  /  VISIBILITY FALLING',
  Breach: 'BREACH  /  BOSS INBOUND',
};

export function encounterFor(wave:number, last:Encounter, roll = Math.random()): Encounter {
  if (wave <= 2) return 'Patrol';
  if (bossFor(wave)) return 'Breach';
  const options: Encounter[] = ['Horde','Stampede'];
  if (wave >= 4) options.push('Blackout');
  if (wave >= 5) options.push('Siege');
  if (wave >= 6) options.push('Whiteout');
  const choices = options.filter(e => e !== last);
  return choices[Math.floor(roll * choices.length)];
}

export interface Approach extends SpawnDef {
  path: number;
  visible: boolean;
  occupied: boolean;
}

// Only score eligible anchors. No fallback into view if every route is blocked.
export function chooseApproach(sites: Approach[], player: SpawnDef, target: number,
  anchor: SpawnDef | undefined, spread: boolean, random = Math.random) {
  let best: Approach | undefined;
  let score = Infinity;
  for (const site of sites) {
    if (site.visible || site.occupied || !Number.isFinite(site.path) ||
        Math.hypot(site.x-player.x,site.z-player.z) < 18) continue;
    const separation = anchor ? Math.hypot(site.x-anchor.x,site.z-anchor.z) : 0;
    const bias = spread ? -Math.min(45,separation)*0.65 : separation*0.32;
    const cost = Math.abs(site.path-target) + bias + random()*10;
    if (cost < score) { best = site; score = cost; }
  }
  return best;
}

export class Director {
  constructor(private random = Math.random){}
  encounter: Encounter = 'Patrol';
  phase: Phase = 'quiet';
  pressure = 0;
  stress=0;
  hush=false;
  pincer=false;
  elapsed = 0;
  camp = 0;
  private wave = 0;
  private phaseTime = 0;
  private trail:{x:number;z:number}[]=[];
  private sampleIn=0;
  private retracing=0;
  private splitUntil=0;
  get looping(){return this.elapsed<this.splitUntil&&this.pressure<.55;}

  // Require two consecutive returns after leaving the area. Small circles
  // inside one room are covered separately by the camping timer.
  private watchRoute(dt:number,s:Situation){
    this.sampleIn-=dt;
    if(this.sampleIn>0)return;
    this.sampleIn=2;
    let away=false,returned=false;
    for(let i=this.trail.length-1;i>=0;i--){
      const point=this.trail[i];
      const d=(point.x-s.x)**2+(point.z-s.z)**2;
      if(d>64)away=true;
      if(away&&d<12.25){returned=true;break;}
    }
    this.retracing=returned?this.retracing+1:0;
    if(this.retracing>=2)this.splitUntil=this.elapsed+7;
    if(this.trail.length>=15)this.trail.shift();
    this.trail.push({x:s.x,z:s.z});
  }
  private reliefCooldown = 0;
  private lastHealth = 1;
  private lastKills = 0;
  private momentum = 0;
  private injury = 0;
  private origin = {x:0,z:0};
  private duration = 0;
  private shotCount = 0;
  private hitCount = 0;
  private pendingShot = false;

  start(wave:number, player:Situation) {
    this.pincer=false;
    this.trail.length=this.sampleIn=this.retracing=this.splitUntil=0;
    this.encounter = encounterFor(wave,this.encounter,this.random());
    this.wave = wave;
    this.elapsed = this.camp = this.reliefCooldown = this.injury = this.momentum = 0;
    this.shotCount = this.hitCount = 0;
    this.pendingShot = false;
    this.lastHealth = player.health;
    this.lastKills = player.kills;
    this.origin = {x:player.x,z:player.z};
    this.pressure = 0;
    if (wave <= 2) this.enter('build',5);
    else this.enter('quiet', 2 + this.random()*3);
  }

  shot() { this.shotCount++; this.pendingShot = true; }
  hit() { if (this.pendingShot) this.hitCount++; this.pendingShot = false; }

  private enter(phase:Phase, duration:number) {
    this.phase = phase;
    this.phaseTime = 0;
    this.duration = duration;
    if (phase === 'recovery') this.reliefCooldown = duration + 14;
  }

  update(dt:number, s:Situation) {
    this.elapsed += dt;
    this.watchRoute(dt,s);
    this.phaseTime += dt;
    this.reliefCooldown -= dt;
    if (Math.hypot(s.x-this.origin.x,s.z-this.origin.z) > 6) {
      this.camp = 0;
      this.origin = {x:s.x,z:s.z};
    } else this.camp += dt;

    this.injury = this.injury*Math.exp(-dt/5) + Math.max(0,this.lastHealth-s.health);
    this.momentum = this.momentum*Math.exp(-dt/6) + Math.max(0,s.kills-this.lastKills);
    this.lastHealth = s.health;
    this.lastKills = s.kills;
    // Ease reinforcement pressure for a trapped player on their last rounds.
    // Keep the recovery cooldown intact so an empty gun cannot freeze the wave.
    const depleted=s.ammo<.25 && s.nearby>=3 && s.exits<=1;
    const danger = (1-s.health)*0.55 + this.injury*1.25 + Math.min(0.5,s.nearby*0.065)
      + (s.ammo < 0.75 ? 0.2 : 0) + (s.exits <= 1 ? 0.12 : 0);
    this.pressure = Math.min(1,danger+(depleted?.15:0)+this.stress*.16);
    if (this.reliefCooldown <= 0 && this.pressure >= 0.78 && s.nearby > 0 &&
        this.phase !== 'quiet' && this.phase !== 'recovery') {
      this.enter('recovery',8);
      return;
    }
    if (this.phaseTime < this.duration) return;
    switch (this.phase) {
      case 'quiet': this.enter('build',5); break;
      case 'build': this.enter('assault',8+this.random()*4); break;
      case 'assault': this.enter('peak',4+this.random()*3); break;
      case 'peak': this.enter('recovery',this.pressure > 0.5 ? 8 : this.wave>=10?3:4); break;
      case 'recovery': this.enter('build',4); break;
    }
  }

  get interval() {
    const pace = this.phase === 'peak' ? 0.27 : this.phase === 'assault' ? 0.48 : 0.86;
    const precision = this.shotCount >= 10 && this.hitCount/this.shotCount >= 0.65;
    const skill = Math.min(0.32,this.momentum*0.035 + (precision ? 0.08 : 0))*(1-this.pressure);
    const tempo = this.pincer ? .65 : this.encounter === 'Horde' ? 0.8 : 1;
    return Math.max(0.18,pace*tempo*(1+this.pressure*0.85-skill)/(1+Math.min(0.5,this.wave*0.02)));
  }

  get cap() {
    if (this.hush || this.phase === 'quiet' || this.phase === 'recovery') return 0;
    const base = Math.min(96,14+this.wave*3);
    return Math.max(6,Math.round(base*(1-this.pressure*0.46)));
  }

  get spread() { return this.pincer || this.looping || this.camp >= 14 || this.encounter === 'Stampede' || this.phase === 'peak'; }
  get targetDistance() { return this.pressure > 0.55 ? 43 : this.phase === 'build' ? 34 : 24; }
  get weather() {
    if (this.encounter !== 'Whiteout' && this.encounter !== 'Blackout') return 0;
    return Math.max(0, Math.min(1,(this.elapsed-4)/3,(32-this.elapsed)/4));
  }
}

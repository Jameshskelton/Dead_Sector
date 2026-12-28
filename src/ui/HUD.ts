import type {FrameProfiler} from '../core/FrameProfiler';
import type { BossFight } from '../entities/BossFight';
export interface HUDWeaponSnapshot {
  name: string;
  mag: number;
  reserve: number;
  magMax: number;
  reloading?:boolean;
  ads?: boolean;
}

export interface HUDPerk {
  name: string;
  color: string;
}

export interface HUDPowerUp {
  name: string;
  color: string;
  remaining: number;
}

export interface DebugInfo {
  raster?:string;
  director?: { encounter:string; phase:string; pressure:number; cap:number };
  senses:{sleeping:number;searching:number;hunting:number;idle:number};
  seed:number;
  profile:ReturnType<FrameProfiler['summary']>;
  zombieCount: number;
  drawCalls: number;
  triangles: number;
  particles: number;
}

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

function write(el:HTMLElement,value:string){
  if(el.textContent!==value) el.textContent=value;
}

export class HUD {
  private countLabel=$('hud-count-label');
  private lastPowerups='';
  private lastPrompt:string|null|undefined;
  private lastHealth=-1;
  private lastMax=-1;
  private ammoStatus=$('ammo-status');
  private hud = $('hud');
  private waveNum = $('hud-wave-num');
  private zombiesNum = $('hud-zombies-num');
  private pointsNum = $('hud-points-num');
  private pointsEl = $('hud-points');
  private healthFill = $('hud-health-fill');
  private healthText = $('hud-health-text');
  private healthWrap = $('hud-health-wrap');
  private soundText=$('sound-caption');
  private radioText=$('hud-radio');
  setRadio(text:string|null){
    if(!text){this.radioText.hidden=true;write(this.radioText,'');return;}
    this.radioText.hidden=false;write(this.radioText,text);
  }
  private captionTime=0;
  private captionPriority=0;
  private captionDistance=0;
  clearCaption(){
    this.captionTime=this.captionPriority=0;
    write(this.soundText,'');
  }
  caption(text:string,priority:number,distanceSquared:number){
    if(this.captionTime>0 && (priority<this.captionPriority ||
      (priority===this.captionPriority && this.captionTime>.45 && distanceSquared>=this.captionDistance)))return;
    this.captionTime=1.1;
    this.captionPriority=priority;
    this.captionDistance=distanceSquared;
    write(this.soundText,text);
  }
  private crosshair = $('crosshair');
  private weaponName = $('hud-weapon-name');
  private ammoMag = $('hud-ammo-mag');
  private ammoRes = $('hud-ammo-res');
  private ammoEl = $('hud-ammo');
  private grenadeCount = $('hud-grenade-count');
  private perkList = $('hud-perks');
  private powerupList = $('hud-powerups');
  private promptEl = $('hud-prompt');
  private grip=$('grab');
  private gripText=$('grab-text');
  private gripBar=$('grab-bar');
  private killfeed = $('hud-killfeed');
  private hitmarker = $('hitmarker');
  private waveBanner = $('wave-banner');
  private waveBannerText = $('wave-banner-text');
  private damageVignette = $('damage-vignette');
  private lowHealthVignette = $('low-health-vignette');
  private damageDirections = $('damage-directions');
  private reviveBanner = $('revive-banner');
  private debugOverlay = $('debug-overlay');
  largeReticle=false;
  private hitmarkerTimer = 0;
  private bannerTimer = 0;
  private vignetteTimer = 0;
  private displayedPoints = 0;

  private boss = $('boss-bar');
  private bossLabel = $('boss-label');
  private bossHp = $('boss-hp');
  private bossFill = $('boss-fill');
  private bossHint = $('boss-hint');

  setBoss(info:BossFight['status']) {
    if(this.boss.hidden!==!info) this.boss.hidden = !info;
    if (!info) return;
    const tint = '#'+info.color.toString(16).padStart(6,'0');
    this.boss.style.setProperty('--boss-color',tint);
    const label=info.name.toUpperCase()+((info.name==='Abomination'||info.name==='Patient Zero') ? '  /  PHASE '+info.phase : '');
    if(this.bossLabel.textContent!==label) this.bossLabel.textContent=label;
    write(this.bossHp,Math.ceil(info.health)+' / '+info.max);
    this.bossFill.style.transform='scaleX('+Math.max(0,info.health/info.max)+')';
    this.bossHint.classList.toggle('urgent',info.action!=='hunt');
    if(this.bossHint.textContent!==info.hint) this.bossHint.textContent=info.hint;
  }

  setWave(n: number): void {
    this.waveNum.textContent = String(n);
  }

  setZombiesRemaining(n: number,label='REMAINING'): void {
    write(this.countLabel,label);
    write(this.zombiesNum,String(n));
  }

  setPoints(points: number, delta = 0): void {
    this.displayedPoints += (points - this.displayedPoints) * 0.3;
    if (Math.abs(points - this.displayedPoints) < 1) this.displayedPoints = points;
    write(this.pointsNum,String(Math.round(this.displayedPoints)));
    if (delta > 0) {
      const pop = document.createElement('span');
      pop.className = 'points-pop';
      pop.textContent = `+${delta}`;
      this.pointsEl.appendChild(pop);
      setTimeout(() => pop.remove(), 900);
    }
  }

  setHealth(hp: number, max: number): void {
    if(this.lastHealth===hp && this.lastMax===max) return;
    this.lastHealth=hp;
    this.lastMax=max;
    const frac = Math.max(0, Math.min(1, hp / max));
    this.healthFill.style.width = `${frac * 100}%`;
    this.healthText.textContent = String(Math.ceil(hp));
    this.healthWrap.classList.toggle('critical', frac < 0.35);
    this.lowHealthVignette.classList.toggle('visible', frac < 0.35);
    this.lowHealthVignette.style.display = frac < 0.35 ? 'block' : 'none';
  }

  private lastWeapon?:HUDWeaponSnapshot|null;
  private staminaFill=$('stamina-fill');
  private staminaLabel=$('stamina-label');
  private stamina=-1;

  resetFeedback(points:number){
    this.clearCaption();
    this.displayedPoints=points;
    this.hitmarkerTimer=this.bannerTimer=this.vignetteTimer=0;
    this.hitmarker.classList.remove('show','headshot');
    this.damageVignette.classList.remove('active');
    this.waveBanner.classList.remove('visible');
    this.killfeed.replaceChildren();
    this.damageDirections.replaceChildren();
    this.pointsEl.querySelectorAll?.('.points-pop').forEach(el=>el.remove());
  }

  setWeapon(snap: HUDWeaponSnapshot | null): void {
    const prev=this.lastWeapon;
    if(prev===null && snap===null)return;
    if(prev && snap && prev.name===snap.name && prev.mag===snap.mag &&
      prev.reserve===snap.reserve && prev.magMax===snap.magMax &&
      prev.reloading===snap.reloading && prev.ads===snap.ads)return;
    this.lastWeapon=snap?{...snap}:null;
    this.crosshair.classList.toggle('aimed', !!snap?.ads);
    write(this.weaponName,snap?.name ?? '—');
    write(this.ammoMag,String(snap?.mag ?? 0));
    write(this.ammoRes,String(snap?.reserve ?? 0));
    const knife=snap?.magMax===0;
    this.ammoEl.hidden=knife;
    const low=!!snap && snap.magMax>0 && snap.mag<=Math.ceil(snap.magMax*0.2);
    this.ammoEl.classList.toggle('low',low);
    this.ammoStatus.classList.toggle('empty',!knife&&!!snap&&!snap.mag&&!snap.reserve&&!snap.reloading);
    write(this.ammoStatus,knife?'[Z] THRUST · [V] QUICK CUT':snap?.reloading?'RELOADING':low ?
      (snap.reserve?'[R] RELOAD':snap.mag?'LAST ROUNDS':'EMPTY · SWITCH WEAPON'):'');
  }

  setStamina(fraction:number,winded:boolean){
    if(fraction!==this.stamina){
      this.stamina=fraction;
      this.staminaFill.style.transform='scaleX('+fraction+')';
    }
    write(this.staminaLabel,winded?'WINDED':'SPRINT');
  }

  setGrenades(n: number): void {
    write(this.grenadeCount,String(n));
  }

  setPerks(perks: HUDPerk[]): void {
    this.perkList.replaceChildren();
    for (const p of perks) {
      const el = document.createElement('div');
      el.className = 'perk-chip';
      el.style.borderColor = p.color;
      el.textContent = p.name;
      this.perkList.appendChild(el);
    }
  }

  setPowerUps(powerups: HUDPowerUp[]): void {
    let key='';
    for(const pu of powerups) key+=pu.name+pu.color+Math.ceil(pu.remaining);
    if(this.lastPowerups===key) return;
    this.lastPowerups=key;
    this.powerupList.replaceChildren();
    for (const pu of powerups) {
      const el = document.createElement('div');
      el.className = 'powerup-chip';
      el.style.borderColor = pu.color;
      el.textContent = pu.name;
      if (pu.remaining > 0) {
        const timer = document.createElement('span');
        timer.className = 'pu-time';
        timer.textContent = `${Math.ceil(pu.remaining)}s`;
        el.appendChild(timer);
      }
      this.powerupList.appendChild(el);
    }
  }

  showGrab(state:'warning'|'held'|null,progress=0,stamina=0){
    this.grip.hidden=!state;
    if(!state)return;
    this.grip.classList.toggle('held',state==='held');
    write(this.gripText,state==='warning'?'GRAB · BACK AWAY':stamina>=20
      ?'GRABBED · [E] SHOVE 20 STAMINA · OR ATTACK'
      :'GRABBED · ATTACK OR HOLD [E] TO SHOVE WHEN READY');
    this.gripBar.style.transform='scaleX('+Math.max(0,1-progress)+')';
  }

  setPrompt(text: string | null): void {
    if(this.lastPrompt===text) return;
    this.lastPrompt=text;
    if (text) {
      this.promptEl.textContent = text;
      this.promptEl.classList.add('visible');
    } else {
      this.promptEl.classList.remove('visible');
    }
  }

  showHitmarker(isHead: boolean): void {
    this.hitmarker.classList.toggle('headshot', isHead);
    this.hitmarker.classList.add('show');
    this.hitmarkerTimer = this.largeReticle ? .24 : .15;
  }

  showKillfeed(text: string, color: string): void {
    const el = document.createElement('div');
    el.className = 'feed-item';
    el.style.color = color;
    el.textContent = text;
    this.killfeed.appendChild(el);
    if (this.killfeed.children.length > 5) this.killfeed.children[0].remove();
    setTimeout(() => el.remove(), 2500);
  }

  showWaveBanner(text: string, briefing = ''): void {
    $('wave-briefing').textContent = briefing;
    this.waveBannerText.textContent = text;
    this.waveBanner.classList.add('visible');
    this.bannerTimer = 2.5;
  }

  damageFlash(): void {
    this.damageVignette.classList.add('active');
    this.vignetteTimer = 0.25;
  }

  showDamageDirection(angleDeg: number): void {
    const el = document.createElement('div');
    el.className = 'dmg-dir';
    el.style.transform = `rotate(${angleDeg}deg)`;
    this.damageDirections.appendChild(el);
    setTimeout(() => el.remove(), 600);
  }

  showRevive(text: string | null): void {
    if (text) {
      this.reviveBanner.textContent = text;
      this.reviveBanner.classList.add('visible');
    } else {
      this.reviveBanner.classList.remove('visible');
    }
  }

  setDebugVisible(visible: boolean): void {
    this.debugOverlay.classList.toggle('visible', visible);
  }

  updateDebug(info: DebugInfo): void {
    const p=info.profile, a=p.average;
    this.debugOverlay.textContent = [
      `V5.3.0  SEED ${info.seed}  |  ${info.raster}  |  FPS ${p.fps.toFixed(0)}  |  ${p.frames} frames`,
      `Frame ms  avg ${p.frameMs.toFixed(1)}  p95 ${p.p95.toFixed(1)}  p99 ${p.p99.toFixed(1)}  |  >33ms ${p.slow}`,
      `CPU ms  sim ${a.sim.toFixed(2)}  visuals ${a.visuals.toFixed(2)}  render ${a.render.toFixed(2)}  |  sim skipped ${p.droppedMs.toFixed(0)}ms total`,
      `Sim ms  player ${a.player.toFixed(2)}  weapons ${a.weapons.toFixed(2)}  zombies ${a.zombies.toFixed(2)}  flow ${a.flow.toFixed(2)}  waves ${a.waves.toFixed(2)}`,
      `AI  dormant ${info.senses.sleeping}  wandering ${info.senses.idle}  investigating ${info.senses.searching}  hunting ${info.senses.hunting}`,
      `Zombies ${info.zombieCount} | draws ${info.drawCalls} | tris ${info.triangles} | particles ${info.particles}`
    ].join('\n');
    const d = info.director;
    if (d) this.debugOverlay.textContent +=
      `\n${d.encounter} / ${d.phase} | pressure ${Math.round(d.pressure*100)}% | cap ${d.cap}`;
  }

  /** Per-frame timers for transient effects. */
  update(dt: number): void {
    if(this.captionTime>0 && (this.captionTime-=dt)<=0)this.clearCaption();
    if (this.hitmarkerTimer > 0) {
      this.hitmarkerTimer -= dt;
      if (this.hitmarkerTimer <= 0) this.hitmarker.classList.remove('show');
    }
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.waveBanner.classList.remove('visible');
    }
    if (this.vignetteTimer > 0) {
      this.vignetteTimer -= dt;
      if (this.vignetteTimer <= 0) this.damageVignette.classList.remove('active');
    }
  }

  setHudVisible(visible: boolean): void {
    this.hud.classList.toggle('hidden', !visible);
  }
}
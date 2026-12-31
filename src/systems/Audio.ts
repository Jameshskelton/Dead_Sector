import {HorrorScore} from './Score';
import * as THREE from 'three';
import {acoustics,Soundscape} from './Acoustics';
import {firearms,renderCue,sampleRate,shotIds,shotDuration,vocalProfiles} from './Foley';

type SoundOptions={pos?:THREE.Vector3;volume?:number;rate?:number;blocked?:boolean;ambient?:boolean;bus?:'radio'};
export interface AcousticResolverResult { attenuation:number; muffle:number|null }
type AcousticResolver=(pos:THREE.Vector3)=>AcousticResolverResult|undefined;
type Mix={hush?:boolean;fire?:number;weather:number;powered:boolean;pickup:number};
type Voice={source:AudioBufferSourceNode;gain:GainNode;priority:number};

export class AudioSystem {
  office=false;
  private ctx:AudioContext|null=null;
  private master!:GainNode;
  private gate!:GainNode;
  private stillTime=0;
  private silent=false;
  private nextPause=32;
  private followUp=0;
  private source=new THREE.Vector3();
  private score?:HorrorScore;
  private music!:GainNode;
  private radioBus!:GainNode;
  private effects!:GainNode;
  private ambience!:GainNode;
  private environment!:Soundscape;
  private compressor!:DynamicsCompressorNode;
  private trim!:GainNode;
  private buffers=new Map<string,AudioBuffer>();
  private voices=new Set<Voice>();
  private cooldown=new Map<string,number>();
  private volumes={master:.8,music:.5,sfx:.9,ambient:.65,night:false};
  private pressure=0;
  private ear=new THREE.Vector3();
  private heartbeat=0;
  private breathing=0;
  private detail=4;
  private thunder=12;
  private variations=new Map<string,number>();
  private bank?:AudioBuffer;
  private loading?:AbortController;
  private lastDetail='';

  // Decode in the background. A first shot or a failed download uses the same
  // renderer as the offline bank, without blocking play on network access.
  private async loadBank(ctx:AudioContext){
    if(!ctx.decodeAudioData)return;
    this.loading=new AbortController();
    try {
      const reply=await fetch('./audio/weapons.wav',{signal:this.loading.signal});
      if(!reply.ok)return;
      const bank=await ctx.decodeAudioData(await reply.arrayBuffer());
      if(ctx===this.ctx && bank.numberOfChannels===1 &&
         Math.abs(bank.duration-shotIds.length*3*shotDuration)<.002)this.bank=bank;
    }catch{ /* fallback includes interrupted fetches on restart */ }
  }

  get started(){return this.ctx!==null;}

  init(site:'outpost'|'office'|'hospital'='outpost',seed=0){
    if(this.ctx){this.pause(false);return;}
    try{this.ctx=new AudioContext({latencyHint:'interactive'});}catch{return;}
    const ctx=this.ctx;
    this.master=ctx.createGain();
    this.compressor=ctx.createDynamicsCompressor();
    this.compressor.attack.value=.003;
    this.compressor.release.value=.17;
    this.compressor.knee.value=9;
    this.trim=ctx.createGain();
    this.gate=ctx.createGain();
    this.master.connect(this.gate).connect(this.compressor).connect(this.trim).connect(ctx.destination);
    this.effects=ctx.createGain();
    this.ambience=ctx.createGain();
    this.music=ctx.createGain();
    this.radioBus=ctx.createGain();
    for(const bus of [this.effects,this.ambience,this.music,this.radioBus])bus.connect(this.master);
    this.applyVolumes(true);
    void this.loadBank(ctx);
    this.environment=new Soundscape(ctx,this.effects,this.master,this.ambience);
    this.score=new HorrorScore(ctx,this.music,site,seed);
    this.pause(false);
  }

  pause(paused:boolean){
    const ctx=this.ctx;
    if(!ctx)return;
    (paused?ctx.suspend():ctx.resume()).catch(()=>{ /* browser gesture policy */ });
  }

  setVolumes(master:number,music:number,sfx:number,ambient=.65,night=false){
    this.volumes={master,music,sfx,ambient,night};
    this.applyVolumes();
  }

  private hushed=false;
  private acousticResolver:AcousticResolver|undefined;
  private radioVolume=.7;
  private reducedDynamicRange=false;
  setAcousticResolver(fn:AcousticResolver|undefined){this.acousticResolver=fn;}
  setRadioVolume(v:number){this.radioVolume=THREE.MathUtils.clamp(v,0,1);if(this.ctx)this.radioBus.gain.setTargetAtTime(this.radioVolume,this.ctx.currentTime,.03);}
  setReducedDynamicRange(on:boolean){this.reducedDynamicRange=on;this.applyVolumes();}

  private applyVolumes(initial=false){
    if(!this.ctx)return;
    if(initial)this.radioBus.gain.value=this.radioVolume;
    else this.radioBus.gain.setTargetAtTime(this.radioVolume,this.ctx.currentTime,.03);
    const {master,music,sfx,ambient,night}=this.volumes,t=this.ctx.currentTime;
    for(const [bus,level] of [[this.master,master],[this.effects,sfx],[this.music,music],[this.ambience,ambient]] as const){
      const quiet=this.hushed&&(bus===this.music||bus===this.ambience);
      const target=quiet?0:THREE.MathUtils.clamp(level,0,1);
      if(initial)bus.gain.value=target;
      else bus.gain.setTargetAtTime(target,t,this.hushed?.23:.06);
    }
    // Account for the compressor's automatic makeup gain in the quiet preset.
    this.trim.gain.setTargetAtTime(night ? 0.49:.86,t,.026);
    if(this.reducedDynamicRange){this.compressor.threshold.value=-14;this.compressor.ratio.value=3;}
    else{this.compressor.threshold.value=night?-27:-10;this.compressor.ratio.value=night?12:5;}
  }

  setMusicIntensity(v:number){this.pressure=THREE.MathUtils.clamp(v,0,1);}
  // Web Audio faces -Z by default. Follow the actual camera, including ramps and pitch.
  private forward=new THREE.Vector3();
  private up=new THREE.Vector3();
  follow(camera:THREE.Camera){
    if(!this.ctx) return;
    const listener=this.ctx.listener,p=this.ear.copy(camera.position);
    const f=this.forward.set(0,0,-1).applyQuaternion(camera.quaternion);
    const u=this.up.set(0,1,0).applyQuaternion(camera.quaternion);
    if(listener.positionX){
      listener.positionX.value=p.x; listener.positionY.value=p.y; listener.positionZ.value=p.z;
      listener.forwardX.value=f.x; listener.forwardY.value=f.y; listener.forwardZ.value=f.z;
      listener.upX.value=u.x; listener.upY.value=u.y; listener.upZ.value=u.z;
    }else{
      listener.setPosition(p.x,p.y,p.z);
      listener.setOrientation(f.x,f.y,f.z,u.x,u.y,u.z);
    }
  }

  update(dt:number,health:number,mix:Mix){
    if(!this.ctx)return;
    // A quiet interval can only start outside combat. Gate the entire mix,
    // including the convolution tail, without touching the user's sliders.
    const calm = health>=60 && this.pressure===0 && !mix.pickup && !mix.fire;
    this.stillTime += dt;
    // Defer a missed pause until the next safe lull between waves.
    if(!calm && this.silent)this.stillTime=0;
    if(this.silent && this.stillTime>this.nextPause+3.6){
      this.stillTime=0;
      this.nextPause=39+Math.random()*34;
    }
    if(!this.silent)this.stillTime=Math.min(this.nextPause,this.stillTime);
    this.setSilence(calm && this.stillTime>=this.nextPause);
    if(this.followUp>0){
      this.followUp-=dt;
      if(this.followUp<=0 && calm && !this.silent && !mix.hush)
        this.play('distant_steps',{ambient:true,volume:.54,rate:.81,pos:this.source});
    }
    if(this.hushed!==!!mix.hush){
      this.hushed=!!mix.hush;
      this.applyVolumes();
    }
    const p=this.ear,room=acoustics(p.x,p.z,this.office);
    const fire=this.office?0:Math.max(mix.fire??0,1-Math.hypot(p.x-6.1,p.z+5.1)/9);
    this.environment.update(room,mix.weather,mix.powered,mix.pickup,fire);
    this.score?.update(this.pressure,mix.powered,mix.pickup,health<40);
    if(health>0&&health<40){
      this.heartbeat-=dt;
      if(this.heartbeat<=0){
        this.heartbeat=.38+.012*health;
        this.play('heartbeat',{volume:1-health/46});
      }
    }else this.heartbeat=0;
    if(health>0&&health<32){
      this.breathing-=dt;
      if(this.breathing<=0){
        this.play('gasp',{volume:.92-health*.018,rate:1.13-health*.006});
        this.breathing=1.29+health*.033;
      }
    }else this.breathing=0;
    this.thunder-=dt*mix.weather;
    if(!this.office&&this.thunder<=0){
      this.thunder=13+Math.random()*23;
      this.play('thunder',{volume:.3+.53*room.wind});
    }
    this.detail-=dt;
    if(this.detail<=0){
      this.detail=5+Math.random()*9;
      // Leave breathing room for nearby threats during a rush.
      if(this.pressure>.74)return;
      // V5.5 environmental detail by zone: fluorescent hum and monitor
      // beeps in wards/labs, typewriters in the office, machinery in
      // plant rooms and the tunnel annex.
      const detailPool=this.office ? ['keys','paper','vent','phone','typewriter','fluorescent'] :
        room.id==='ward'||room.id==='lab' ? [room.detail||'vent','vent','fluorescent','monitor_beep'] :
        room.id==='tunnel'||room.id==='annex'||room.id==='research' ? [room.detail||'pipe','machinery','fluorescent'] :
        room.detail ? [room.detail,'vent','pounding','exhale'] :
        fire>.1 ? ['wreck','pipe'] : ['distant_steps','wreck'];
      const pool=detailPool.filter(id=>id!==this.lastDetail);
      const id=this.lastDetail=pool[Math.floor(Math.random()*pool.length)];
      const angle=Math.random()*Math.PI*2;
      const pos=new THREE.Vector3(p.x+Math.cos(angle)*5,p.y+.6,p.z+Math.sin(angle)*5);
      if(this.office && (id==='keys'||id==='phone'))
        pos.set(Math.round(p.x/20)*20,1.1,p.z>0?10:-10);
      if(id==='wreck')pos.set(6.1,1,-5.1);
      if(id==='distant_steps' || id==='pounding' || id==='keys'){
        // Continue across the same doorway instead of choosing another random bearing.
        this.source.copy(pos);
        this.source.x-=Math.sin(angle)*2.8;
        this.source.z+=Math.cos(angle)*2.8;
        this.followUp=1.35;
      }
      this.play(id,{ambient:true,volume:.76,rate:.91+Math.random()*.18,pos});
    }
  }

  private setSilence(value:boolean){
    if(this.silent===value || !this.ctx)return;
    this.silent=value;
    const gain=this.gate.gain,t=this.ctx.currentTime;
    gain.cancelScheduledValues(t);
    gain.setValueAtTime(gain.value,t);
    gain.linearRampToValueAtTime(value?0:1,t+(value?.28:.018));
  }

  play(soundId:string,opts:SoundOptions={}){
    const ctx=this.ctx;
    if(!ctx||opts.volume===0)return;
    const t=ctx.currentTime,p=opts.pos;
    if(this.silent){
      if(opts.ambient || soundId==='thunder' || soundId==='drip')return;
      this.stillTime=0;
      this.setSilence(false);
    }
    const distance=p?p.distanceTo(this.ear):0;
    const walker=soundId==='zombie_footstep';
    const vocal=!!vocalProfiles[soundId];
    const groan=vocal&&!['scream','grab','zombie_attack','wake'].includes(soundId);
    const gun=!!firearms[soundId]||soundId==='plasma';
    const background=opts.ambient||['drip','pipe','thunder'].includes(soundId);
    const incidental=soundId.endsWith('_hit')||['impact','ricochet','flesh','headshot','kill'].includes(soundId);
    if(distance>55||(walker&&distance>22)||(groan&&distance>34))return;
    const priority=background?0:walker||groan?(distance<6?2:0):
      soundId==='kill'||soundId==='headshot'?2:incidental?1:3;
    const gap=soundId==='door_pound'?.75:walker?(distance<6 ? 0.049:.112):groan ? 0.18:incidental ? 0.043:soundId==='empty' ? 0.11:0;
    const channel=(groan?'voice':soundId.endsWith('_hit')?'surface':soundId)+priority;
    if(gap&&t<(this.cooldown.get(channel)??0))return;
    if(priority<2&&this.voices.size>=20)return;
    if(this.voices.size>=28){
      let victim:Voice|undefined;
      for(const v of this.voices)if(v.priority<(victim?.priority??priority))victim=v;
      if(!victim)return;
      victim.gain.gain.setTargetAtTime(0,t,.003);
      victim.source.stop(t+.014);
      this.voices.delete(victim);
    }
    if(gap)this.cooldown.set(channel,t+gap);
    const room=acoustics(p?.x??this.ear.x,p?.z??this.ear.z,this.office);
    let id=soundId;
    if(walker||soundId==='footstep')id='step_'+room.floor;
    if(soundId==='impact'&&room.floor==='metal')id='metal_hit';
    const variant=this.variations.get(id)??0;
    if(gun||vocal||walker||incidental||soundId==='footstep')this.variations.set(id,(variant+1)%3);
    const bank=gun?this.bank:undefined;
    const key=id+':'+variant;
    let buffer=bank??this.buffers.get(key);
    if(!buffer){
      const samples=renderCue(id,variant);
      if(!samples.length)return;
      buffer=ctx.createBuffer(1,samples.length,sampleRate);
      buffer.getChannelData(0).set(samples);
      this.buffers.set(key,buffer);
    }
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=buffer;
    const spread=gun ? 0.061:groan||walker ? 0.2:.082;
    source.playbackRate.value=(opts.rate??1)*(1+spread*(Math.random()-.5));
    // Shared acoustic path: same attenuation/muffle the infected hear.
    const ac=p&&this.acousticResolver?this.acousticResolver(p):undefined;
    gain.gain.value=(opts.volume??1)*(ac?ac.attenuation:opts.blocked ? 0.49:1)*(walker ? 0.78:1);
    let output:AudioNode=source.connect(gain);
    const muffle=ac?ac.muffle:opts.blocked?930:null;
    if(muffle){
      const filter=ctx.createBiquadFilter();
      filter.frequency.value=muffle;
      output=output.connect(filter);
    }
    if(p&&distance>.38){
      const pan=ctx.createPanner();
      pan.panningModel=distance<14?'HRTF':'equalpower';
      // Preserve lateral cues beyond the near-field HRTF budget.
      pan.distanceModel='inverse';
      pan.rolloffFactor=background ? .62 : .83;
      pan.refDistance=3.6;

      pan.positionX.value=p.x;pan.positionY.value=p.y;pan.positionZ.value=p.z;
      output=output.connect(pan);
    }
    output.connect(opts.bus==='radio'?this.radioBus:background?this.ambience:this.effects);
    if(gun||soundId==='zombie_attack'||soundId==='explosion')this.environment.duck();
    if(soundId==='radio')this.score?.duck(2.6);
    else if(gun||soundId==='zombie_attack'||soundId==='explosion'||soundId==='grab')this.score?.duck(.24);
    const voice={source,gain,priority};
    this.voices.add(voice);
    source.onended=()=>{this.voices.delete(voice);source.disconnect();output.disconnect();};
    if(bank){
      const offset=(shotIds.indexOf(id)*3+variant)*shotDuration;
      // Release silent padding early so sustained fire leaves room for impacts.
      source.start(0,offset,id==='plasma'?.41:id==='shotgun'||id==='marksman'?.77:.6);
    }
    else source.start();
  }

  stop(){
    const ctx=this.ctx;
    if(!ctx)return;
    this.ctx=null;
    this.score=undefined;
    this.loading?.abort();
    this.bank=undefined;
    this.variations.clear();
    this.lastDetail='';
    this.voices.clear();
    this.buffers.clear();
    this.cooldown.clear();
    this.stillTime=this.followUp=0;
    this.nextPause=32;
    this.silent=false;
    this.heartbeat=this.pressure=0;
    this.thunder=12;
    this.detail=4;
    ctx.close().catch(()=>{ /* already closed */ });
  }
}

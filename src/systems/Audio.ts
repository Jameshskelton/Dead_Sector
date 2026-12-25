import * as THREE from 'three';
import {acoustics,Soundscape} from './Acoustics';
import {firearms,renderCue,sampleRate} from './Foley';

type SoundOptions={pos?:THREE.Vector3;volume?:number;rate?:number;blocked?:boolean};
type Mix={weather:number;powered:boolean;pickup:number};
type Voice={source:AudioBufferSourceNode;gain:GainNode;priority:number};

export class AudioSystem {
  office=false;
  private ctx:AudioContext|null=null;
  private master!:GainNode;
  private music!:GainNode;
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
  private detail=4;
  private thunder=12;
  private variation=0;

  get started(){return this.ctx!==null;}

  init(){
    if(this.ctx){this.pause(false);return;}
    try{this.ctx=new AudioContext({latencyHint:'interactive'});}catch{return;}
    const ctx=this.ctx;
    this.master=ctx.createGain();
    this.compressor=ctx.createDynamicsCompressor();
    this.compressor.attack.value=.003;
    this.compressor.release.value=.17;
    this.compressor.knee.value=9;
    this.trim=ctx.createGain();
    this.master.connect(this.compressor).connect(this.trim).connect(ctx.destination);
    this.effects=ctx.createGain();
    this.ambience=ctx.createGain();
    this.music=ctx.createGain();
    for(const bus of [this.effects,this.ambience,this.music])bus.connect(this.master);
    this.applyVolumes(true);
    this.environment=new Soundscape(ctx,this.effects,this.master,this.ambience,this.music);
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

  private applyVolumes(initial=false){
    if(!this.ctx)return;
    const {master,music,sfx,ambient,night}=this.volumes,t=this.ctx.currentTime;
    for(const [bus,level] of [[this.master,master],[this.effects,sfx],[this.music,music],[this.ambience,ambient]] as const){
      const target=THREE.MathUtils.clamp(level,0,1);
      if(initial)bus.gain.value=target;
      else bus.gain.setTargetAtTime(target,t,.012);
    }
    // Account for the compressor's automatic makeup gain in the quiet preset.
    this.trim.gain.setTargetAtTime(night ? 0.49:.86,t,.026);
    this.compressor.threshold.value=night?-27:-10;
    this.compressor.ratio.value=night?12:5;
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
    const p=this.ear,room=acoustics(p.x,p.z,this.office);
    const fire=this.office?0:Math.max(0,1-Math.hypot(p.x-6.1,p.z+5.1)/9);
    this.environment.update(room,mix.weather,mix.powered,mix.pickup,fire,this.pressure);
    if(health>0&&health<40){
      this.heartbeat-=dt;
      if(this.heartbeat<=0){
        this.heartbeat=.38+.012*health;
        this.play('heartbeat',{volume:1-health/46});
      }
    }else this.heartbeat=0;
    this.thunder-=dt*mix.weather;
    if(!this.office&&this.thunder<=0){
      this.thunder=13+Math.random()*23;
      this.play('thunder',{volume:.3+.53*room.wind});
    }
    this.detail-=dt;
    if(this.detail<=0){
      this.detail=5+Math.random()*12;
      if(room.detail)this.play(room.detail,{volume:.46,rate:.82+Math.random()*.41,
        pos:new THREE.Vector3(p.x+Math.random()*6-3,p.y+.91,p.z+Math.random()*6-3)});
    }
  }

  play(soundId:string,opts:SoundOptions={}){
    const ctx=this.ctx;
    if(!ctx||opts.volume===0)return;
    const t=ctx.currentTime,p=opts.pos;
    const distance=p?p.distanceTo(this.ear):0;
    const walker=soundId==='zombie_footstep',groan=soundId==='groan';
    const gun=!!firearms[soundId]||soundId==='plasma';
    const background=['drip','pipe','thunder'].includes(soundId);
    const incidental=['impact','flesh','headshot'].includes(soundId);
    if(distance>55||(walker&&distance>22)||(groan&&distance>34))return;
    const priority=walker||groan?(distance<6?2:0):background?0:incidental?1:3;
    const gap=walker?(distance<6 ? 0.049:.112):groan ? 0.18:incidental ? 0.043:soundId==='empty' ? 0.11:0;
    const channel=soundId+priority;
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
    if(soundId==='impact'&&room.floor==='metal')id='ricochet';
    const variant=(gun||groan||walker||soundId==='footstep')?this.variation++%3:0;
    const key=id+':'+variant;
    let buffer=this.buffers.get(key);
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
    gain.gain.value=(opts.volume??1)*(opts.blocked ? 0.49:1)*(walker ? 0.78:1);
    let output:AudioNode=source.connect(gain);
    if(opts.blocked){
      const filter=ctx.createBiquadFilter();
      filter.frequency.value=930;
      output=output.connect(filter);
    }
    if(p&&distance>.38){
      const pan=ctx.createPanner();
      pan.panningModel=distance<14?'HRTF':'equalpower';
      pan.distanceModel='inverse';
      pan.refDistance=3.6;
      pan.rolloffFactor=.83;
      pan.positionX.value=p.x;pan.positionY.value=p.y;pan.positionZ.value=p.z;
      output=output.connect(pan);
    }
    output.connect(background?this.ambience:this.effects);
    if(gun||soundId==='zombie_attack'||soundId==='explosion')this.environment.duck();
    const voice={source,gain,priority};
    this.voices.add(voice);
    source.onended=()=>{this.voices.delete(voice);source.disconnect();output.disconnect();};
    source.start();
  }

  stop(){
    const ctx=this.ctx;
    if(!ctx)return;
    this.ctx=null;
    this.voices.clear();
    this.buffers.clear();
    this.cooldown.clear();
    this.heartbeat=this.pressure=0;
    this.thunder=12;
    this.detail=4;
    ctx.close().catch(()=>{ /* already closed */ });
  }
}

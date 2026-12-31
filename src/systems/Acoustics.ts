import {passageAt} from '../world/MapData';
import {inMercy,lanes,inTunnel,serviceLink} from '../world/Elevation';
import type {Surface} from './Foley';

type Room={id:string; floor:Surface; reflections:number; wind:number; plant:number; hiss:number; detail:string;
  /** Indoor zones muffle exterior sounds; outdoor zones carry them. */ indoor:boolean;
  /** 0..1 sound absorption - small hard rooms ring, soft rooms swallow. */ absorption:number;
  /** 0..1 ambient machinery/ventilation masking - quieter sounds are lost in it. */ noiseFloor:number};
const rooms:Record<string,Room>={
  office:{id:'office',floor:'wood',reflections:.21,wind:0,plant:.4,hiss:.45,detail:'',indoor:true,absorption:.55,noiseFloor:.42},
  yard:{id:'yard',floor:'concrete',reflections:.045,wind:1,plant:0,hiss:0,detail:'',indoor:false,absorption:.05,noiseFloor:.12},
  garage:{id:'garage',floor:'metal',reflections:.14,wind:.64,plant:.32,hiss:0,detail:'pipe',indoor:true,absorption:.3,noiseFloor:.55},
  roof:{id:'roof',floor:'metal',reflections:.024,wind:1.5,plant:0,hiss:0,detail:'',indoor:false,absorption:.04,noiseFloor:.3},
  ramp:{id:'ramp',floor:'metal',reflections:.19,wind:.54,plant:.18,hiss:.16,detail:'',indoor:true,absorption:.25,noiseFloor:.3},
  research:{id:'research',floor:'metal',reflections:.45,wind:.03,plant:.33,hiss:.72,detail:'drip',indoor:true,absorption:.2,noiseFloor:.5},
  tunnel:{id:'tunnel',floor:'metal',reflections:.5,wind:.04,plant:.84,hiss:.22,detail:'pipe',indoor:true,absorption:.15,noiseFloor:.72},
  ward:{id:'ward',floor:'tile',reflections:.31,wind:.09,plant:.1,hiss:.58,detail:'drip',indoor:true,absorption:.38,noiseFloor:.34},
  lab:{id:'lab',floor:'tile',reflections:.24,wind:.1,plant:.43,hiss:.97,detail:'drip',indoor:true,absorption:.3,noiseFloor:.6},
  armory:{id:'armory',floor:'metal',reflections:.21,wind:.14,plant:.22,hiss:.14,detail:'pipe',indoor:true,absorption:.28,noiseFloor:.4},
  barracks:{id:'barracks',floor:'wood',reflections:.108,wind:.21,plant:0,hiss:.091,detail:'pipe',indoor:true,absorption:.6,noiseFloor:.22},
  bunker:{id:'bunker',floor:'metal',reflections:.3,wind:.09,plant:.51,hiss:.13,detail:'pipe',indoor:true,absorption:.22,noiseFloor:.58},
  annex:{id:'annex',floor:'metal',reflections:.26,wind:.04,plant:1.42,hiss:.51,detail:'pipe',indoor:true,absorption:.18,noiseFloor:.9}
};

/** Noise floor (machinery masking) of the zone at a position. */
export function zoneNoiseFloor(x:number,z:number,office=false):number{return acoustics(x,z,office).noiseFloor;}

export function acoustics(x:number,z:number,office=false):Room{
  if(office)return rooms.office;
  if(inMercy(x))return z<=-32?rooms.roof:z<=-8?rooms.lab:z<=16?rooms.ward:rooms.bunker;
  const passage=passageAt(x,z);
  if(passage)return passage.cold?rooms.research:rooms.tunnel;
  const link=serviceLink(x,z);
  if(link)return link.id==='decon'?rooms.research:rooms.tunnel;
  if(inTunnel(x,z))return x>0?rooms.research:rooms.tunnel;
  for(const l of lanes)if(x>=l.left&&x<=l.right&&z>=l.north&&z<=l.south)
    return l.height>0?rooms.roof:rooms.ramp;
  if(x>=18&&x<=37&&z>=-34&&z<=-13)return rooms.ward;
  if(x>=-39&&x<=-18&&z>=-24&&z<=-13)return rooms.garage;
  if(Math.abs(x)<=14&&z>=-30&&z<=-12)return rooms.barracks;
  if(Math.abs(z)<=8&&Math.abs(x)>=16&&Math.abs(x)<=38)return x>0?rooms.lab:rooms.armory;
  if(x>=-34&&x<=-20&&z>=14&&z<=22)return rooms.annex;
  if(Math.abs(x)<=14&&z>=12.5&&z<=30)return rooms.bunker;
  return rooms.yard;
}

const layers=['wind','rain','hiss','plant','rotor','fire','lights','duct'] as const;
type Layer=typeof layers[number];

// Pre-render periodic beds with a short wraparound splice to avoid loop clicks.
export function texture(kind:Layer,length=4,rate=16000){
  const samples=length*rate;
  const out=new Float32Array(samples);
  let low=0,slow=0,fast=0,seed=811+layers.indexOf(kind)*271;
  const wave=(cycles:number)=>Math.sin(2*Math.PI*cycles);
  for(let i=0;i<samples+800;i++){
    const t=i/rate,n=((seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648)-1;
    low+=.083*(n-low);slow+=.019*(n-slow);fast+=.54*(n-fast);
    let v=0;
    switch(kind){
      case 'wind':v=(low-slow)*(.51+.25*wave(.25*t)+.12*wave(.75*t));break;
      case 'rain':v=(fast-low)*.32+low*.29;break;
      case 'hiss':v=(fast-low)*.14+.023*wave(891*t)*(.61+.39*wave(.5*t));break;
      case 'plant':v=low*.31+.12*wave(59*t)+.063*wave(118*t+.061*wave(3*t))+.04*wave(177*t);break;
      case 'rotor':v=(.51*low+.24*wave(47*t)+.092*wave(94*t))*(.62+.38*wave(12*t+.08*wave(.5*t)));break;
      case 'fire':v=.51*low+.18*fast+(n>.991 ? 0.59:0);break;
      case 'lights':
        v=(.077*wave(120*t)+.037*wave(240*t)+.018*wave(960*t)+.027*fast)
          *(.83+.09*wave(.75*t)+.08*wave(7*t));break;
      case 'duct':v=(.55*slow+.16*low+.054*wave(72*t+.13*wave(2*t)))*(.74+.26*wave(.5*t));break;
    }
    if(i<samples)out[i]=v;
    else{
      const j=i-samples;
      out[j]=out[j]*j/800+v*(1-j/800);
    }
  }
  return out;
}

export class Soundscape{
  private levels=new Map<Layer,GainNode>();
  private wet:GainNode;
  private filter:BiquadFilterNode;
  private next=0;
  private duckUntil=0;
  constructor(private ctx:AudioContext,fx:GainNode,output:GainNode,ambience:GainNode){
    // One stereo impulse response shared by all world sounds. The dry path
    // keeps the initial transient localizable even in a long concrete corridor.
    const impulse=ctx.createBuffer(2,Math.ceil(ctx.sampleRate*.74),ctx.sampleRate);
    for(let ch=0;ch<2;ch++){
      const a=impulse.getChannelData(ch);
      for(let i=Math.round(ctx.sampleRate*.014);i<a.length;i++)
        a[i]=(Math.random()*2-1)*Math.exp(-6*i/a.length)*.021;
      for(const ms of [22,49,87,131])a[Math.floor((ms+ch*4)*ctx.sampleRate/1000)]+=.46;
    }
    const echo=ctx.createConvolver();
    echo.normalize=false;
    echo.buffer=impulse;
    const damp=this.filter=ctx.createBiquadFilter();
    damp.frequency.value=2900;
    this.wet=ctx.createGain();
    this.wet.gain.value=.04;
    fx.connect(damp).connect(echo).connect(this.wet).connect(output);
    for(const kind of layers){
      const samples=texture(kind),buffer=ctx.createBuffer(1,samples.length,16000);
      buffer.getChannelData(0).set(samples);
      const src=ctx.createBufferSource();
      const level=ctx.createGain();
      level.gain.value=0;
      this.levels.set(kind,level);
      src.loop=true;src.buffer=buffer;
      src.connect(level).connect(ambience);
      src.start();
    }
  }
  duck(){this.duckUntil=this.ctx.currentTime+.19;this.next=0;}
  update(room:Room,weather:number,powered:boolean,rotor:number,fire:number){
    const t=this.ctx.currentTime;
    if(t<this.next)return;
    this.next=t+.1;
    const duck=t<this.duckUntil ? 0.56:1;
    // Let the ventilation cut out between distant events. Keep local threats audible.
    const cycle = t % 93;
    const hush = cycle < 68 ? 1 : cycle < 74 ? 0 : Math.min(1,(cycle-74)/4);
    const levels:Record<Layer,number>={
      lights:room===rooms.office?.32:room.hiss*(powered?.19:0),
      duct:room===rooms.office?.31:room.plant*(powered?.25:.08),
      wind:.215*room.wind,rain:room===rooms.office?0:weather*(.049+.184*room.wind),plant:room.plant*(powered ? 0.249:.041),
      hiss:room.hiss*(powered ? 0.172:.086),fire:.156*fire,rotor:.38*rotor,
    };
    for(const [kind,node] of this.levels)
      node.gain.setTargetAtTime(levels[kind]*duck*(kind==="rotor" || kind==="fire" ? 1 : hush),t,duck<1 ? 0.048:.38);
    // Softer furnishings absorb the top end of reflected footsteps.
    this.filter.frequency.setTargetAtTime(4800-3800*room.absorption,t,.18);
    this.wet.gain.setTargetAtTime(room.reflections*(powered ? 1 : 1.22),t,.12);
  }
}

// "The Line Is Open" — slow, independently phrased parts over a D pedal.
// Each instrument is rendered once. Pitch and duration breathe together like
// tape playback, so the four phrases drift past each other without a loop cut.
type Site='outpost'|'office'|'hospital';
type Voice='bow'|'wire'|'reed'|'glass'|'tine'|'veil';
type Part='bass'|'chord'|'memory'|'tension';
const parts:Part[]=['bass','chord','memory','tension'];
const scores:Record<Site,{shift:number;chord:Voice;memory:Voice;notes:number[]}> = {
  outpost:{shift:0,chord:'wire',memory:'glass',notes:[7,1,0,10,7,6,1]},
  office:{shift:3,chord:'reed',memory:'tine',notes:[7,3,2,10,6,3,1,0]},
  hospital:{shift:-2,chord:'reed',memory:'glass',notes:[0,1,7,6,0,3,1,10,6]},
};
const instruments:Record<Voice,[number,number,number]>={
  // Fundamental, duration, time to crest.
  bow:[73.416,14,4.5],wire:[146.832,11,5.8],reed:[146.832,12,4.8],
  glass:[293.665,9,2.2],tine:[293.665,8,.16],veil:[146.832,10,4.4]
};
export const scoreRate=12000;
const library=new Map<Voice,Float32Array[]>();
const tau=2*Math.PI;
const sin=Math.sin;

// Narrow, nearly mono bass. The upper voices spread through slow pitch drift
// and staggered early reflections, leaving sharp transients to world sounds.
export function instrument(voice:Voice){
  const cached=library.get(voice);
  if(cached)return cached;
  const [hz,seconds,attack]=instruments[voice];
  const dry=new Float32Array(seconds*scoreRate);
  let seed=317,grain=0,phase=0,breath=0;
  for(let i=0;i<dry.length;i++){
    const t=i/scoreRate;
    grain+=.04*((seed=Math.imul(1664525,seed)+1013904223>>>0)/2147483648-1-grain);
    breath+=.006*(grain-breath);
    const wow=.0027*sin(t*1.87)+.0016*sin(t*3.31);
    phase+=tau*hz/scoreRate*(1+wow*(voice==='tine'?2.4:1));
    const p=phase;
    const swell=sin(Math.PI*.5*Math.min(1,t/attack))**2;
    const fade=Math.cos(Math.PI*.5*Math.max(0,t-attack)/(seconds-attack))**2;
    let v=0;
    switch(voice){
      case 'bow':
        v=sin(p)+.43*sin(2*p+.26*sin(1.7*t))+.22*sin(3.003*p)+.09*sin(5*p+grain)
          +.22*(grain-breath)*sin(4*p)+.07*sin(6.015*p+.83*sin(t));
        break;
      case 'wire':
        v=.58*sin(p)+.32*sin(p*1.013)+.24*sin(2.014*p)+.13*sin(3.91*p+.7*sin(t))+.08*sin(5.38*p)
          +.17*grain*sin(3.91*p)+.1*sin(1.502*p+.4*sin(.59*t));
        break;
      case 'reed':
        v=.69*sin(p)+.26*sin(3*p)+.12*sin(5*p)+.24*sin(1.006*p)+.13*grain*sin(2*p);
        break;
      case 'glass':
        v=.55*sin(p)+.27*sin(p*1.004)+.16*sin(2.73*p)+.09*sin(4.17*p);
        break;
      case 'tine':
        v=Math.exp(-.54*t)*(.84*sin(p+1.3*Math.exp(-2*t)*sin(2*p))+.23*sin(p*1.009)+.14*sin(3.52*p));
        break;
      case 'veil':
        v=(.58+.29*sin(2.5*t)+.13*sin(4.3*t))*(sin(p)+.47*sin(1.057*p)+.21*sin(2.01*p+grain));
        break;
    }
    dry[i]=v*swell*fade;
  }
  const channels=[-1,1].map(side=>{
    const samples=new Float32Array(dry.length);
    // Four unequal paths give the hollow instruments a diffuse, ringing tail.
    const width=voice==='bow'?.06:voice==='tine'?.43:.36;
    const a=Math.round(scoreRate*(.153+side*.014));
    const b=Math.round(scoreRate*(.311-side*.023));
    const c=Math.round(scoreRate*(.419+side*.031));
    const d=Math.round(scoreRate*(.577-side*.017));
    for(let i=0;i<dry.length;i++){
      const tail=(i>=a?samples[i-a]:0)*.67+(i>=b?samples[i-b]:0)*.54
        -(i>=c?samples[i-c]:0)*.49+(i>=d?samples[i-d]:0)*.43;
      samples[i]=dry[i]+width*tail;
      if(i>dry.length-scoreRate)samples[i]*=(dry.length-i)/scoreRate;
    }
    return samples;
  });
  library.set(voice,channels);
  return channels;
}

export class HorrorScore {
  private next={bass:0,chord:0,memory:0,tension:0};
  private index={bass:0,chord:0,memory:0,tension:0};
  private buffers=new Map<Voice,AudioBuffer>();
  private mix:Record<Part,GainNode>;
  private bus:GainNode;
  private nextMix=0;
  private duckUntil=0;
  private ducked=false;
  private arrangement:typeof scores[Site];

  constructor(private ctx:AudioContext,output:GainNode,site:Site,seed=0){
    this.arrangement=scores[site];
    // Keep the opening pedal fixed. Rotate the other parts independently so
    // replaying a seed restores its phrasing without consuming gameplay RNG.
    this.index.chord=(seed>>>0)%9;
    this.index.memory=(seed>>>8)%this.arrangement.notes.length;
    this.index.tension=(seed>>>16)%8;
    this.bus=ctx.createGain();
    this.bus.gain.value=1;
    this.bus.connect(output);
    const track=()=>{
      const node=ctx.createGain();
      node.gain.value=0;
      node.connect(this.bus);
      return node;
    };
    this.mix={bass:track(),chord:track(),memory:track(),tension:track()};
    const voices:Voice[]=['bow',this.arrangement.chord,this.arrangement.memory,'veil'];
    for(const voice of voices){
      const samples=instrument(voice);
      const buffer=ctx.createBuffer(2,samples[0].length,scoreRate);
      samples.forEach((channel,i)=>buffer.getChannelData(i).set(channel));
      this.buffers.set(voice,buffer);
    }
    const now=ctx.currentTime;
    this.next={bass:now,chord:now+.7,memory:now+5.3,tension:now+1.6};
  }

  duck(seconds:number){
    const now=this.ctx.currentTime;
    this.duckUntil=Math.max(this.duckUntil,now+seconds);
    if(!this.ducked)this.bus.gain.setTargetAtTime(.45,now,.045);
    this.ducked=true;
  }

  update(pressure:number,powered:boolean,evac:number,critical:boolean){
    const now=this.ctx.currentTime;
    if(now<this.nextMix)return;
    this.nextMix=now+.15;
    if(this.ducked&&now>=this.duckUntil){
      this.bus.gain.setTargetAtTime(1,now,.68);
      this.ducked=false;
    }
    const tension=Math.min(1,pressure+(powered?0:.12)+evac*.28);
    // Pull the low end away from the injury heartbeat. High danger changes
    // the interval density instead of raising the level of the whole mix.
    this.mix.bass.gain.setTargetAtTime(critical?.031:.062,now,critical?.23:1.4);
    this.mix.chord.gain.setTargetAtTime(.041+.017*tension,now,1.9);
    this.mix.memory.gain.setTargetAtTime(.044-.025*pressure,now,1.1);
    this.mix.tension.gain.setTargetAtTime(.052*tension*tension,now,1.3);

    const {shift,chord,memory,notes}=this.arrangement;
    for(const part of parts){
      if(this.next[part]>now+.45)continue;
      const i=this.index[part]++;
      let voice:Voice,interval:number,spacing:number;
      switch(part){
        case 'bass':
          voice='bow';interval=[0,0,-5,0,-2,0,-5][i%7];spacing=.57;
          break;
        case 'chord':
          voice=chord;interval=[7,3,0,1,7,-2,3,6,0][i%9];spacing=.73;
          break;
        case 'memory':
          voice=memory;interval=notes[i%notes.length];spacing=[1.76,.71,2.48,1.34,2.12][i%5];
          break;
        case 'tension':
          voice='veil';interval=[1,6,1,-1,3,6,0,1][i%8];spacing=.79;
          break;
      }
      const source=this.ctx.createBufferSource();
      source.buffer=this.buffers.get(voice)!;
      source.playbackRate.value=2**((shift+interval)/12);
      source.connect(this.mix[part]);
      source.onended=()=>source.disconnect();
      // Skip elapsed time after a background-tab stall. Never queue a backlog.
      const start=Math.max(now,this.next[part]);
      source.start(start);
      this.next[part]=start+spacing*instruments[voice][1]/source.playbackRate.value;
    }
  }
}

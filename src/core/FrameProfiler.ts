const timings={sim:0,visuals:0,render:0,steps:0,player:0,weapons:0,zombies:0,flow:0,waves:0,other:0};
type Timing=keyof typeof timings;
const keys=Object.keys(timings) as Timing[];
const windowSize=120;

// Fixed storage in the frame loop. Only sort a copy on HUD refresh or QA queries.
export class FrameProfiler {
  readonly frame={...timings};
  private samples=Array.from({length:windowSize},()=>({...timings,ms:0}));
  private totals={...timings};
  private cursor=0;
  private count=0;
  private droppedMs=0;

  begin(){
    for(const key of keys) this.frame[key]=0;
  }

  record(ms:number,droppedMs:number){
    const slot=this.samples[this.cursor];
    this.cursor=(this.cursor+1)%windowSize;
    for(const key of keys){
      this.totals[key]+=this.frame[key]-(this.count===windowSize?slot[key]:0);
      slot[key]=this.frame[key];
    }
    slot.ms=ms;
    this.count=Math.min(windowSize,this.count+1);
    this.droppedMs+=droppedMs;
    return this.cursor%15===0;
  }

  summary(){
    const times=this.samples.slice(0,this.count).map(s=>s.ms).sort((a,b)=>a-b);
    const average={...timings};
    for(const key of keys) average[key]=this.totals[key]/(this.count||1);
    const frameMs=times.reduce((sum,v)=>sum+v,0)/(this.count||1);
    return {
      frames:this.count,frameMs,fps:frameMs?1000/frameMs:0,
      p95:times[Math.ceil(this.count*.95)-1]??0,p99:times[Math.ceil(this.count*.99)-1]??0,
      slow:times.filter(ms=>ms>1000/30).length,droppedMs:this.droppedMs,average
    };
  }
}

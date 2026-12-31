import type {RecordV1} from './FacilityMemory';

// Only known decisions become dialogue. Never speak arbitrary save data.
export function recollection(choice:string){
  const offer=/^W(10|15|20|25|30) (extract|stay)$/.exec(choice);
  if(offer)return offer[2]==='stay'
    ?'Wave '+offer[1]+'. You waved the helicopter off. I stayed too.'
    :'You called for a pickup on wave '+offer[1]+'. I answered first.';
  const relay=/^Relay ([123]) cut$/.exec(choice);
  if(relay)return 'You cut relay '+relay[1]+'. Which wire is carrying my voice?';
  switch(choice){
    case 'Recovered lost research':return 'You picked up the copy. Your prints were already on it.';
    case 'Sample · carrier':return 'You chose to take it out. Tell me where you were taking us.';
    case 'Sample · ashes':return 'You chose the furnace. I remember the heat.';
    case 'Sample · silence':return 'You chose silence. Listen to how well that worked.';
  }
}

const sequences=[
  ['static'],
  ['gun','movement','steps'],
  ['window','gaze','gun','movement'],
  ['voice','sighting','gaze','window','gun'],
  ['loop','voice','gaze','sighting','gun','window']
] as const;
export type SignalCue=typeof sequences[number][number];

export class SignalMind {
  private counts=[0,0,0,0,0];
  private spoken=0;
  private lastGun='';
  reset(saved?:ReturnType<SignalMind['snapshot']>){
    this.counts=saved?.counts.slice()??[0,0,0,0,0];
    this.spoken=saved?.spoken??0;
    this.lastGun=saved?.lastGun??'';
  }
  snapshot(){return {counts:this.counts.slice(),spoken:this.spoken,lastGun:this.lastGun};}
  fired(id:string){this.lastGun=id;}
  weapon(previous?:RecordV1){return this.lastGun||previous?.signature||previous?.weapon?.id;}
  next(level:number):SignalCue{
    const tier=Math.min(4,Math.max(0,Math.floor(level/20)));
    const cues=sequences[tier];
    return cues[this.counts[tier]++%cues.length];
  }
  line(previous:RecordV1|undefined,choices:string[],room:string){
    const lines:string[]=[];
    for(const choice of [...(previous?.decisions??[])].reverse()){
      const line=recollection(choice);
      if(line)lines.push('Last deployment. '+line);
    }
    for(const choice of [...choices].reverse()){
      const line=recollection(choice);
      if(line)lines.push(line);
    }
    if(previous)lines.push('Last contact in '+previous.room+'. You went quiet on wave '+previous.wave+'.');
    lines.push('I have two signals in '+room+'. Both of them are yours.');
    return 'ECHO / '+lines[this.spoken++%lines.length];
  }
}

import {randomStream} from '../core/SeededRandom';
import type {Operation} from './Operation';

export const records=[
  ['Flight plan','Two helicopters left the pad. The second one was booked under your name.'],
  ['Tower log','At 18:41 the pilot asked permission to land. At 18:42 he asked permission to die.'],
  ['Intake form','The pilot’s dental records match every member of the recovery crew.'],
  ['Range card','The targets we buried yesterday walked back to the firing line.'],
  ['Black box','There was no missile. The rotor stopped when the passengers began to sing.'],
  ['Manifest','One bag of earth from Saint Mercy. Return unopened if it starts breathing.'],
  ['Night register','The bed in 317 was removed in March. We still turn it down at nine.'],
  ['Transfer slip','Destination erased. Under the ink you can just make out the words OUTPOST 13.'],
  ['Theatre notes','The incision closed around the scalpel. The surgeon felt a hand take it.'],
  ['Blood film','Under magnification the cells form a perfect map of the helipad.'],
  ['Visitor book','Your mother signed you out at 03:17. You signed her back in at 03:16.'],
  ['Last rites','The chaplain stopped mid-prayer. The switchboard finished the verse.'],
] as const;

export const orders=[
  ['Clean shot','Headshot kills',8],
  ['Cold steel','Knife kills',4],
  ['Keep your distance','Direct kills from 12 m or farther',6],
  ['Sidearm drill','M9 or Hammer kills',10],
  ['Close quarters','Direct kills within 4 m',10],
  ['Watch the sights','Kills while fully aimed',12],
] as const;

function shuffle(values:number[],draw:()=>number){
  for(let i=values.length-1;i>0;i--){
    const j=Math.floor(draw()*(i+1));
    [values[i],values[j]]=[values[j],values[i]];
  }
  return values;
}

// The route is a pure function of the map and seed. Save only player actions.
export class Dossier {
  readonly route:{slot:number;record:number}[];
  readonly schedule:number[];
  constructor(seed:number,ward:boolean){
    const draw=randomStream(seed^(ward?0x0317cafe:0x1842cafe));
    const slots=shuffle([1,2,3,4,6,8,9],draw);
    this.route=shuffle([0,1,2,3,4,5],draw).slice(0,3)
      .map((id,i)=>({slot:slots[i],record:id+(ward?6:0)}));
    this.schedule=shuffle(orders.map((_,i)=>i),draw);
  }
  order(wave:number){return this.schedule[Math.min(5,Math.max(0,Math.floor((wave-1)/5)))];}
  advance(op:Operation,wave:number,id:string,head:boolean,range:number,aimed:boolean){
    const n=this.order(wave),count=op.progress[n],goal=orders[n][2];
    if(count>=goal||wave<1||wave>30||op.extraction!=='none')return false;
    const qualifies=[head,id==='knife',range>=12,id==='m9'||id==='hammer',range<=4,aimed];
    if(!qualifies[n]||++op.progress[n]<goal)return false;
    op.bonus+=75;
    return true;
  }
}

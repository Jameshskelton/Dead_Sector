import type {Operation} from './Operation';

export type Dispatch={power:boolean;doctor:boolean;research:boolean;outbreak:boolean};
export const emptyDispatch=():Dispatch=>({power:false,doctor:false,research:false,outbreak:false});
const key=(ward:boolean)=>'dead-sector.dispatch.'+(ward?'mercy':'outpost');
export function incoming(ward:boolean){
  try{
    const saved=JSON.parse(localStorage.getItem(key(ward))||'null');
    if(saved&&Object.keys(emptyDispatch()).every(k=>typeof saved[k]==='boolean'))return saved as Dispatch;
  }catch{ /* Private browsing or damaged record. */ }
}
export function report(d:Dispatch){
  return [d.power?'GRID ONLINE':'GRID DOWN',d.doctor?'MEDIC ON CALL':'NO MEDIC',
    d.research?'ARCHIVE KEY':'NO DATA',d.outbreak?'MUTATION ALERT':'CONTAINED'].join(' · ');
}
// The receiving run freezes its dispatch at deployment. A later extraction
// cannot rewrite the consequences of an in-progress checkpoint.
export class Region {
  dispatch=emptyDispatch();
  rescued=false;
  decoded=false;
  fans=false;
  suppressed=false;
  pharmacy=false;
  dose=0;
  liftCooldown=0;
  constructor(ward:boolean){
    this.dispatch=incoming(ward)??emptyDispatch();
  }
  snapshot(){return {...this,dispatch:{...this.dispatch}};}
  publish(op:Operation,power:boolean){
    const outcome=op.ending(true);
    const result:Dispatch={power,doctor:this.rescued,research:op.step>=11||this.decoded,
      outbreak:outcome==='carrier'||outcome==='retreat'};
    try{localStorage.setItem(key(!op.mercy),JSON.stringify(result));return result;}
    catch{return undefined;}
  }
  mutate(queue:string[],wave:number){
    if(!this.dispatch.outbreak||wave<3)return;
    // Replace a special, never add another enemy or displace a boss.
    const slot=queue.findIndex(id=>id!=='boss'&&id!=='shambler');
    if(slot!==-1)queue[slot]=wave%2?'screamer':'brute';
  }
  air(dt:number,z:number,power:boolean){
    this.liftCooldown=Math.max(0,this.liftCooldown-dt);
    const contaminated=z>=-24&&z<=-8&&!(this.fans&&power);
    this.dose=Math.max(0,Math.min(14,this.dose+dt*(contaminated?1:-3)));
    return contaminated;
  }
}

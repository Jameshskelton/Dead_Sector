import type {Game} from '../Game';
import {endings,type Ending} from '../systems/Operation';
import {SaveStore} from './SaveStore';
const store = new SaveStore();

export type Checkpoint=ReturnType<Game['checkpointData']>;


// Detect truncated or accidentally edited saves before mutating a live game.
function checksum(text:string){
  let n=0;
  for(let i=0;i<text.length;i++)n=(Math.imul(n,31)+text.charCodeAt(i))|0;
  return n;
}
export class CampaignSave {
  private data='';
  readonly seen=new Set<Ending>();
  private readonly slot:string;
  private readonly archive:string;
  constructor(private mercy=false){
    const suffix=mercy?'.mercy':'';
    this.slot='dead-sector.checkpoint.v4'+suffix;
    this.archive='dead-sector.endings.v4'+suffix;
    try{
      this.data=localStorage.getItem(this.slot)??'';
      const ids=JSON.parse(localStorage.getItem(this.archive)??'[]');
      if(Array.isArray(ids))for(const id of ids)if(Object.hasOwn(endings,id))this.seen.add(id);
    }catch{ /* Storage unavailable. Keep the session playable. */ }
  }
  get unlocked(){return this.seen.has('carrier')||this.seen.has('ashes')||this.seen.has('silence');}
  read():Checkpoint|undefined{
    try{
      const {version,body,sum}=JSON.parse(this.data);
      if(version!==1||typeof body!=='string'||checksum(body)!==sum)return;
      const save:Checkpoint=JSON.parse(body);
      if(Number.isInteger(save.wave)&&save.wave>=1&&save.wave<=30&&save.op.extraction!=='assault')return save;
    }catch{ /* No compatible checkpoint. */ }
  }
  write(save:Checkpoint){
    const body=JSON.stringify(save);
    this.data=JSON.stringify({version:1,body,sum:checksum(body)});
    let ok = false;
    try{localStorage.setItem(this.slot,this.data); ok = true;}catch{ /* memory only */ }
    // Durable IndexedDB slot 0 (async, best-effort); localStorage remains the sync fallback.
    void store.write(this.mercy?1:0,save);
    return ok;
  }
  finish(ending:Ending,attempt:string,paid:number){
    this.seen.add(ending);
    const saved=this.read();
    if(saved?.attempt===attempt){
      if(ending==='lost')this.write({...saved,paid});
      else{
        this.data='';
        void store.delete(this.mercy?1:0);
        try{localStorage.removeItem(this.slot);}catch{ /* memory only */ }
      }
    }
    try{localStorage.setItem(this.archive,JSON.stringify([...this.seen]));}catch{ /* memory only */ }
  }
}

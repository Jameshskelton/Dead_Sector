import {recollection} from './SignalMind';
// Campaign-only companion to Echoes. No global RNG, render loop or save key
// dependencies. Positions are world coordinates, including Saint Mercy's offset.
export type Site = 'outpost' | 'hospital' | 'office';
export type Point = {x:number; z:number};
type StoragePort = Pick<Storage,'getItem'|'setItem'|'removeItem'>;
export type WeaponTrace = {id:string; attachment?:string};
export type Frame = Point & {t:number; yaw:number; hp:number; infected:Point[]; fired:boolean};
type Board = Point & {id:string; remaining:number};
type Hold = Point & {room:string; seconds:number; shots:number};
export type RecordV1 = {
  decisions?:string[];
  run:string; site:Site; wave:number; room:string; end:Point; frames:Frame[];
  boards:Board[]; weapon?:WeaponTrace; signature?:string; hold?:Hold;
  generator?:Point; wreck?:Point; research:boolean; frequency?:number;
};
export type Tick = Point & {
  seconds:number; room:string; yaw:number; hp:number; infected:readonly Point[];
  wave:number; safe:boolean; inCombat:boolean; protected:boolean;
  receiver?:number; // omit when holstered, switched off or depleted
};
export type Incident =
  | {kind:'investigate'; at:Point; limit:3; seconds:12}
  | {kind:'transmission'; text:string; frequency?:number; distorted:boolean}
  | {kind:'gunshot'; at:Point; weapon:string};

type History = {version:1; site:Site; last:string; records:RecordV1[]};
type Shot = {id:string; count:number};
type State = {
  elapsed:number; nextSample:number; fired:boolean; frames:Frame[];
  shots:Shot[]; rooms:Hold[]; boards:Board[]; generator?:Point; wreck?:Point;
  retryAt?:number; played:string[]; tunedSeconds:number; radioCount:number; source?:string;
};
const point=({x,z}:Point):Point=>({x,z});
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
const valid=(p:Point)=>p!=null&&Number.isFinite(p.x)&&Number.isFinite(p.z)&&Math.abs(p.x)<10000&&Math.abs(p.z)<10000;
const key=(site:Site)=>'dead-sector.facility.v1.'+site;
const copy=<T>(obj:T):T=>JSON.parse(JSON.stringify(obj));
const fresh=():State=>({elapsed:0,nextSample:0,fired:false,frames:[],shots:[],rooms:[],boards:[],played:[],tunedSeconds:0,radioCount:0});
const bounded=(v:unknown,n:number)=>typeof v==='string'&&v.length>0&&v.length<=n;
function validate(r:RecordV1,site:Site){
  return r && r.site===site && bounded(r.run,128)&&bounded(r.room,100)&&valid(r.end)
    &&Number.isInteger(r.wave)&&r.wave>=0&&r.wave<=9999&&typeof r.research==='boolean'
    &&(r.decisions===undefined||(Array.isArray(r.decisions)&&r.decisions.length<=6&&r.decisions.every(d=>bounded(d,48))))
    &&Array.isArray(r.frames)&&r.frames.length<=32&&r.frames.every(f=>valid(f)&&
      [f.hp,f.yaw,f.t].every(Number.isFinite)&&Array.isArray(f.infected)&&f.infected.length<=8&&f.infected.every(valid))
    &&Array.isArray(r.boards)&&r.boards.length<=3&&r.boards.every(b=>valid(b)&&bounded(b.id,80)&&b.remaining>=.2&&b.remaining<=.55)
    &&(!r.weapon||(bounded(r.weapon.id,64)&&(!r.weapon.attachment||bounded(r.weapon.attachment,64))))
    &&(!r.signature||bounded(r.signature,64))&&(!r.hold||(valid(r.hold)&&bounded(r.hold.room,100)))
    &&(!r.wreck||valid(r.wreck))&&(!r.generator||valid(r.generator))
    &&(r.frequency===undefined||(Number.isFinite(r.frequency)&&r.frequency>=87.5&&r.frequency<=133));
}
export class FacilityMemory {
  private store?:StoragePort;
  private history:History;
  private state:State=fresh();
  private run='';
  private enabled=false;
  private finished=false;
  readonly site:Site;
  persistent:boolean;
  constructor(site:Site,store?:StoragePort){
    this.site=site;this.store=store;this.persistent=!!store;
    this.history={version:1,site,last:'',records:[]};
    try{
      const raw=store?.getItem(key(site));
      if(raw&&raw.length<65536){
        const h=JSON.parse(raw) as History;
        if(h.version===1&&h.site===site&&typeof h.last==='string'&&Array.isArray(h.records)
          &&h.records.length<=2&&h.records.every(r=>validate(r,site)))this.history=h;
      }
    }catch{this.persistent=false;}
  }
  private save(){
    try{this.store?.setItem(key(this.site),JSON.stringify(this.history));this.persistent=!!this.store;}
    catch{this.persistent=false;}
  }
  clear(){
    this.history={version:1,site:this.site,last:'',records:[]};
    this.state=fresh();
    try{this.store?.removeItem(key(this.site));this.persistent=!!this.store;}
    catch{this.save();}
  }
  // A resumed checkpoint can belong to an earlier deployment. Never let
  // a replay of its death duplicate the newer deployment's evidence.
  begin(run:string,campaign:boolean,daily:boolean,checkpoint?:ReturnType<FacilityMemory['checkpoint']>){
    this.run=run;
    this.enabled=campaign&&!daily&&bounded(run,128);
    this.finished=false;
    this.state=fresh();
    if(!this.enabled)return;
    if(checkpoint?.version===1&&checkpoint.site===this.site&&checkpoint.run===run){
      const s=checkpoint.state;
      if(s&&Number.isFinite(s.elapsed)&&Array.isArray(s.frames)&&s.frames.length<=32&&s.frames.every(valid)&&
        Array.isArray(s.rooms)&&Array.isArray(s.shots)&&Array.isArray(s.boards)&&Array.isArray(s.played)){
        this.state=copy(s);
      }
    }else if(!checkpoint)this.state.source=this.history.records[0]?.run;
    if(this.state.source===run)this.state.source=undefined;
  }
  checkpoint(){return {version:1,site:this.site,run:this.run,state:copy(this.state)};}
  get sampling(){return this.enabled&&!this.finished&&this.state.elapsed>=this.state.nextSample;}
  get emergency(){return !!this.source?.generator&&this.state.elapsed<75&&!this.state.played.includes('restored');}
  restored(){this.generator();if(this.emergency)this.state.played.push('restored');}
  get source(){
    return this.enabled&&!this.finished?this.history.records.find(r=>r.run===this.state.source):undefined;
  }
  // Call only at deployment or after a change, never per frame.
  scene(){
    const r=this.source;
    if(!r)return undefined;
    const trail:Point[]=[];
    // Use the actual path. Never connect the dots through unopened walls.
    for(let i=r.frames.length-1;i>=0&&trail.length<10;i--){
      const f=r.frames[i],last=trail[trail.length-1];
      if(last&&distance(f,last)>4)break;
      if(!last||distance(f,last)>.65)trail.push(point(f));
    }
    return {record:r,trail};
  }
  shot(id:string,room:string){
    if(!this.enabled||this.finished||!bounded(id,64))return;
    const s=this.state;
    s.fired=true;
    const w=s.shots.find(w=>w.id===id);
    if(w)w.count++;else if(s.shots.length<32)s.shots.push({id,count:1});
    const hold=s.rooms.find(h=>h.room===room);
    if(hold)hold.shots++;
  }
  board(id:string,p:Point,healthFraction:number){
    if(!this.enabled||this.finished||!valid(p)||!bounded(id,80))return;
    const s=this.state;
    s.boards=s.boards.filter(b=>b.id!==id);
    if(healthFraction>0)s.boards.unshift({...point(p),id,remaining:Math.min(.55,Math.max(.2,healthFraction*.55))});
    s.boards.length=Math.min(3,s.boards.length);
  }
  wear(id:string,hp:number){
    const board=this.state.boards.find(b=>b.id===id);
    if(board)this.board(id,board,hp);
  }
  maintained(id:string){return this.state.boards.some(b=>b.id===id);}
  generator(at?:Point){if(this.enabled&&!this.finished)this.state.generator=at&&valid(at)?point(at):undefined;}
  abandoned(at?:Point){if(this.enabled&&!this.finished)this.state.wreck=at&&valid(at)?point(at):undefined;}
  private capture(p:Tick){
    const s=this.state;
    const infected:Point[]=[];
    for(const a of p.infected)if(valid(a)&&distance(a,p)<14){
      infected.push(point(a));if(infected.length===8)break;
    }
    s.frames.push({...point(p),yaw:p.yaw,hp:Math.max(0,p.hp),t:s.elapsed,fired:s.fired,infected});
    if(s.frames.length>32)s.frames.shift();
    s.nextSample=Math.max(s.elapsed,s.nextSample+.25);s.fired=false;
  }
  tick(p:Tick):Incident|undefined{
    if(!this.enabled||this.finished||!valid(p)||!Number.isFinite(p.seconds)||p.seconds<=0)return;
    const s=this.state;
    const sample=this.sampling;
    s.elapsed+=p.seconds;
    if(sample)this.capture(p);
    if(p.inCombat&&!p.safe&&bounded(p.room,100)){
      let h=s.rooms.find(a=>a.room===p.room);
      if(!h&&s.rooms.length<48){h={...point(p),room:p.room,seconds:0,shots:0};s.rooms.push(h);}
      if(h){h.seconds+=p.seconds;h.x=p.x;h.z=p.z;}
    }
    const r=this.source;
    if(!r||p.hp<45||p.protected||p.safe||p.inCombat||p.wave<1)return;
    if(s.elapsed>=12&&!s.played.includes('death')){
      s.played.push('death');
      return {kind:'transmission',text:'LAST CONTACT / '+r.room+' / WAVE '+r.wave+' / NO PULSE',distorted:false};
    }
    if(r.frequency!==undefined&&p.receiver!==undefined&&Math.abs(r.frequency-p.receiver)<.04&&s.radioCount<2){
      s.tunedSeconds+=p.seconds;
      if(s.tunedSeconds>=6+24*s.radioCount){
        s.radioCount++;
        return {kind:'transmission',frequency:r.frequency,distorted:true,
          text:s.radioCount===1?'…turn it off. I left it on in '+r.room+'.':'…I can hear you breathing on my channel.'};
      }
    }
    if(r.hold&&s.elapsed>=(s.retryAt??0)&&p.wave>=2&&!s.played.includes('hold')){
      const repeat=this.history.records.some(o=>o.run!==r.run&&o.hold?.room===r.hold?.room);
      const d=distance(p,r.hold);
      if(d>8&&d<35&&s.elapsed>=(repeat?35:70)){
        s.played.push('hold');
        return {kind:'investigate',at:point(r.hold),limit:3,seconds:12};
      }
    }
    if(r.signature&&s.elapsed>=95&&distance(r.end,p)>6&&distance(r.end,p)<30&&!s.played.includes('shot')){
      s.played.push('shot');
      return {kind:'gunshot',at:point(r.end),weapon:r.signature};
    }
  }
  deferInvestigation(){
    const s=this.state;
    s.played=s.played.filter(key=>key!=='hold');
    s.retryAt=s.elapsed+8;
  }
  // Firearm ownership and round limits remain exclusively with Echoes.
  recoverResearch(){
    const r=this.source;
    if(!r?.research)return false;
    r.research=false;
    this.save();
    return true;
  }
  finish(p:Tick,escaped:boolean,weapon?:WeaponTrace,research=false,broadcast?:number,choices:string[]=[]){
    if(!this.enabled||this.finished||!valid(p))return;
    this.finished=true;
    if(escaped){this.history={version:1,site:this.site,last:this.run,records:[]};this.save();return;}
    this.capture(p);
    const s=this.state;
    const hold=s.rooms.filter(h=>h.seconds>=25&&h.shots>=8).sort((a,b)=>b.seconds-a.seconds)[0];
    const signature=s.shots.filter(w=>w.count>=24).sort((a,b)=>b.count-a.count)[0]?.id;
    const record:RecordV1={site:this.site,run:this.run,wave:p.wave,room:p.room,end:point(p),
      decisions:choices.filter(c=>recollection(c)).slice(-6),
      frames:s.frames,boards:s.boards,weapon,hold,signature,research,frequency:broadcast,generator:s.generator,wreck:s.wreck};
    if(!validate(record,this.site))return;
    this.history={version:1,site:this.site,last:this.run,records:[copy(record),...this.history.records.filter(o=>o.run!==this.run)].slice(0,2)};
    this.save();
  }
}

// Paint a reconstructed security trace on a monitor's existing canvas.
// Pass simulation time since selecting the feed, never wall clock time.
export function drawTrace(ctx:CanvasRenderingContext2D,record:RecordV1,seconds:number,reducedMotion=false){
  const frames=record.frames;
  if(!frames.length)return;
  const first=frames[0],end=frames[frames.length-1];
  const t=reducedMotion?end.t:first.t+seconds%(end.t-first.t+1.2);
  const f=t>=end.t?end:frames.find(frame=>frame.t>=t)??end;
  const {width:w,height:h}=ctx.canvas;
  ctx.save();
  ctx.textAlign='left';ctx.textBaseline='alphabetic';
  ctx.fillStyle='#091413';ctx.fillRect(0,0,w,h);
  ctx.scale(w/320,h/200);
  ctx.strokeStyle='#173732';ctx.lineWidth=1;
  ctx.beginPath();
  for(let n=0;n<=320;n+=16){ctx.moveTo(n,0);ctx.lineTo(n,200);}
  for(let n=0;n<=200;n+=16){ctx.moveTo(0,n);ctx.lineTo(320,n);}
  ctx.stroke();
  ctx.save();
  ctx.beginPath();ctx.rect(0,29,320,142);ctx.clip();
  ctx.translate(160-f.x*7,100-f.z*7);
  ctx.fillStyle='#598c78';
  for(const a of frames)if(a.t<=f.t)ctx.fillRect(a.x*7-1,a.z*7-1,3,3);
  ctx.fillStyle='#cb7655';
  for(const a of f.infected)ctx.fillRect(a.x*7-3,a.z*7-3,6,6);
  ctx.translate(f.x*7,f.z*7);ctx.rotate(-f.yaw);
  ctx.fillStyle='#dbffe9';ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(-5,6);ctx.lineTo(5,6);ctx.fill();
  ctx.restore();
  ctx.fillStyle='#bddbc4';ctx.font='bold 12px monospace';
  ctx.fillText('ARCHIVE / '+record.room.toUpperCase(),10,18,290);
  ctx.fillText('T–'+Math.max(0,end.t-f.t).toFixed(1)+'s  W'+record.wave+'  HP '+Math.round(f.hp),10,190);
  ctx.fillStyle='#eaa26f';ctx.fillText(f===end?'SIGNAL LOST':f.fired?'DISCHARGE':'TRACKING',215,190);
  ctx.restore();
}

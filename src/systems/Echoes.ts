import * as T from 'three';
import {buildCorpse} from '../entities/Corpse';
import {attachments,type Attachment} from './Progression';
import {WEAPONS} from '../entities/weapons';
import {floorAt} from '../world/Elevation';

export interface Remnant {
  attempt:string; x:number; z:number; yaw:number; wave:number; kills:number;
  attachment?:Attachment;
  gun:string; rounds:number; boards:string[]; claimed:boolean; turned:boolean;
  /** V5.6: limited environmental evidence — offsets of destroyed/damaged props. */
  evidence?: Array<{dx:number;dz:number}>;
}
function valid(e:Remnant){
  return e && typeof e.attempt==='string' && [e.x,e.z,e.yaw].every(Number.isFinite) &&
    Math.abs(e.x)<250 && Math.abs(e.z)<100 && Number.isInteger(e.wave) && e.wave>=0 && e.wave<=30 &&
    Number.isSafeInteger(e.kills)&&e.kills>=0 && Number.isSafeInteger(e.rounds)&&e.rounds>=0 &&
    (e.attachment===undefined||Object.hasOwn(attachments,e.attachment))&&
    typeof e.gun==='string' && Object.hasOwn(WEAPONS,e.gun) && WEAPONS[e.gun].magSize>0 &&
    Array.isArray(e.boards)&&e.boards.every(id=>typeof id==='string') &&
    typeof e.claimed==='boolean' && typeof e.turned==='boolean' &&
    (e.evidence===undefined || (Array.isArray(e.evidence) && e.evidence.length<=3 &&
      e.evidence.every(v=>v&&Number.isFinite(v.dx)&&Number.isFinite(v.dz)&&Math.abs(v.dx)<12&&Math.abs(v.dz)<12)));
}

const box=new T.BoxGeometry();
const pool=new T.CircleGeometry(1,11);
const canvas=new T.MeshLambertMaterial({color:0x55503c});
const strap=new T.MeshLambertMaterial({color:0x211f18});
const blood=new T.MeshLambertMaterial({color:0x451a16});
const amber=new T.MeshLambertMaterial({color:0xffbc68,emissive:0x955121});
function kit(){
  const pack=new T.Group();
  function part(mat:T.Material,w:number,h:number,d:number,x:number,y:number,z:number){
    const mesh=new T.Mesh(box,mat);
    mesh.scale.set(w,h,d);mesh.position.set(x,y,z);pack.add(mesh);
  }
  part(canvas,.43,.46,.23,0,0,0);
  for(const x of [-.14,.14])part(strap,.048,.48,.25,x,0,0);
  part(canvas,.26,.16,.09,0,-.08,-.14);
  part(amber,.16,.035,.025,0,.11,-.12);
  part(amber,.16,.025,.065,0,.237,0);
  return pack;
}
function evidence(){
  const root=new T.Group(),body=buildCorpse('echo',3),bag=kit();
  root.name='Response team / lost';
  body.root.rotation.x=-Math.PI/2;
  body.root.position.set(0,.19,.86);
  body.armL.rotation.z=-.8;body.armR.rotation.z=.35;
  body.legL.rotation.z=-.28;body.head.rotation.y=.55;
  bag.position.set(.43,.14,.2);bag.rotation.x=Math.PI/2;
  const stain=new T.Mesh(pool,blood);
  stain.rotation.x=-Math.PI/2;
  stain.position.set(.07,.014,-.33);
  // V5.6: debris markers for destroyed furniture found near the death.
  const shards:T.Mesh[]=[];
  for(let i=0;i<3;i++){
    const shard=new T.Mesh(box,blood);
    shard.scale.set(.3,.09,.22); shard.position.y=.05; shard.visible=false;
    root.add(shard); shards.push(shard);
  }
  root.add(stain,body.root,bag);
  return {root,body:body.root,bag,stain,shards};
}

export class Echoes {
  readonly root=new T.Group();
  readonly bodies:T.Group[]=[];
  private props:ReturnType<typeof evidence>[]=[];
  private key='';
  private history:Remnant[]=[];
  private worn=kit();
  readonly checked=new Set<Remnant>();
  entries:Remnant[]=[];
  rising?:{id:number;record:Remnant};
  begin(ward:boolean,attempt:string,enabled:boolean){
    this.release();
    this.checked.clear();
    this.root.clear();
    this.bodies.length=0;
    this.entries=[];
    if(!enabled)return;
    const key='dead-sector.echo.v1.'+(ward?'mercy':'outpost');
    if(key!==this.key){
      this.key=key;
      this.history=[];
      try{
        const data=JSON.parse(localStorage.getItem(key)??'[]');
        if(Array.isArray(data))this.history=data.filter(valid).slice(0,3);
      }catch{ /* Private storage can be unavailable. */ }
    }
    this.entries=this.history.filter(e=>e.attempt!==attempt);
    this.entries.forEach((e,i)=>{
      const view=this.props[i]??=evidence();
      view.root.position.set(e.x,floorAt(e.x,e.z),e.z);
      view.root.rotation.y=e.yaw;
      view.stain.scale.set(.53-i*.1,.83-i*.14,1);
      view.body.visible=!e.turned;
      view.bag.visible=!e.claimed;
      view.shards.forEach((shard,j)=>{
        const ev=e.evidence?.[j];
        shard.visible=!!ev;
        if(ev){shard.position.set(ev.dx,.05,ev.dz);shard.rotation.y=j*1.3;}
      });
      this.root.add(view.root);
      this.bodies.push(view.body);
    });
  }
  private save(){
    try{localStorage.setItem(this.key,JSON.stringify(this.history));}catch{ /* Keep session history. */ }
  }
  clear(){
    this.release();
    this.history=[];this.entries=[];this.checked.clear();this.bodies.length=0;
    this.root.clear();this.save();
  }
  record(entry:Remnant){
    if(!this.key||!valid(entry))return;
    this.history=[entry,...this.history.filter(e=>e.attempt!==entry.attempt)].slice(0,3);
    this.save();
  }
  claim(e:Remnant){
    if(e.claimed||this.rising?.record===e)return;
    e.claimed=true;
    this.props[this.entries.indexOf(e)].bag.visible=false;
    this.save();
  }
  rise(e:Remnant,id:number,actor:T.Object3D){
    const view=this.props[this.entries.indexOf(e)];
    e.turned=true;
    view.body.visible=view.bag.visible=false;
    this.rising={id,record:e};
    actor.add(this.worn);
    this.worn.position.set(0,1.18,-.25);
    this.save();
  }
  release(){
    if(!this.rising)return;
    this.worn.removeFromParent();
    this.props[this.entries.indexOf(this.rising.record)].bag.visible=true;
    this.rising=undefined;
  }
}

import {it,expect} from 'vitest';
import {FacilityMemory,type Tick} from '../../src/systems/FacilityMemory';

function storage(){
  const slots=new Map<string,string>();
  return {getItem:(key:string)=>slots.get(key)??null,
    setItem:(key:string,value:string)=>{slots.set(key,value);},removeItem:(key:string)=>{slots.delete(key);}};
}
const sample:Tick={x:0,z:0,yaw:1,hp:100,room:'Pharmacy',infected:[],wave:4,
  seconds:.25,safe:false,protected:false,inCombat:false};

it('bounds history, trails and security contacts across reloads and does not record Daily',()=>{
  const db=storage();
  const m=new FacilityMemory('hospital',db);
  for(const run of ['A','B','C']){
    m.begin(run,true,false);
    for(let i=0;i<80;i++)m.tick({...sample,x:i/4,infected:Array(20).fill({x:i/4,z:2})});
    m.finish({...sample,x:20,hp:0},false,undefined,true);
  }
  const next=new FacilityMemory('hospital',db);
  next.begin('daily',true,true);
  expect(next.scene()).toBeUndefined();
  next.finish(sample,true);
  next.begin('D',true,false);
  expect(next.source?.run).toBe('C');
  expect(next.source?.frames).toHaveLength(32);
  expect(next.source?.frames[0].infected).toHaveLength(8);
  expect(next.scene()?.trail).toHaveLength(10);
  expect(JSON.parse(db.getItem('dead-sector.facility.v1.hospital')!).records.map((r:{run:string})=>r.run)).toEqual(['C','B']);
  const resume=next.checkpoint();
  expect(next.recoverResearch()).toBe(true);
  const saved=new FacilityMemory('hospital',db);
  saved.begin('D',true,false,resume);
  expect(saved.recoverResearch()).toBe(false);
  const other=new FacilityMemory('outpost',db);
  other.begin('E',true,false);
  expect(other.source).toBeUndefined();
  saved.clear();
  saved.begin('D',true,false,resume);
  expect(saved.source).toBeUndefined();
});

it('times the second defense earlier, defers under pressure and never repeats spent cues on resume',()=>{
  const m=new FacilityMemory('hospital');
  function defend(run:string){
    m.begin(run,true,false);
    for(let i=0;i<30;i++){
      m.tick({...sample,inCombat:true,seconds:1});m.shot('mp5',sample.room);
    }
    m.finish(sample,false,undefined,false,101.3);
  }
  const away={...sample,x:12,seconds:1};
  defend('A');
  m.begin('B',true,false);
  expect(m.tick({...away,seconds:40})?.kind).toBe('transmission');
  expect(m.tick(away)).toBeUndefined();
  defend('B');
  m.begin('C',true,false);
  expect(m.tick({...away,seconds:40,hp:30})).toBeUndefined();
  expect(m.tick({...away,safe:true})).toBeUndefined();
  expect(m.tick({...away,protected:true})).toBeUndefined();
  expect(m.tick(away)).toMatchObject({kind:'transmission',distorted:false});
  expect(m.tick(away)).toMatchObject({kind:'investigate',limit:3});
  expect(m.tick({...away,receiver:99,seconds:7})).toBeUndefined();
  expect(m.tick({...away,receiver:101.3,seconds:7})).toMatchObject({distorted:true});
  expect(m.tick({...away,seconds:45})).toMatchObject({kind:'gunshot',weapon:'mp5'});
  m.begin('C',true,false,m.checkpoint());
  expect(m.tick({...away,seconds:100})).toBeUndefined();
  m.finish(sample,true);
  m.begin('D',true,false);
  expect(m.scene()).toBeUndefined();
});

it('drops breached boards, expires backup lighting and degrades to session storage',()=>{
  const fail=()=>{throw Error('offline');};
  const m=new FacilityMemory('outpost',{getItem:fail,setItem:fail,removeItem:fail});
  m.begin('A',true,false);
  for(let i=0;i<6;i++)m.board(String(i),sample,1);
  m.wear('5',0);
  m.generator(sample);m.abandoned(sample);
  m.finish(sample,false);
  m.begin('B',true,false);
  expect(m.source?.boards.map(b=>b.id)).toEqual(['4','3']);
  expect(m.source?.wreck).toEqual({x:0,z:0});
  expect(m.emergency).toBe(true);
  m.tick({...sample,seconds:75});
  expect(m.emergency).toBe(false);
  m.begin('B',true,false);
  m.restored();
  expect(m.emergency).toBe(false);
  m.clear();
  expect(m.persistent).toBe(false);
  expect(m.source).toBeUndefined();
});

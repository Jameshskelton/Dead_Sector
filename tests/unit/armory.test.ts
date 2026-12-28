import {afterEach,expect,it,vi} from 'vitest';
import * as T from 'three';
import {Armory} from '../../src/systems/Armory';
import {Dossier,orders} from '../../src/systems/Dossier';
import {Operation} from '../../src/systems/Operation';
import {WEAPONS} from '../../src/entities/weapons';
import {buildWeaponModel,setFinish} from '../../src/entities/WeaponModels';

afterEach(()=>vi.unstubAllGlobals());

it('persists individual fits, rejects locked choices and isolates daily runs',()=>{
  const storage=new Map<string,string>();
  vi.stubGlobal('localStorage',{getItem:(k:string)=>storage.get(k),setItem:(k:string,v:string)=>storage.set(k,v)});
  const a=new Armory();
  for(let i=0;i<8;i++)a.credit('m9');
  expect(a.fit('m9','tune',2)).toBe(false);
  expect(a.fit('m9','tune',1)).toBe(true);
  expect(a.fit('mp5','tune',1)).toBe(false);
  expect(a.fit('m9','finish',4)).toBe(false);
  a.remember(12);
  expect(a.fit('m9','finish',4)).toBe(true);
  const b=new Armory();
  expect(b.tune('m9')).toBe(1);
  expect(b.finish('m9')).toBe(4);
  b.daily=true;
  b.credit('m9');
  expect(b.kills('m9')).toBe(8);
  expect(b.tune('m9')+b.finish('m9')).toBe(0);
  expect(b.fit('m9','finish',4)).toBe(false);
});

it('refinishes all 11 weapons and restores their original materials',()=>{
  for(const gun of Object.values(WEAPONS)){
    const rig=buildWeaponModel(gun.model,gun.id);
    const colors=()=>{
      const values:number[]=[];
      rig.group.traverse(m=>{
        if(m instanceof T.Mesh&&m.material.color)values.push(m.material.color.getHex());
      });
      return values;
    };
    const original=colors(),palm=rig.gripHand!.getObjectByName('palm') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
    const skin=palm.material.color.getHex();
    setFinish(rig,0xa34431);
    expect(colors().includes(0xa34431),gun.id).toBe(true);
    expect(palm.material.color.getHex()).toBe(skin);
    setFinish(rig,0);
    expect(colors()).toEqual(original);
  }
});

it('rolls unique orders and evidence independently of recording slots',()=>{
  for(const ward of [false,true]){
    const seen=new Set<number>();
    for(let seed=0;seed<40;seed++){
      const d=new Dossier(seed,ward);
      expect(d).toEqual(new Dossier(seed,ward));
      expect(new Set(d.schedule).size).toBe(6);
      expect(new Set(d.route.map(r=>r.slot)).size).toBe(3);
      for(const r of d.route){
        expect([0,5,7]).not.toContain(r.slot);
        expect(Math.floor(r.record/6)).toBe(Number(ward));
        seen.add(r.record);
      }
    }
    expect(seen.size).toBe(6);
  }
});

it('pays once per order and stops counting at extraction',()=>{
  const op=new Operation(),d=new Dossier(41,false);
  for(const [i,id] of d.schedule.entries()){
    const wave=5*i+1;
    const advance=()=>d.advance(op,wave,id===1?'knife':'m9',true,id===2?15:2,true);
    expect(d.advance(op,wave,'mp5',false,8,false)).toBe(false);
    for(let n=1;n<orders[id][2];n++)expect(advance()).toBe(false);
    op.extraction='assault';
    expect(advance()).toBe(false);
    op.extraction='none';
    expect(advance()).toBe(true);
    expect(advance()).toBe(false);
  }
  expect(op.bonus).toBe(450);
});

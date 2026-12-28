import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {Haunting} from '../../src/systems/Haunting';
import {CollisionWorld} from '../../src/world/Collision';
import {ContactStains} from '../../src/entities/ContactStains';
import {buildWeaponModel} from '../../src/entities/WeaponModels';
import {poseReload} from '../../src/entities/ReloadPose';
import {renderCue} from '../../src/systems/Foley';

function scene(){
  const h=new Haunting(),cam=new T.PerspectiveCamera(),world=new CollisionWorld(),play=vi.fn();
  cam.position.y=1.6;
  h.begin(234,7);
  const tick=(ok=true)=>h.update(.1,cam,world,[{alive:true,def:{x:0,z:-7,label:'WINDOW',axis:'x'}}],ok,()=>undefined,play);
  return {h,cam,play,tick};
}

it('stops approaching footsteps as soon as the listener turns',()=>{
  const {h,cam,play,tick}=scene();
  h['next']=0;h['timer']=0;
  tick();tick();
  expect(play).toHaveBeenCalledWith('footstep',expect.objectContaining({z:expect.any(Number)}));
  expect(play.mock.calls[0][1].z).toBeGreaterThan(3);
  cam.rotation.y=Math.PI;
  for(let i=0;i<25;i++)tick();
  expect(play).toHaveBeenCalledTimes(1);
});

it('removes watchers on protection and leaves only bounded prints on a return visit',()=>{
  const {h,cam,tick}=scene();
  h['next']=2;h['timer']=0;
  tick();
  expect(h['watcher']?.visible).toBe(true);
  tick(false);
  expect(h['watcher']?.visible).toBe(false);
  cam.position.x=19;tick();
  cam.position.x=7;tick();
  expect(h['prints'].count).toBe(8);
  h.reset();
  expect(h['prints'].count).toBe(0);
  expect(h.canRise).toBe(false);
});

it('retains a partial pistol magazine and releases an empty one',()=>{
  const rig=buildWeaponModel('pistol');
  poseReload(rig,'pistol','m9',.35,true);
  expect(rig.mag.visible).toBe(false);
  poseReload(rig,'pistol','m9',.35,false);
  expect(rig.mag.visible).toBe(true);
});

it('carries hand stains between weapons and restores clean UV maps',()=>{
  const a=buildWeaponModel('knife'),b=buildWeaponModel('rifle'),stains=new ContactStains();
  const palm=(rig:typeof a)=>(rig.gripHand!.getObjectByName('palm') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>).material.map;
  const clean=palm(a),other=palm(b);
  stains.equip(a);stains.splash(a);
  const first=palm(a);
  expect(first).not.toBe(clean);
  stains.splash(a);
  expect(palm(a)).not.toBe(first);
  expect(palm(b)).toBe(other);
  stains.equip(b);
  expect(palm(b)).not.toBe(other);
  stains.clear();
  expect(palm(b)).toBe(other);
  expect(palm(a)).toBe(clean);
});

it('renders finite, audible breathing, distant shots and board strikes',()=>{
  for(const cue of ['gasp','far_rifle','door_pound']){
    const data=renderCue(cue,0);
    expect(data.every(Number.isFinite)).toBe(true);
    expect(data.some(v=>Math.abs(v)>.02)).toBe(true);
  }
});

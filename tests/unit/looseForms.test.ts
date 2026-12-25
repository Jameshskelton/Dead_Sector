import {expect,it} from 'vitest';
import {Vector3} from 'three';
import {CollisionWorld} from '../../src/world/Collision';
import {LooseForms} from '../../src/world/LooseForms';

it('scatters loose forms, settles without idle uploads and resets deterministically',()=>{
  const forms=new LooseForms(new CollisionWorld());
  forms.reset(123,true);
  const before=forms.instanceMatrix.array.slice();
  const p=new Vector3().fromArray(before,12);
  expect(forms.disturb(p.clone().add(new Vector3(.21,0,0)),2,4)).toBe(true);
  forms.update(.05);
  expect(forms.instanceMatrix.array[13]).toBeGreaterThan(p.y);
  for(let i=0;i<180;i++)forms.update(1/60);
  expect(forms.instanceMatrix.array[13]).toBeCloseTo(.022);
  const version=forms.instanceMatrix.version;
  forms.update(.1);
  expect(forms.instanceMatrix.version).toBe(version);
  forms.reset(123,true);
  expect(forms.instanceMatrix.array).toEqual(before);
  forms.dispose();
});

it('blocks an impulse through closed cover',()=>{
  const world=new CollisionWorld();
  const forms=new LooseForms(world);
  forms.reset(171,true);
  const p=new Vector3().fromArray(forms.instanceMatrix.array,12);
  world.addStatic({minX:p.x+.05,maxX:p.x+.12,minY:0,maxY:2,minZ:p.z-1,maxZ:p.z+1});
  forms.disturb(p.clone().add(new Vector3(.2,0,0)),1,4);
  forms.update(.06);
  expect(forms.instanceMatrix.array[13]).toBe(p.y);
});

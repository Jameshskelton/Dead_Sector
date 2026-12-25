import {Scene,Texture} from 'three';
import {expect,it,vi} from 'vitest';
import {ParticleSystem} from '../../src/systems/Particles';

vi.mock('../../src/world/Textures',()=>({bloodDecalTexture:()=>new Texture()}));

function effects(capacity=120){
  const fx=new ParticleSystem(new Scene(),capacity);
  const normal=fx['normalGeo'], sparks=fx['additiveGeo'], lines=fx['tracerGeo'];
  const counts=()=>[normal,sparks,lines].map(g=>g.drawRange.count);
  return {fx,normal,counts,lines};
}

it('only draws live muzzle, impact and blood particles at every graphics preset',()=>{
  for(const capacity of [120,250,450,700]){
    const {fx,normal,counts}=effects(capacity);
    expect(counts()).toEqual([0,0,0]);
    fx.muzzleFlash(0,1,0,0,0,-1,0xffffff);
    fx.impactSparks(0,1,-4,0,0,1);
    fx.bloodBurst(1,1,-4,false);
    fx.update(.01);
    expect(counts()).toEqual([10,9,0]);
    const alpha=normal.attributes.color.getW(0);
    fx.update(.06);
    expect(normal.attributes.color.getW(0)).toBeLessThan(alpha);
    expect(counts()).toEqual([10,5,0]);
    fx.update(.66);
    expect(counts()).toEqual([0,0,0]);
    for(let i=0;i<90;i++)fx.bloodBurst(0,1,-4,true);
    fx.update(.016);
    expect(counts()).toEqual([capacity,0,0]);
    fx.update(1);
    expect(counts()).toEqual([0,0,0]);
  }
});

it('compacts live tracers immediately when an older shot expires',()=>{
  const {fx,counts,lines}=effects();
  fx.tracer(1,1,1,1,1,-8,0xffffff);
  fx.update(.04);
  fx.tracer(2,2,2,2,2,-9,0xffffff);
  fx.update(.03);
  expect(counts()).toEqual([0,0,2]);
  expect(lines.attributes.position.getX(0)).toBe(2);
  fx.update(.04);
  expect(counts()).toEqual([0,0,0]);
});

it('clears particles, ground splatter, tracers and flash lights on reset',()=>{
  const {fx,counts}=effects();
  fx.explosion(0,1,0);
  fx.bloodDecal(2,1);
  fx.tracer(1,1,1,1,1,-8,0xffffff);
  fx.update(.01);
  fx.reset();
  expect(fx['lightPool'].every(s=>s.light.intensity===0)).toBe(true);
  expect(fx['decalPool'].some(m=>m.visible)).toBe(false);
  expect(counts()).toEqual([0,0,0]);
  fx.update(.016);
  expect(counts()).toEqual([0,0,0]);
});

it('shrinks a live effect pool immediately and reuses it after changing presets',()=>{
  const {fx,counts}=effects(700);
  for(let i=0;i<60;i++)fx.bloodBurst(0,1,0,true);
  fx.update(.001);
  expect(fx.activeParticleCount).toBe(700);
  fx.setLimit(120);
  expect(counts()).toEqual([120,0,0]);
  fx.update(1);
  expect(fx.activeParticleCount).toBe(0);
  fx.setLimit(450);
  for(let i=0;i<60;i++)fx.bloodBurst(0,1,0,true);
  fx.update(.001);
  expect(counts()).toEqual([450,0,0]);
});

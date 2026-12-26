import {it,expect} from 'vitest';
import {Dread} from '../../src/systems/Dread';
import {Region} from '../../src/systems/Region';
const calm={health:1,ammo:3,x:0,z:0,nearby:0,exits:3,kills:0,dark:false,
  hazard:false,weather:0,protected:false,reinforce:true};

it('paces exploration separately from combat and resumes the exact next beat',()=>{
  const d=new Dread(1842);
  for(let i=0;i<60;i++)d.update(.1,{...calm,x:i*.1});
  expect(d.exploration).toBeGreaterThan(5);
  const copy=new Dread(0);
  copy.restore(d.snapshot());
  for(let i=0;i<1200;i++)expect(copy.update(.1,calm)).toBe(d.update(.1,calm));
  d.shot();d.update(.1,calm);
  expect(d.exploration).toBe(0);
});
it('protects safe areas and gives a wounded, depleted player a bounded respite',()=>{
  const d=new Dread(22);
  d.delay=0;
  expect(d.update(1,{...calm,protected:true})).toBeUndefined();
  expect(d.update(1,{...calm,health:.2,ammo:.1,nearby:7})).toBe('silence');
  expect(d.stress).toBeGreaterThan(.65);
  expect(d.hush).toBe(6);
  d.update(7,calm);
  expect(d.hush).toBe(0);
});
it('varies scares by seed and excludes blackouts on an offline grid',()=>{
  const beats=new Set();
  for(let seed=1;seed<=100;seed++){
    const d=new Dread(seed);d.delay=0;
    beats.add(d.update(.1,calm));
    d.delay=0;
    expect(d.update(.1,{...calm,dark:true})).not.toBe('blackout');
  }
  expect(beats.size).toBe(5);
});
it('mutates one existing special without touching bosses or ordinary infected',()=>{
  const r=new Region(true);
  const queue=['shambler','runner','boss'];
  r.dispatch.outbreak=true;
  r.mutate(queue,5);
  expect(queue).toEqual(['shambler','screamer','boss']);
});

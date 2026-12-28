import {expect,it} from 'vitest';
import {Vector3} from 'three';
import {continuation,rangeFactor} from '../../src/combat/Ballistics';
import {CollisionWorld} from '../../src/world/Collision';
import {FieldPack} from '../../src/systems/FieldPack';
import {FieldSites} from '../../src/world/FieldSites';
import {runStreams} from '../../src/core/SeededRandom';

it('penetrates thin wood once and preserves the obstruction behind it',()=>{
  const world=new CollisionWorld();
  const panel={minX:2,maxX:2.4,minY:0,maxY:3,minZ:-2,maxZ:2};
  world.addDynamic({...panel,id:'board',material:'wood',active:true});
  world.addStatic({...panel,minX:4,maxX:5,material:'masonry'});
  const origin=new Vector3(0,1,0),dir=new Vector3(1,0,0);
  const hit=world.raycast(origin,dir,30);
  expect(hit.thickness).toBeCloseTo(.4);
  expect(continuation('pistol',hit,dir)).toBeUndefined();
  expect(continuation('rifle',{...hit,thickness:3},dir)).toBeUndefined();
  const through=continuation('rifle',hit,dir)!;
  expect(through.energy).toBeLessThan(1);
  expect(world.raycast(origin,dir,30,through.ignore).material).toBe('masonry');
  expect(rangeFactor('shotgun',30)).toBeLessThan(rangeFactor('marksman',30));
});

it('reflects grazing fire on metal only',()=>{
  const hit={dist:2,normal:{x:-1,y:0,z:0},material:'metal' as const};
  const dir=new Vector3(.1,0,1).normalize();
  expect(continuation('rifle',hit,dir)?.dir.x).toBeCloseTo(-dir.x);
  expect(continuation('rifle',hit,new Vector3(1,0,0))).toBeUndefined();
  expect(continuation('shotgun',hit,dir)).toBeUndefined();
});

it('supports triage, crafting and safe use without wasting supplies',()=>{
  const pack=new FieldPack(),p={health:100,maxHealth:100,grenades:4};
  const use=(k:keyof typeof pack.items)=>pack.use(k,p,()=>false);
  expect(use('kit')).toBeTruthy();
  pack.take('ammo');
  expect(use('ammo')).toBeTruthy();
  expect(pack.items.ammo).toBe(1);
  pack.wound(32,false);pack.wound(8,false);pack.wound(8,true);
  expect(pack.speed).toBeLessThan(1);
  pack.tick(120,p);
  expect(p.health).toBe(15);
  expect(use('kit')).toBe('');
  expect(p.health).toBe(100);
  expect(pack.condition).toBe('INFECTED');
  pack.take('serum');use('serum');
  expect(pack.speed).toBe(1);
  pack.take('scrap');pack.take('scrap');use('scrap');
  expect(pack.items.scrap).toBe(0);
  expect(pack.items.dressing).toBe(3);
});

it('replays seeded stock and leaves overflow in the case',()=>{
  const sites=new FieldSites(),pack=new FieldPack();
  sites.reset(true,runStreams(145).loot);
  const first=sites.cases.map(c=>c.items.slice());
  const c=sites.cases[0];
  while(pack.used<11)pack.take('scrap');
  sites.search(c,pack);
  expect(pack.used).toBe(12);
  expect(c.items).toHaveLength(1);
  sites.search(c,pack);
  expect(c.items).toHaveLength(1);
  pack.items.scrap=0;
  sites.search(c,pack);
  expect(c.items).toHaveLength(0);
  expect(c.lid.rotation.x).toBeLessThan(-1);
  sites.reset(true,runStreams(145).loot);
  expect(sites.cases.map(c=>c.items)).toEqual(first);
  sites.reset(false,runStreams(145).loot);
  expect(sites.visible).toBe(false);
});

it('keeps salvage when crafting fails and frees one space on success',()=>{
  const pack=new FieldPack();
  pack.take('scrap');
  expect(pack.craftAmmo()).toBe(false);
  pack.take('scrap');
  const before=pack.used;
  expect(pack.craftAmmo()).toBe(true);
  expect(pack.used).toBe(before-1);
  expect(pack.items.ammo).toBe(1);
});

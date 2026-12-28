import {expect,it} from 'vitest';
import {Vector3} from 'three';
import {NavigationGrid,IMPASSABLE} from '../../src/systems/Navigation';
import {RouteFire,bypass} from '../../src/systems/RouteFire';
import {CollisionWorld} from '../../src/world/Collision';
import {RunReport,dailySeed} from '../../src/systems/Stats';

it('rejects a choke point and keeps a navigable bypass around fire',()=>{
  const nav=new NavigationGrid(-10,-10,10,10);
  const world=new CollisionWorld(),fire=new RouteFire();
  world.addDynamic(fire.box);
  nav.computeFlow(0,0);
  const center=nav.cellIndex(0,0);
  nav.blocked[center+2]=1;
  expect(bypass(nav,center)).toBe(false);
  nav.blocked[center+2]=0;
  expect(fire.place(nav,world,new Vector3(),0,()=>false)).toBe(true);
  nav.markSolid(fire.box);
  nav.computeFlow(0,0);
  expect(nav.dist[nav.cellIndex(fire.position.x,fire.position.z)]).toBe(IMPASSABLE);
  expect(nav.dist[nav.cellIndex(0,-8)]).toBeLessThan(IMPASSABLE);
});

it('uses UTC rollover and separates a lethal blow from the closest surviving hit',()=>{
  const seed=(time:string)=>dailySeed(new Date(time)).seed;
  expect(seed('2026-12-27T18:00:00-06:00')).toBe(seed('2026-12-28T23:59Z'));
  expect(seed('2026-12-27T17:59:59-06:00')).not.toBe(seed('2026-12-28T00:00Z'));
  const report=new RunReport();
  expect(report.grade(1,0,0,false,false)).toBe('F');
  report.kill();report.kill();report.hurt(100,2);report.kill();report.hurt(2,-12);
  expect(report).toMatchObject({best:2,lowest:2,damage:100,streak:0});
  report.shots=report.hits=report.best=60;
  expect(report.grade(30,60,60,true,true)).toBe('S+');
});

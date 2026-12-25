import {it,expect} from 'vitest';
import {GameSession} from '../../src/core/GameSession';
import {parseSeed,runStreams} from '../../src/core/SeededRandom';
import {FrameProfiler} from '../../src/core/FrameProfiler';

it('accepts blank for fresh runs and validates the entire unsigned seed',()=>{
  expect(parseSeed(' ')).toBeUndefined();
  expect(parseSeed(' 000 ')).toBe(0);
  expect(parseSeed('4294967295')).toBe(0xffffffff);
  for(const bad of ['-1','42.1','4294967296','1e3','3z'])expect(()=>parseSeed(bad)).toThrow();
});

it('keeps the gameplay streams independent and stable',()=>{
  const a=runStreams(1842),b=runStreams(1842);
  for(let i=0;i<50;i++){
    a.weapons();a.approaches();a.layout();a.drops();
  }
  for(const k of ['director','waves','skills','scavenger','crate','zombies'] as const)
    expect(a[k]()).toBe(b[k]());
  expect(a.weapons()).not.toBe(b.weapons());
});

it('repeats all 30 wave plans and keeps mode rules separate',()=>{
  const situation={x:0,z:0,health:1,ammo:6,nearby:0,exits:4,kills:0};
  const plan=(seed:number)=>{
    const session=new GameSession('operation',seed);
    return Array.from({length:30},()=>{
      session.beginWave(situation);
      return [session.director.encounter,session.queue.join(','),session.nextSpawn()?.spec?.name];
    });
  };
  const a=plan(0);
  expect(a).toEqual(plan(0));
  expect(a).not.toEqual(plan(1));
  expect(a[29][2]).toBe('Patient Zero');
  const siege=new GameSession('siege',0);
  siege.beginWave(situation);
  expect(siege.operation).toBeUndefined();
  expect(siege.director.encounter).toBe('Siege');
  expect(siege.queue.length).toBe(12);
});

it('profiles uncapped frame intervals, accumulates steps and evicts stale samples',()=>{
  const profiler=new FrameProfiler();
  expect(profiler.summary().fps).toBe(0);
  for(let i=1;i<=120;i++){
    profiler.begin();
    profiler.frame.zombies+=.5;
    profiler.frame.zombies+=.75;
    profiler.record(i,i===120?37:0);
  }
  const full=profiler.summary();
  expect(full).toMatchObject({frames:120,p95:114,p99:119,slow:87,droppedMs:37,average:{zombies:1.25}});
  for(let i=0;i<120;i++){
    profiler.begin();
    profiler.record(10,0);
  }
  expect(profiler.summary()).toMatchObject({frames:120,fps:100,p95:10,p99:10,slow:0,droppedMs:37,average:{zombies:0}});
});

it('caps catch-up, reports dropped ticks and stops immediately for drafts',()=>{
  const {clock}=new GameSession('endless',17);
  const tick=(dt:number)=>{expect(dt).toBe(1/60);return true;};
  clock.advance(510,tick);
  expect(clock.steps).toBe(5);
  expect(clock.droppedMs).toBeCloseTo(25*1000/60);
  clock.advance(7,tick);
  expect(clock.steps).toBe(1);
  expect(clock.droppedMs).toBe(0);
  clock.advance(100,()=>false);
  expect(clock.steps).toBe(1);
  clock.advance(1,tick);
  expect(clock.steps).toBe(0);
});

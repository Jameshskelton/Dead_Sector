import {expect,it} from 'vitest';
import {Complications} from '../../src/systems/Complications';
import {Dread} from '../../src/systems/Dread';

const ready={health:1,ammo:3,x:0,z:0,nearby:1,exits:2,kills:0,stress:.2,
  camp:10,protected:false,recovering:false,sentry:true,boards:true,reinforce:true};

function draw(seed:number,state=ready){
  const events=new Complications();
  events.start(seed,8,'nightmare');
  events.update(14,state);
  return events;
}

it('replays seed choices, skips impossible complications and avoids repeats',()=>{
  const seen=new Set<string>();
  for(let seed=0;seed<100;seed++){
    const e=draw(seed);
    expect(e.current).toBe(draw(seed).current);
    if(e.current){
      const first=e.current;
      seen.add(first);
      e.start(seed,8,'nightmare');
      e.update(14,ready);
      expect(e.current).not.toBe(first);
    }
    const reduced=draw(seed,{...ready,sentry:false,boards:false,reinforce:false});
    expect([undefined,'hearing','signal']).toContain(reduced.current);
  }
  expect(seen.size).toBe(5);
});
it('gives four seconds to react and cancels on danger, sanctuary or expiry',()=>{
  const e=Array.from({length:20},(_,i)=>draw(i)).find(e=>e.current)!;
  e.update(3.9,ready);
  expect(e.active).toBeUndefined();
  e.update(.2,ready);
  expect(e.active).toBe(e.current);
  e.update(12,ready);
  expect(e.current).toBeUndefined();
  expect(e.update(60,ready)).toBeUndefined();
  for(const change of [{protected:true},{health:.2},{ammo:.1},{stress:.9}]){
    const event=draw(4);
    event.update(.1,{...ready,...change});
    expect(event.line).toBe('');
  }
});
it('allows the player to escape radio tracking and restores the last event',()=>{
  const d=new Dread(55);
  for(let i=0;i<80&&d.events.current!=='signal';i++){
    d.events.start(i,8,'nightmare');
    d.events.update(14,ready);
  }
  expect(d.events.update(4,ready)).toBe('ping');
  expect(d.events.update(.1,{...ready,x:6})).toBe('evaded');
  const saved=new Dread(0);
  saved.restore(d.snapshot());
  expect(saved.events.last).toBe('signal');
  expect(saved.events.current).toBeUndefined();
});

it('draws all fifteen incidents and keeps daily selection independent of loadout',()=>{
  const seen=new Set();
  for(let seed=0;seed<400;seed++){
    const event=new Complications();
    const state={...ready,wave:17,exterior:true,sleepers:true};
    event.start(seed,17,'nightmare');
    if(event.update(14,state))seen.add(event.current);
    event.start(seed,17,'hard',true);
    event.update(14,{...state,daily:true});
    const scheduled=event.current;
    expect(scheduled).toBeDefined();
    event.start(seed,17,'hard',true);
    event.update(14,{...ready,wave:17,daily:true,sentry:false,boards:false,camp:0});
    expect(event.current).toBe(scheduled);
  }
  expect(seen.size).toBe(15);
});

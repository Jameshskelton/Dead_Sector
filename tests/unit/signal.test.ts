import {afterEach,expect,it,vi} from 'vitest';
import {Vector3} from 'three';
import {coordinate} from '../../src/ai/Collective';
import {Awareness} from '../../src/ai/Perception';
import type {Zombie} from '../../src/entities/Zombies';
import {Exposure} from '../../src/systems/Exposure';
import {Echoes} from '../../src/systems/Echoes';

afterEach(()=>vi.unstubAllGlobals());

it('only directs unalerted shamblers on the same floor and yields to real noises',()=>{
  const actors=Array.from({length:6},(_,i)=>({
    pos:new Vector3(i,i===5?4:0,0),mind:new Awareness(),state:i===4?'attack':'wander',
    active:true,def:{id:i===3?'runner':'shambler'},trauma:{},tactics:{}
  } as unknown as Zombie));
  const doors=[{x:1,z:3},{x:6,z:4}];
  const pattern=()=>coordinate(actors,doors,doors[0],()=>0,'siege');
  expect(pattern()?.pattern).toBe('siege');
  expect(actors.map(z=>z.mind.pattern)).toEqual(['siege','siege','siege',undefined,undefined,undefined]);
  expect(actors[1].mind.x).toBe(6);
  const m=actors[0].mind;
  m.listen(new Vector3(-10,0,0),5);
  pattern();
  expect(m.pattern).toBeUndefined();
  expect(m.x).toBe(-10);
  coordinate(actors,[],doors[0],()=>0,'procession');
  expect(actors[2].mind.delay).toBeGreaterThan(0);
});

it('bounds signal, preserves the random sequence and provides recovery between waves',()=>{
  const s=new Exposure();
  const sites=[0,1,2].map(x=>({x,z:0}));
  s.reset(303,sites);
  expect(s.decode(0)).toBe(false);
  expect(s.update(50,0,true,false,true)).toBe('manifest');
  expect(s.level).toBe(100);
  const saved=s.snapshot(),draw=s.draw();
  s.reset(303,sites,saved);
  expect(s.draw()).toBe(draw);
  for(let i=0;i<3;i++)expect(s.decode(i)).toBe(true);
  expect(s.count).toBe(3);
  expect(s.decode(0)).toBe(false);
  s.update(20,-1,false,true,false);
  expect(s.level).toBe(0);
});

it('loads the last three distinct deaths from local storage and isolates locations',()=>{
  const memory=new Map<string,string>();
  vi.stubGlobal('localStorage',{getItem:(k:string)=>memory.get(k),setItem:(k:string,v:string)=>memory.set(k,v)});
  const e=new Echoes();
  e.begin(false,'new',true);
  for(const attempt of ['a','b','c','c','d'])e.record({attempt,x:0,z:0,yaw:0,wave:2,kills:3,
    gun:'m9',rounds:4,claimed:false,turned:false,boards:[]});
  const copy=new Echoes();
  copy.begin(false,'new',true);
  expect(copy.entries.map(e=>e.attempt)).toEqual(['d','c','b']);
  copy.claim(copy.entries[1]);
  copy.begin(false,'d',true);
  expect(copy.entries[0].claimed).toBe(true);
  copy.begin(true,'new',true);
  expect(copy.entries).toEqual([]);
});

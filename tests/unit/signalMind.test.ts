import {describe,expect,it} from 'vitest';
import {Vector3} from 'three';
import {SignalMind,recollection} from '../../src/systems/SignalMind';
import {FacilityMemory,type Tick} from '../../src/systems/FacilityMemory';
import {PortableRadio,type RadioContext} from '../../src/systems/Radio';
import {faceSignal} from '../../src/ai/Collective';
import {forecastStride} from '../../src/render/Horde';
import type {CollisionWorld} from '../../src/world/Collision';
import type {Zombie} from '../../src/entities/Zombies';

describe('The listening signal',()=>{
  it('escalates at the boundaries and resumes without replaying the first cue',()=>{
    const mind=new SignalMind();
    expect([19,20,40,60,80].map(n=>mind.next(n))).toEqual(['static','gun','window','voice','loop']);
    mind.fired('mp5');
    const save=mind.snapshot();
    const next=mind.next(100);
    mind.reset(save);
    expect(mind.next(100)).toBe(next);
    expect(mind.weapon()).toBe('mp5');
    mind.reset();
    expect(mind.weapon()).toBeFalsy();
  });

  it('recalls only supported choices made before a death, isolated from Daily and erasure',()=>{
    const memory=new FacilityMemory('hospital');
    const tick:Tick={x:128,z:10,room:'Ward C',wave:18,seconds:1,yaw:0,hp:0,
      infected:[],safe:false,inCombat:false,protected:false};
    memory.begin('first',true,false);
    memory.finish(tick,false,undefined,false,undefined,['W15 stay','unknown input','Relay 2 cut']);
    memory.begin('daily',true,true);
    expect(memory.source).toBeUndefined();
    memory.begin('second',true,false);
    expect(memory.source?.decisions).toEqual(['W15 stay','Relay 2 cut']);
    const mind=new SignalMind();
    expect(mind.line(memory.source,[],'Admissions')).toContain('relay 2');
    expect(mind.line(memory.source,[],'Admissions')).toContain('waved the helicopter off');
    expect(recollection('W13 stay')).toBeUndefined();
    memory.clear();
    expect(memory.source).toBeUndefined();
  });

  it('establishes a trustworthy evacuation message before distorting it across a checkpoint',()=>{
    const heard:string[]=[];
    const ctx:RadioContext={location:'outpost',allowImitation:true,power:false,exposure:0,
      anomalyActive:false,deadSurvivors:[],draw:()=>.5,onTransmission:(s,t)=>heard.push(s+' '+t)};
    const r=new PortableRadio();
    r.tuned=94.7;r.setOn(true);r.update(1,ctx);
    const copy=new PortableRadio();
    copy.restore(r.snapshot());copy.setOn(true);
    copy.update(20,{...ctx,exposure:60});
    copy.update(20,{...ctx,exposure:10});
    expect(heard[0]).toContain('command EVAC / Stay');
    expect(heard[1]).toContain('echo EVAC / Correction');
    expect(heard[2]).toBe(heard[0]);
  });

  it('projects an infected without mutating its world position and respects cover',()=>{
    const z={pos:new Vector3(),prevPos:new Vector3(-.02,0,0),mind:{},trauma:{},
      def:{speed:1.5},state:'pursue',basePace:1,speedMod:1} as unknown as Zombie;
    const world={clearSegment:(_x:number,_y:number,_z:number,dx:number)=>dx<3} as unknown as CollisionWorld;
    const out=new Vector3();
    forecastStride(z,5,world,out);
    expect(out.x).toBeCloseTo(2.8);
    expect(z.pos.x).toBe(0);
    expect(z.prevPos.x).toBe(-.02);
    z.state='attack';
    forecastStride(z,5,world,out);
    expect(out.lengthSq()).toBe(0);
  });

  it('leaves close and alerted infected alone and bounds the group',()=>{
    const actors=Array.from({length:8},()=>({
      active:true,state:'wander',pos:new Vector3(10,0,0),def:{id:'shambler'},
      mind:{remember(){}},trauma:{},tactics:{}
    } as unknown as Zombie));
    actors[0].pos.x=3;
    actors[1].mind.sight=true;
    actors[2].mind.memory=4;
    expect(faceSignal(actors,{x:1,z:8},{x:0,z:0})).toBe(4);
    expect(actors.slice(0,3).every(z=>!z.mind.pattern)).toBe(true);
    expect(actors.filter(z=>z.mind.pattern==='listen')).toHaveLength(4);
  });
});

import {expect,it} from 'vitest';
import * as THREE from 'three';
import {AudioSystem} from '../../src/systems/Audio';

it('uses the camera position, heading and pitch for spatial playback',()=>{
  const audio=new AudioSystem();
  const listener:Record<string,{value:number}>={};
  for(const name of ['position','forward','up']) for(const axis of 'XYZ') listener[name+axis]={value:0};
  audio['ctx']={listener} as unknown as AudioContext;
  const camera=new THREE.PerspectiveCamera();
  camera.position.set(-24,5,19);
  camera.rotation.set(Math.PI/6,Math.PI/2,0,'YXZ');
  audio.follow(camera);
  expect(listener.positionX.value).toBe(-24);
  expect(listener.positionY.value).toBe(5);
  expect(listener.positionZ.value).toBe(19);
  expect(listener.forwardY.value).toBeCloseTo(0.5);
  expect(listener.forwardX.value).toBeCloseTo(-Math.sqrt(3)/2);
  expect(listener.upY.value).toBeCloseTo(Math.sqrt(3)/2);
});

import {vi} from 'vitest';
import {acoustics,texture} from '../../src/systems/Acoustics';
import {firearms,renderCue} from '../../src/systems/Foley';

it('uses playable bounds, including slopes and outdoor alleys, for acoustics',()=>{
  expect(acoustics(0,-19).floor).toBe('wood');
  expect(acoustics(25,-25).floor).toBe('tile');
  expect(acoustics(16,-25).floor).toBe('concrete');
  expect(acoustics(24,35).reflections).toBeGreaterThan(acoustics(29,23).reflections);
  expect(acoustics(-5,35).floor).toBe('metal');
  expect(acoustics(-24,18).plant).toBeGreaterThan(acoustics(0,0).plant);
});

it('renders distinct bounded samples with quiet endpoints',()=>{
  const ids=[...Object.keys(firearms),'plasma','groan','scream','zombie_attack','explosion',
    'step_tile','step_wood','step_concrete','step_metal','grid_off','grid_on','inbound','wave_start'];
  const energies=ids.map(id=>{
    const samples=renderCue(id);
    expect(samples.every(x=>Number.isFinite(x)&&Math.abs(x)<1),id).toBe(true);
    expect(Math.abs(samples[0])).toBeLessThan(.001);
    expect(Math.abs(samples.at(-1)!)).toBeLessThan(.01);
    const energy=samples.reduce((s,v)=>s+v*v,0);
    expect(energy,id).toBeGreaterThan(1);
    return energy;
  });
  expect(new Set(energies).size).toBe(ids.length);
  for(const name of ['drone','plant','rotor','wind','hiss','rain','fire'] as const){
    const samples=texture(name);
    expect(samples.every(x=>Number.isFinite(x)&&Math.abs(x)<1),name).toBe(true);
  }
});

class Param {
  value=0;
  setTargetAtTime(value:number){this.value=value;}
}
class NodeStub{
  gain=new Param();playbackRate=new Param();frequency=new Param();
  positionX=new Param();positionY=new Param();positionZ=new Param();
  attack=new Param();release=new Param();ratio=new Param();threshold=new Param();knee=new Param();
  connect(node:NodeStub){return node;}
  start(){} stop(){} disconnect(){}
}
class Graph {
  sampleRate=48000;currentTime=0;
  destination=new NodeStub();
  createGain(){return new NodeStub();}
  createBufferSource(){return new NodeStub();}
  createDynamicsCompressor(){return new NodeStub();}
  createConvolver(){return new NodeStub();}
  createBiquadFilter(){return new NodeStub();}
  createPanner(){return new NodeStub();}
  createBuffer(_channels:number,size:number){return {getChannelData:()=>new Float32Array(size)};}
  close=vi.fn(async()=>{});
  resume=vi.fn(async()=>{});
  suspend=vi.fn(async()=>{});
}

it('reserves combat voices, respects separate mutes and resets cleanly',()=>{
  vi.stubGlobal('AudioContext',Graph);
  try{
    const audio=new AudioSystem();
    audio.init();
    const graph=audio['ctx'] as unknown as Graph;
    audio.setVolumes(.8,0,.6,0,true);
    audio.update(.1,100,{weather:.8,powered:true,pickup:.3});
    expect(audio['music'].gain.value).toBe(0);
    expect(audio['ambience'].gain.value).toBe(0);
    expect(audio['effects'].gain.value).toBe(.6);
    expect(audio['trim'].gain.value).toBeLessThan(.6);
    const pos=new THREE.Vector3(0,1,-10);
    for(let i=0;i<55;i++){
      graph.currentTime+=.22;
      audio.play('groan',{pos,blocked:true});
    }
    expect(audio['voices'].size).toBe(20);
    for(let i=0;i<10;i++)audio.play('rifle');
    expect(audio['voices'].size).toBe(28);
    expect([...audio['voices']].filter(v=>v.priority===3)).toHaveLength(10);
    audio.pause(true);audio.pause(false);
    expect(graph.suspend).toHaveBeenCalledOnce();
    expect(graph.resume).toHaveBeenCalledTimes(2);
    audio.stop();
    expect(graph.close).toHaveBeenCalledOnce();
    expect(audio['voices'].size).toBe(0);
    expect(audio.started).toBe(false);
  }finally{vi.unstubAllGlobals();}
});

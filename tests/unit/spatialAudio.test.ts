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
  expect(acoustics(16,-25).floor).toBe('metal'); // Ward bridge
  expect(acoustics(16,-17).floor).toBe('concrete');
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
  for(const name of ['plant','rotor','wind','hiss','rain','fire'] as const){
    const samples=texture(name);
    expect(samples.every(x=>Number.isFinite(x)&&Math.abs(x)<1),name).toBe(true);
  }
});

class Param {
  value=0;
  cancelScheduledValues(){}
  setValueAtTime(value:number){this.value=value;}
  linearRampToValueAtTime(value:number){this.value=value;}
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
    const mix={weather:0,powered:true,pickup:0};
    audio.update(33,100,mix);
    expect(audio['gate'].gain.value).toBe(0);
    audio.play('pipe',{ambient:true});
    expect(audio['gate'].gain.value).toBe(0);
    audio.play('rifle');
    expect(audio['gate'].gain.value).toBe(1);
    audio['voices'].clear();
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

import {readFileSync} from 'node:fs';
import {shotIds,shotDuration,sampleRate,vocalProfiles} from '../../src/systems/Foley';
import {HORROR_EVENTS} from '../../src/systems/HorrorEvents';

it('ships three fully separated dry takes per firearm matching the fallback',()=>{
  const file=readFileSync('public/audio/weapons.wav');
  const stride=Math.round(shotDuration*sampleRate);
  expect(file.readUInt32LE(24)).toBe(sampleRate);
  expect(file.length).toBe(44+shotIds.length*3*stride*2);
  const takes=new Set<number>();
  for(const [index,id] of shotIds.entries())for(let i=0;i<3;i++){
    const data=renderCue(id,i);
    const start=44+(index*3+i)*stride*2;
    let energy=0;
    for(let j=0;j<stride;j++){
      const value=file.readInt16LE(start+j*2);
      energy+=value*value;
      if(value!==Math.round((data[j]??0)*32767))throw Error(id+' sample mismatch at '+j);
    }
    expect(energy).toBeGreaterThan(0);
    takes.add(energy);
  }
  expect(takes.size).toBe(shotIds.length*3);
});

it('plays the decoded takes in weapon order independently of footsteps and falls back on restart',async()=>{
  const start=vi.spyOn(NodeStub.prototype,'start');
  class BankGraph extends Graph{
    async decodeAudioData(){return {numberOfChannels:1,duration:shotIds.length*3*shotDuration};}
  }
  vi.stubGlobal('AudioContext',BankGraph);
  vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)})));
  const audio=new AudioSystem();
  try{
    audio.init();
    await vi.waitFor(()=>expect(audio['bank']).toBeDefined());
    for(let i=0;i<4;i++){
      audio.play('footstep');
      audio.play('rifle');
      expect(start).toHaveBeenLastCalledWith(0,(shotIds.indexOf('rifle')*3+i%3)*shotDuration,.6);
    }
    audio.stop();
    expect(audio['bank']).toBeUndefined();
    vi.stubGlobal('fetch',vi.fn(async()=>({ok:false})));
    audio.init();
    audio.play('pistol');
    expect(audio['buffers'].has('pistol:0')).toBe(true);
  }finally{audio.stop();start.mockRestore();vi.unstubAllGlobals();}
});

it('renders every horror event, infected voice and material response without clipping',()=>{
  for(const id of new Set([...HORROR_EVENTS.flatMap(event=>event.cue==='footstep'?
      ['step_wood','step_metal','step_concrete','step_tile']:[event.cue]),...Object.keys(vocalProfiles),
    'wood_hit','glass_hit','metal_hit','stone_hit','ricochet','kill','shoulder','draw','release','belt','cell',
    'keys','paper','wreck','exhale'])){
    const data=renderCue(id,1);
    expect(data.some(v=>Math.abs(v)>.03),id).toBe(true);
    expect(data.every(v=>Number.isFinite(v)&&Math.abs(v)<1),id).toBe(true);
    expect(Math.abs(data.at(-1)!),id).toBeLessThan(.01);
  }
  for(const id of ['lights','duct'] as const)expect(texture(id).some(x=>x>.02)).toBe(true);
});

import {HorrorScore,instrument} from '../../src/systems/Score';

it('renders soft-edged stereo score voices with finite samples and no hard cuts',()=>{
  for(const voice of ['bow','wire','reed','glass','tine','veil'] as const){
    const channels=instrument(voice);
    expect(channels).toHaveLength(2);
    expect(channels[0].some((v,i)=>v!==channels[1][i])).toBe(true);
    for(const channel of channels){
      expect(channel.every(v=>Number.isFinite(v)&&Math.abs(v)<4)).toBe(true);
      expect(Math.abs(channel[0])).toBeLessThan(.0001);
      expect(Math.abs(channel.at(-1)!)).toBeLessThan(.0001);
      expect(channel.some(v=>Math.abs(v)>.1)).toBe(true);
    }
  }
});

it.each(['outpost','hospital','office'] as const)('balances the %s score and skips missed notes after a long stall',site=>{
  const graph=new Graph();
  const starts=vi.spyOn(graph,'createBufferSource');
  const score=new HorrorScore(graph as unknown as AudioContext,graph.createGain() as unknown as GainNode,site,317);
  const tracks=score['mix'];
  score.update(0,true,0,false);
  expect(starts).toHaveBeenCalledTimes(1);
  const quietBass=tracks.bass.gain.value;
  const quietMemory=tracks.memory.gain.value;
  expect(tracks.tension.gain.value).toBe(0);
  score.duck(2.6);
  score.duck(.24);
  graph.currentTime=1;
  score.update(1,false,1,true);
  expect(score['bus'].gain.value).toBeLessThan(1);
  expect(tracks.tension.gain.value).toBeGreaterThan(0);
  expect(tracks.memory.gain.value).toBeLessThan(quietMemory);
  expect(tracks.bass.gain.value).toBeLessThan(quietBass);
  starts.mockClear();
  graph.currentTime=360;
  for(let i=0;i<60;i++)score.update(.3,true,0,false);
  expect(starts).toHaveBeenCalledTimes(4);
  expect(score['bus'].gain.value).toBe(1);
});

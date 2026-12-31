import * as THREE from 'three';
import {afterEach, beforeAll, expect, it, vi} from 'vitest';
import {MonitorBank, OUTPOST_MONITOR_BANK} from '../../src/render/Monitors';

const gradient={addColorStop:vi.fn()};
const fakeCtx=new Proxy({},{
  get:(_target,key)=>{
    if(key==='createLinearGradient'||key==='createRadialGradient')return()=>gradient;
    return()=>{};
  },
  set:()=>true,
});
const fakeCanvas=()=>({width:0,height:0,getContext:()=>fakeCtx});

beforeAll(()=>{
  vi.stubGlobal('document',{createElement:fakeCanvas});
});
afterEach(()=>{
  vi.unstubAllGlobals();
});

it('renders the monitor feed on a bounded cadence and restores hidden scene objects',()=>{
  vi.stubGlobal('document',{createElement:fakeCanvas});
  const scene=new THREE.Scene();
  const bank=new MonitorBank(OUTPOST_MONITOR_BANK);
  expect(bank.bounds.minX).toBeCloseTo(12.34,2);
  expect(bank.bounds.maxZ).toBeCloseTo(19.78,2);
  const camera=new THREE.PerspectiveCamera(78,16/9,.05,80);
  const horde=new THREE.Group();
  scene.add(bank,bank.cameraRig,camera,horde);
  camera.position.set(8.6,1.62,17.5);
  camera.lookAt(13.12,1.55,17.5);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
  scene.updateMatrixWorld(true);

  const state={
    active:true,powered:true,blackout:0,emergency:.08,wave:7,enemies:14,elapsed:12,
    reducedFlashes:false,
  };
  expect(bank.update(.07,state,camera)).toBe(false);
  expect(bank.update(.07,state,camera)).toBe(true);

  const renderer={
    getRenderTarget:vi.fn(()=>null),
    setRenderTarget:vi.fn(),
    clear:vi.fn(),
    render:vi.fn(),
    shadowMap:{autoUpdate:true},
  };
  bank.renderFeed(renderer as unknown as THREE.WebGLRenderer,scene,camera,[horde]);
  expect(renderer.render).toHaveBeenCalledTimes(1);
  expect(renderer.render.mock.calls[0][1]).toBe(bank.feedCamera);
  expect(bank.visible).toBe(true);
  expect(bank.cameraRig.visible).toBe(true);
  expect(camera.visible).toBe(true);
  expect(horde.visible).toBe(true);

  bank.dispose();
});

it('does not schedule live frames when the bank is off screen or has no power',()=>{
  vi.stubGlobal('document',{createElement:fakeCanvas});
  const bank=new MonitorBank(OUTPOST_MONITOR_BANK);
  const camera=new THREE.PerspectiveCamera(70,1.6,.05,80);
  camera.position.set(5.6,1.62,-20);
  camera.lookAt(5.6,1.5,-30);
  camera.updateMatrixWorld(true);
  bank.update(1,{
    active:true,powered:false,blackout:.2,emergency:0,wave:1,enemies:0,elapsed:0,
    reducedFlashes:true,
  },camera);
  expect(bank.update(1,{
    active:true,powered:false,blackout:.2,emergency:0,wave:1,enemies:0,elapsed:0,
    reducedFlashes:true,
  },camera)).toBe(false);
  bank.setQuality('low');
  expect(bank.feedTarget.width).toBe(128);
  bank.setQuality('ultra');
  expect(bank.feedTarget.width).toBe(256);
  bank.dispose();
});

it('projects only powered live feeds and immediately releases the offset on recovery',()=>{
  vi.stubGlobal('document',{createElement:fakeCanvas});
  const bank=new MonitorBank(OUTPOST_MONITOR_BANK);
  const camera=new THREE.PerspectiveCamera(78,16/9,.05,80);
  camera.position.set(8.6,1.62,17.5);
  camera.lookAt(13.12,1.55,17.5);
  const state={active:true,powered:true,blackout:0,emergency:0,wave:7,enemies:2,
    elapsed:10,exposure:42,reducedFlashes:true};
  bank.update(2.1,state,camera);
  expect(bank.futureSeconds).toBe(3);
  bank.update(.1,{...state,exposure:85},camera);
  expect(bank.futureSeconds).toBe(5);
  bank.update(.1,{...state,reducedMotion:true},camera);
  expect(bank.futureSeconds).toBe(0);
  bank.update(.1,{...state,exposure:19},camera);
  expect(bank.futureSeconds).toBe(0);
  bank.update(.1,{...state,powered:false},camera);
  expect(bank.futureSeconds).toBe(0);
  bank.dispose();
});

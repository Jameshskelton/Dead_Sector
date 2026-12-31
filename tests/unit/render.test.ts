import * as THREE from 'three';
import {it,expect,vi} from 'vitest';
import {Horde} from '../../src/render/Horde';
import {RasterBudget,Signal} from '../../src/render/Signal';
import {Atmosphere} from '../../src/render/Atmosphere';
import {EmergencyLighting} from '../../src/render/Emergency';
import {DEFAULT_SETTINGS} from '../../src/core/Settings';
import {ZombieSystem} from '../../src/entities/Zombies';
import {firstImpact} from '../../src/entities/WeaponSystem';

it('preserves aspect ratio and changes resolution only after sustained pressure or recovery',()=>{
  const budget=new RasterBudget();
  expect(budget.size(1920,1080,'high')).toEqual([853,480]);
  expect(budget.size(1920,1080,'low')).toEqual([480,270]);
  for(let i=0;i<40;i++) budget.sample(1/30);
  expect(budget.scale).toBe(1);
  for(let i=0;i<24;i++) budget.sample(1/30);
  expect(budget.scale).toBe(.875);
  for(let i=0;i<400;i++) budget.sample(1/60);
  expect(budget.scale).toBe(1);
  for(let i=0;i<600;i++) budget.sample(.05);
  expect(budget.scale).toBe(.625);
});

it('batches 96 animated actors, preserves missing limbs and restores hits after drawing',()=>{
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(75,1.7,.05,200);
  camera.position.y=1.65;
  const h=new ZombieSystem({onAttackPlayer:vi.fn(),onZombieKilled:vi.fn(),onBreakBarricade:vi.fn(),
    onGroan:vi.fn(),onSpit:vi.fn(),onScream:vi.fn(),onFootstep:vi.fn()},scene);
  const groups=new Horde();
  scene.add(groups);
  const nearest=h.spawn('shambler',0,-5)!;
  nearest.parts.root.rotation.set(0,0,0);
  nearest.parts.armR.visible=false;
  for(let i=1;i<96;i++) h.spawn(i%9?'shambler':'armored',i%9-4,-8-Math.floor(i/9));
  const boss=h.spawn('boss',0,-21)!;
  const trace=()=>firstImpact(new THREE.Vector3(0,1.8,0),new THREE.Vector3(0,0,-1),50,h.getHitboxes());
  const before=trace();
  let expected=0;
  for(const z of h.actors) if(!z.def.isBoss) z.parts.root.traverseVisible(p=>{if(p instanceof THREE.Mesh) expected++;});
  groups.prepare(h.actors,camera);
  expect(boss.parts.root.visible).toBe(true);
  expect(groups.children.length).toBeLessThanOrEqual(6);
  expect(groups.children.reduce((n,m)=>n+(m as THREE.InstancedMesh).count,0)).toBe(expected);
  expect(expected).toBeGreaterThan(1900);
  groups.restore();
  // Pull back: every actor stays in view but the smallest details drop out.
  camera.position.z=32;
  groups.prepare(h.actors,camera);
  const distant=groups.children.reduce((n,m)=>n+(m as THREE.InstancedMesh).count,0);
  expect(distant).toBeLessThan(expected*.8);
  expect(distant).toBeGreaterThan(96*12);
  groups.restore();
  expect(nearest.parts.armR.visible).toBe(false);
  expect(trace()?.id).toBe(nearest.id);
  expect(trace()?.distance).toBe(before?.distance);
  groups.dispose();
});

it('uses one world target and one output pass with motion and film options honored',()=>{
  const fx=new Signal();
  fx.resize(1600,900,'medium');
  const renderer={info:{reset:vi.fn()},setRenderTarget:vi.fn(),render:vi.fn()};
  fx.draw(renderer as unknown as THREE.WebGLRenderer,new THREE.Scene(),new THREE.Camera(),
    {...DEFAULT_SETTINGS,reducedMotion:true,filmGrain:false},1/60,1);
  expect(renderer.setRenderTarget.mock.calls).toEqual([[fx.buffer],[null]]);
  expect(renderer.render).toHaveBeenCalledTimes(2);
  expect(fx.buffer.depthTexture).toBe(fx.depthTexture);
  expect(fx['uniforms'].sceneDepth.value).toBe(fx.depthTexture);
  expect(fx['uniforms'].distortion.value).toBe(0);
  expect(fx['uniforms'].grain.value).toBe(0);
  expect(fx['uniforms'].tick.value).toBe(0);
  fx.dispose();
});

it('scales atmospheric detail with the graphics preset and keeps camera-local motes bounded',()=>{
  const air=new Atmosphere();
  air.setQuality('low');
  expect(air.geometry.drawRange.count).toBe(55);
  expect(air['haze'].geometry.drawRange.count).toBe(10);
  air.setQuality('ultra');
  expect(air.geometry.drawRange.count).toBe(320);
  expect(air['haze'].geometry.drawRange.count).toBe(48);
  const camera=new THREE.PerspectiveCamera();
  camera.position.set(400,-20,400);
  air.update(.016,camera,false,true);
  const positions=air.geometry.attributes.position;
  for(let i=0;i<positions.count;i++){
    expect(Math.abs(positions.getX(i)-camera.position.x)).toBeLessThanOrEqual(17);
    expect(Math.abs(positions.getZ(i)-camera.position.z)).toBeLessThanOrEqual(17);
  }
  const haze=air['haze'].geometry.attributes.position;
  for(let i=0;i<haze.count;i++){
    expect(Math.abs(haze.getX(i)-camera.position.x)).toBeLessThanOrEqual(13.5);
    expect(Math.abs(haze.getZ(i)-camera.position.z)).toBeLessThanOrEqual(13.5);
  }
  air.dispose();
});

it('keeps emergency fixtures out of the standard palette and folds their shafts by preset',()=>{
  const rig=new EmergencyLighting([{x:0,y:3,z:-2,drop:2.5},{x:4,y:3,z:2,drop:2.5}]);
  const lights=rig.children.filter((child):child is THREE.PointLight=>child instanceof THREE.PointLight);
  const shafts=rig.children.filter((child):child is THREE.Mesh=>child instanceof THREE.Mesh&&!(child instanceof THREE.InstancedMesh));
  expect(lights).toHaveLength(2);
  expect(lights.every(light=>light.userData.emergency)).toBe(true);
  expect(shafts).toHaveLength(2);
  rig.setQuality('low');
  rig.update(.1,.7,true);
  expect(shafts.every(shaft=>!shaft.visible)).toBe(true);
  rig.setQuality('high');
  rig.update(1,1,false);
  expect(shafts.every(shaft=>shaft.visible)).toBe(true);
  expect(lights[0].intensity).toBeGreaterThan(30);
  expect(rig.children.filter(child=>child instanceof THREE.Sprite)).toHaveLength(2);
});

import {LightBudget} from '../../src/render/LightBudget';
import {TitleShot} from '../../src/render/TitleShot';

it('prioritizes close lights and preserves pre-existing hidden sources',()=>{
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();
  const lights=Array.from({length:18},(_,i)=>{
    const light=new THREE.PointLight(0xffffff,1,10);
    light.position.x=i;
    scene.add(light);
    return light;
  });
  lights[0].visible=false;
  const budget=new LightBudget();
  budget.prepare(scene,camera,'low');
  expect(lights.filter(l=>l.visible)).toEqual(lights.slice(1,5));
  budget.restore();
  expect(lights[0].visible).toBe(false);
  expect(lights.filter(l=>l.visible)).toHaveLength(17);
});

it('keeps an authored emergency fixture in the bounded light set',()=>{
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();
  const lights=Array.from({length:6},()=>{
    const light=new THREE.PointLight(0xffffff,10,20);
    scene.add(light);
    return light;
  });
  const emergency=new THREE.PointLight(0xff3b21,10,20);
  emergency.userData.emergency=true;
  scene.add(emergency);
  const budget=new LightBudget();
  budget.prepare(scene,camera,'low');
  expect(lights.filter(light=>light.visible).length).toBe(3);
  expect(emergency.visible).toBe(true);
  budget.restore();
});

it('frames the title subject on the right at desktop aspect ratios',()=>{
  const title=new TitleShot();
  for(const aspect of [4/3,16/9,21/9]){
    const camera=title.frame(aspect,0);
    camera.updateMatrixWorld();
    const head=title['subject'].head.getWorldPosition(new THREE.Vector3()).project(camera);
    expect(head.x).toBeGreaterThan(.25);
    expect(head.x).toBeLessThan(.8);
    expect(Math.abs(head.y)).toBeLessThan(.75);
  }
});

it('tracks nested pickups, hidden parents, removals and scene changes across passes',()=>{
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(),group=new THREE.Group();
  const base=Array.from({length:4},()=>new THREE.PointLight());
  scene.add(...base,group);
  const budget=new LightBudget();
  function selected(root=scene){
    budget.prepare(root,camera,'low');
    const count=base.filter(light=>light.visible).length;
    budget.restore();
    return count;
  }
  expect(selected()).toBe(4);
  const pickup=new THREE.Group();
  pickup.add(new THREE.PointLight(0xffffff,100));
  group.add(pickup);
  expect(selected()).toBe(3);
  group.visible=false;
  expect(selected()).toBe(4);
  group.visible=true;
  group.remove(pickup);
  expect(selected()).toBe(4);
  group.add(pickup);
  const next=new THREE.Scene();
  next.add(...base);
  expect(selected(next)).toBe(4);
  group.add(new THREE.PointLight(0xffffff,100));
  expect(selected(next)).toBe(4);
  budget.dispose();
});

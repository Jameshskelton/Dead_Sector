import {residue} from './Residue';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {buildWeaponModel} from '../entities/WeaponModels';
import { WEAPONS } from '../entities/weapons';
import { buildAftermath } from './Aftermath';
import { patina } from '../render/Patina';
import { buildExpansion } from './Expansion';
import * as THREE from 'three';
import { links, OUTPOST_13, type MapData, type PropDef, type StationDef } from './MapData';
import * as TX from './Textures';

export interface FlickerLight {
  fixture: THREE.Mesh;
  light: THREE.PointLight;
  phase: number;
  speed: number;
  baseIntensity: number;
  min: number;
}

export interface BuiltMap {
  panels: Map<string,THREE.Group>;
  scene: THREE.Scene;
  expansion: ReturnType<typeof buildExpansion>;
  roofs: [number, number, number, number][];
  flickerLights: FlickerLight[];
  doorMeshes: Map<string, THREE.Group>;
  barricadeMeshes: Map<string, THREE.Group>;
  stationGroups: Map<string, THREE.Group>;
  propColliders: Array<{ wood?:boolean; x: number; z: number; hx: number; hz: number; rot: number; top?: number; barrel?: THREE.Group; cover?: THREE.Group }>;
}

const sharedGeo = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 8),
  sphere: new THREE.SphereGeometry(1, 8, 6),
};

function materialFor(mat: string): THREE.Material {
  switch (mat) {
    case 'concrete': return new THREE.MeshStandardMaterial({ map: TX.concreteTexture(0.6), roughness:.94, metalness:0 });
    case 'brick': return new THREE.MeshStandardMaterial({ map: TX.brickTexture(), roughness:.91, metalness:0 });
    case 'metal': return new THREE.MeshStandardMaterial({ map: TX.metalPanelTexture([74, 82, 74]), roughness:.68, metalness:.2 });
    case 'bunker': return new THREE.MeshStandardMaterial({ map: TX.metalPanelTexture([82, 88, 82]), roughness:.72, metalness:.16 });
    default: return new THREE.MeshStandardMaterial({ color: 0x888888, roughness:.88 });
  }
}

const weatheredProps=new Map<string,THREE.MeshStandardMaterial>();
// Props enter the same tonal/material response as the authored GLBs. The old
// Lambert props were the main reason vehicles and furniture read as flat toys.
function weatherProp(root:THREE.Object3D,type:string){
  const metal=['truck','jeep','locker','floodlight','rack','fence','terminal'].includes(type);
  const texture=patina(type==='bed'?'shell':type==='tree'?'rubber':'gunmetal');
  root.traverse(node=>{
    if(!(node instanceof THREE.Mesh))return;
    const old=node.material as THREE.MeshLambertMaterial;
    if(!old.isMeshLambertMaterial||old.transparent)return;
    const map=old.map??texture;
    const roughness=type==='bed' ? .94 : type==='tree' ? .96 : metal ? .58 : .83;
    const metalness=metal ? .26 : .02;
    const key=[old.color.getHex(),map.uuid,old.emissive.getHex(),roughness,metalness,node.material.side].join('|');
    let finish=weatheredProps.get(key);
    if(!finish){
      finish=new THREE.MeshStandardMaterial({
        color:old.color,map,emissive:old.emissive,emissiveIntensity:old.emissiveIntensity,
        roughness,metalness,side:old.side,
      });
      weatheredProps.set(key,finish);
    }
    node.material=finish;
  });
}

function addBox(parent: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number): THREE.Mesh {
  const m = new THREE.Mesh(sharedGeo.box, mat);
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function buildTruck(_parent: THREE.Object3D, fitted: boolean): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color: 0x4a5240 });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x222522 });
  addBox(g, bodyMat, 0, 0.9, 0, 2.2, 1.1, 5.4); // body
  if(!fitted)addBox(g, bodyMat, 0, 1.7, 2.2, 2.0, 0.7, 1.6); // cab
  if(!fitted)addBox(g, darkMat, 0, 2.35, 2.2, 1.8, 0.5, 1.4); // cab top
  for (const [wx, wz] of [[-1.1, 1.8], [1.1, 1.8], [-1.1, -1.6], [1.1, -1.6]]) {
    const wheel = new THREE.Mesh(sharedGeo.cyl, darkMat);
    wheel.position.set(wx, 0.45, wz);
    wheel.rotation.z = Math.PI / 2;
    wheel.scale.set(0.45, 0.3, 0.45);
    g.add(wheel);
  }
  // cargo canvas
  addBox(g, new THREE.MeshLambertMaterial({ color: 0x5c6152 }), 0, fitted?1.85:2.05, -1.2, 2.1, fitted?.82:1.1, 3.2);
  return g;
}

function buildJeep(_parent: THREE.Object3D, fitted: boolean): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color: 0x555c46 });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x1e211e });
  addBox(g, bodyMat, 0, 0.75, 0, 1.8, 0.8, 3.4);
  if(!fitted)addBox(g, bodyMat, 0, 1.35, 0.9, 1.6, 0.5, 1.2);
  if(!fitted)addBox(g, darkMat, 0, 1.75, 0.9, 1.5, 0.35, 1.0); // open top frame
  for (const [wx, wz] of [[-0.9, 1.2], [0.9, 1.2], [-0.9, -1.2], [0.9, -1.2]]) {
    const wheel = new THREE.Mesh(sharedGeo.cyl, darkMat);
    wheel.position.set(wx, 0.4, wz);
    wheel.rotation.z = Math.PI / 2;
    wheel.scale.set(0.4, 0.28, 0.4);
    g.add(wheel);
  }
  return g;
}

function buildSandbags(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ map: TX.sandbagTexture() });
  const rows = [3, 2, 1];
  rows.forEach((count, row) => {
    for (let i = 0; i < count; i++) {
      const bag = new THREE.Mesh(sharedGeo.box, mat);
      const x = (i - (count - 1) / 2) * 0.95;
      bag.position.set(x, 0.28 + row * 0.5, 0);
      bag.scale.set(0.95, 0.48, 0.55);
      bag.rotation.y = (Math.random() - 0.5) * 0.2;
      bag.castShadow = true;
      g.add(bag);
    }
  });
  return g;
}

function buildCrate(_parent: THREE.Object3D, stacked: boolean): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ map: TX.woodTexture() });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x3a3a2e });
  const positions = stacked ? [[0, 0.45, 0], [0.9, 0.45, 0.1], [0.35, 1.35, 0.05]] : [[0, 0.45, 0]];
  for (const [x, y, z] of positions) {
    addBox(g, mat, x, y, z, 0.9, 0.9, 0.9);
    addBox(g, darkMat, x, y, z, 0.92, 0.08, 0.92);
  }
  return g;
}

// Paint the warning label into the drum skin so it travels with the collider.
let fuelPaint:THREE.CanvasTexture|undefined;
function drumSkin(){
  if(fuelPaint)return fuelPaint;
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=256;
  const c=canvas.getContext('2d')!;
  c.fillStyle='#bc3528';c.fillRect(0,0,512,256);
  for(let i=0;i<1600;i++){
    c.fillStyle=i%2?'#4f211c69':'#ff9a6755';
    c.fillRect((i*113)%512,(i*59+i*i)%256,1+i%4,1+i%5);
  }
  for(let x=0;x<512;x+=128){
    c.fillStyle='#281c17';c.fillRect(x+16,96,96,64);
    c.fillStyle='#ffd682';c.font='bold 29px monospace';
    c.fillText('FUEL',x+29,126);
    c.font='bold 14px monospace';c.fillText('DANGER',x+38,148);
    for(let i=0;i<8;i++)for(const y of [26,213]){
      c.fillStyle=i%2?'#301e15':'#fba838';c.fillRect(x+16*i,y,16,16);
    }
  }
  fuelPaint=new THREE.CanvasTexture(canvas);
  fuelPaint.colorSpace=THREE.SRGBColorSpace;
  return fuelPaint;
}

function buildBarrel(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ map:drumSkin(),emissive:0x270603 });
  const band = new THREE.MeshLambertMaterial({ color: 0x5a1a16 });
  const barrel = new THREE.Mesh(sharedGeo.cyl, mat);
  barrel.position.y = 0.55;
  barrel.scale.set(0.42, 1.1, 0.42);
  barrel.castShadow = true;
  g.add(barrel);
  const b1 = new THREE.Mesh(sharedGeo.cyl, band);
  b1.position.y = 0.85;
  b1.scale.set(0.44, 0.08, 0.44);
  g.add(b1);
  const b2 = b1.clone();
  b2.position.y = 0.25;
  g.add(b2);
  return g;
}

function buildBed(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.MeshLambertMaterial({ color: 0x4a4a40 });
  const mattress = new THREE.MeshLambertMaterial({ color: 0x6b6a52 });
  addBox(g, frame, 0, 0.3, 0, 2.0, 0.15, 0.9);
  addBox(g, mattress, 0, 0.45, 0, 1.9, 0.2, 0.8);
  addBox(g, new THREE.MeshLambertMaterial({ color: 0x8a8470 }), -0.7, 0.6, 0, 0.5, 0.12, 0.7);
  return g;
}

function buildLocker(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  addBox(g, new THREE.MeshLambertMaterial({ map: TX.metalPanelTexture([60, 68, 60]) }), 0, 1.0, 0, 0.6, 2.0, 0.5);
  addBox(g, new THREE.MeshLambertMaterial({ color: 0x2a2a2a }), 0, 1.0, 0.26, 0.04, 1.8, 0.02);
  return g;
}

function buildTable(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const top = new THREE.MeshLambertMaterial({ color: 0x6e7a6e });
  const leg = new THREE.MeshLambertMaterial({ color: 0x3a3f3a });
  addBox(g, top, 0, 0.85, 0, 1.8, 0.08, 0.9);
  for (const [x, z] of [[-0.8, -0.35], [0.8, -0.35], [-0.8, 0.35], [0.8, 0.35]]) {
    addBox(g, leg, x, 0.42, z, 0.08, 0.84, 0.08);
  }
  // beakers
  addBox(g, new THREE.MeshLambertMaterial({ color: 0x9fd4c8, transparent: true, opacity: 0.7 }), -0.5, 0.98, 0.1, 0.12, 0.2, 0.12);
  addBox(g, new THREE.MeshLambertMaterial({ color: 0xd49f9f, transparent: true, opacity: 0.7 }), 0.4, 0.96, -0.2, 0.1, 0.16, 0.1);
  return g;
}

function buildTank(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const glass = new THREE.MeshStandardMaterial({ color: 0x88ccbb, transparent: true, opacity: 0.35, roughness: 0.2 });
  const frame = new THREE.MeshLambertMaterial({ color: 0x3d4440 });
  const t = new THREE.Mesh(sharedGeo.cyl, glass);
  t.position.y = 1.1;
  t.scale.set(0.55, 2.2, 0.55);
  g.add(t);
  addBox(g, frame, 0, 0.15, 0, 1.4, 0.3, 1.4);
  addBox(g, frame, 0, 2.35, 0, 1.3, 0.15, 1.3);
  // specimen inside
  const specimen = new THREE.Mesh(sharedGeo.sphere, new THREE.MeshLambertMaterial({ color: 0x4a5a3a }));
  specimen.position.y = 1.0;
  specimen.scale.set(0.3, 0.45, 0.3);
  g.add(specimen);
  const glow = new THREE.PointLight(0x66ddff, 3, 4);
  glow.position.y = 1.2;
  g.add(glow);
  return g;
}

function buildTerminal(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  addBox(g, new THREE.MeshLambertMaterial({ color: 0x3a4038 }), 0, 0.5, 0, 0.8, 1.0, 0.4);
  const screen = addBox(g, new THREE.MeshStandardMaterial({ color: 0x0a1a12, emissive: 0x33ff88, emissiveIntensity: 0.5 }), 0, 1.15, 0.1, 0.7, 0.45, 0.05);
  screen.rotation.x = -0.15;
  return g;
}

function buildRack(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: 0x4a4438 });
  addBox(g, mat, 0, 1.2, 0, 2.4, 0.1, 0.5);
  addBox(g, mat, -1.15, 0.6, 0, 0.1, 1.2, 0.5);
  addBox(g, mat, 1.15, 0.6, 0, 0.1, 1.2, 0.5);
  return g;
}

function buildFloodlight(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.MeshLambertMaterial({ color: 0x3a3d38 });
  const head = new THREE.MeshLambertMaterial({ color: 0x555a50 });
  addBox(g, pole, 0, 2.4, 0, 0.15, 4.8, 0.15);
  const lamp = addBox(g, head, 0, 4.7, 0.3, 0.7, 0.35, 0.5);
  lamp.rotation.x = 0.5;
  const bulb = addBox(g, new THREE.MeshStandardMaterial({ color: 0x221a08, emissive: 0xffb02e, emissiveIntensity: 1.2 }), 0, 4.62, 0.42, 0.5, 0.22, 0.1);
  bulb.rotation.x = 0.5;
  return g;
}

function buildTree(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const bark = new THREE.MeshLambertMaterial({ color: 0x3a3228 });
  const trunk = new THREE.Mesh(sharedGeo.cyl, bark);
  trunk.position.y = 2.2;
  trunk.scale.set(0.25, 4.4, 0.25);
  g.add(trunk);
  for (let i = 0; i < 4; i++) {
    const branch = new THREE.Mesh(sharedGeo.cyl, bark);
    const a = Math.random() * Math.PI * 2;
    branch.position.set(Math.cos(a) * 0.9, 2.6 + Math.random() * 1.6, Math.sin(a) * 0.9);
    branch.rotation.set(Math.random() * 0.8 - 0.4, 0, Math.cos(a) * 0.9);
    branch.scale.set(0.08, 1.6 + Math.random(), 0.08);
    g.add(branch);
  }
  return g;
}

function buildDebris(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: 0x555248 });
  for (let i = 0; i < 5; i++) {
    const chunk = addBox(g, mat, (Math.random() - 0.5) * 2, 0.15 + Math.random() * 0.2, (Math.random() - 0.5) * 2, 0.3 + Math.random() * 0.5, 0.2 + Math.random() * 0.3, 0.3 + Math.random() * 0.4);
    chunk.rotation.y = Math.random() * Math.PI;
  }
  return g;
}

function buildFence(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: 0x4a4a4a });
  for (let i = 0; i < 10; i++) {
    addBox(g, mat, -4.5 + i, 0.7, 0, 0.08, 1.4, 0.08);
  }
  addBox(g, mat, 0, 1.3, 0, 9, 0.05, 0.05);
  addBox(g, mat, 0, 0.7, 0, 9, 0.05, 0.05);
  return g;
}

function buildPerkMachine(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.MeshLambertMaterial({ color: 0x2a2f3a });
  const _glass = new THREE.MeshStandardMaterial({ color: 0x88bbff, transparent: true, opacity: 0.35, roughness: 0.2 });
  addBox(g, frame, 0, 1.0, 0, 1.0, 2.0, 0.6);
  addBox(g, frame, 0, 2.05, 0, 1.1, 0.25, 0.65);
  addBox(g, _glass, 0, 1.1, 0.33, 0.86, 1.6, 0.02);
  const glow = addBox(g, new THREE.MeshStandardMaterial({ color: 0x0a1a2a, emissive: 0x4488ff, emissiveIntensity: 1.0 }), 0, 1.1, 0.31, 0.8, 1.5, 0.05);
  glow.name = 'perk-glow';
  const slot = addBox(g, new THREE.MeshStandardMaterial({ color: 0x111, emissive: 0xffb02e, emissiveIntensity: 0.8 }), 0, 0.55, 0.31, 0.6, 0.15, 0.05);
  slot.name = 'perk-slot';
  return g;
}

function buildReforge(_parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.MeshLambertMaterial({ color: 0x3a2f28 });
  addBox(g, frame, 0, 1.0, 0, 1.6, 2.0, 1.2);
  const glow = addBox(g, new THREE.MeshStandardMaterial({ color: 0x2a1505, emissive: 0xff7722, emissiveIntensity: 1.2 }), 0, 1.2, 0.61, 1.0, 0.9, 0.05);
  glow.name = 'reforge-glow';
  addBox(g, new THREE.MeshStandardMaterial({ color: 0x1a1a1a, emissive: 0x44ffaa, emissiveIntensity: 0.7 }), 0, 1.85, 0.61, 1.2, 0.2, 0.05);
  const light = new THREE.PointLight(0xff7722, 4, 5);
  light.position.set(0, 1.4, 0.9);
  g.add(light);
  return g;
}

// A worn brush mark shared by all four faces and the lid. Use a fixed
// paint pattern so drawing the crate never consumes gameplay randomness.
function questionPaint(){
  const canvas=document.createElement('canvas');
  canvas.width=192;canvas.height=256;
  const c=canvas.getContext('2d')!;
  c.strokeStyle=c.fillStyle='#fffdf2';
  c.lineCap='round';
  c.lineWidth=38;
  c.beginPath();
  c.moveTo(35,76);
  c.bezierCurveTo(34,4,159,5,157,73);
  c.bezierCurveTo(157,123,88,114,91,163);
  c.stroke();
  c.beginPath();
  c.arc(91,218,22,0,Math.PI*2);
  c.fill();
  // Chips and dragged bristles reveal the wood in the lettering.
  c.globalCompositeOperation='destination-out';
  for(let n=1;n<=440;n++){
    const x=n*73%191,y=n*n*31%251;
    c.fillRect(x,y,n%12===0?9:2,1+n%3);
  }
  for(const y of [76,78,133,191])c.fillRect(0,y,192,2);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.magFilter=THREE.NearestFilter;
  return new THREE.MeshLambertMaterial({map,alphaTest:.45,emissive:0x999995});
}

function buildMysteryCrate():THREE.Group{
  const root=new THREE.Group();
  root.name='mystery-crate';
  const timber:THREE.BufferGeometry[]=[],iron:THREE.BufferGeometry[]=[];
  function beam(batch:THREE.BufferGeometry[],color:number,x:number,y:number,z:number,w:number,h:number,d:number){
    batch.push(tintPart(sharedGeo.box.clone().scale(w,h,d).translate(x,y,z),new THREE.Color(color)));
  }
  // Recessed plank faces, dovetailed corner posts and twin iron binding straps.
  beam(timber,0x372517,0,.499,0,1.31,.979,.92);
  for(let i=0;i<5;i++){
    const tone=[0x94633e,0xbc8853,0x9e6e42,0xab7646,0xb48454][i];
    beam(timber,tone,0,1.011,(i-2)*.198,1.418,.091,.192);
    for(const side of [-1,1]){
      beam(timber,tone,0,.162+i*.173,side*.48,1.38,.167,.051);
      beam(timber,tone,side*.68,.162+i*.173,0,.061,.167,.948);
    }
  }
  for(const side of [-1,1]){
    for(const y of [.061,.91]){
      beam(timber,0xc08b50,0,y,side*.529,1.474,.122,.062);
      beam(timber,0xb37a43,side*.722,y,0,.061,.122,1.06);
    }
    for(const end of [-1,1]){
      beam(timber,0x906039,end*.676,.486,side*.523,.114,.746,.065);
      beam(iron,0x44413a,end*.489,.54,side*.512,.076,.746,.012);
      for(const y of [.183,.791])
        beam(iron,0xb0a489,end*.489,y,side*.523,.031,.031,.016);
      for(const y of [.07,.926])
        beam(iron,0x423e37,end*.657,y,side*.563,.042,.042,.014);
      beam(iron,0x383933,end*.719,.5,side*.376,.016,.766,.069);
    }
    beam(iron,0x514e42,side*.489,1.064,0,.076,.02,1.02);
    beam(iron,0x292a27,side*.489,.927,side*.561,.113,.187,.012);
    beam(iron,0xb49255,side*.489,.955,side*.572,.065,.097,.015);
  }
  for(const [parts,map] of [[timber,patina('walnut')],[iron,patina('gunmetal')]] as const){
    const panel=new THREE.Mesh(mergeGeometries(parts),new THREE.MeshLambertMaterial({
      map,vertexColors:true,emissive:parts===timber?0x2c190c:0x0c0d0b
    }));
    panel.castShadow=panel.receiveShadow=true;
    root.add(panel);
    for(const part of parts)part.dispose();
  }
  const paint=questionPaint();
  const marks:THREE.BufferGeometry[]=[];
  for(let side=0;side<4;side++){
    const depth=side%2?.714:.51;
    marks.push(new THREE.PlaneGeometry(side%2?.49:.57,.695)
      .translate(0,.49,depth).rotateY(side*Math.PI/2));
  }
  marks.push(new THREE.PlaneGeometry(.68,.925).rotateX(-Math.PI/2).translate(0,1.06,0));
  const stencil=new THREE.Mesh(mergeGeometries(marks),paint);
  stencil.name='painted-question-marks';
  root.add(stencil);
  for(const mark of marks)mark.dispose();
  return root;
}

// Preserve the rig's individual finishes in a single draw, including wood
// furniture, polished bolt faces and the black polymer of the magazine.
function tintPart(geo:THREE.BufferGeometry,tint:THREE.Color){
  const colors=new Float32Array(geo.attributes.position.count*3);
  for(let i=0;i<colors.length;i+=3)tint.toArray(colors,i);
  geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
  return geo;
}

export function displayWeapon(weapon:typeof WEAPONS[string],width=1.24){
  const rig=buildWeaponModel(weapon.model,weapon.id,false);
  rig.group.rotation.y=-Math.PI/2;
  rig.group.updateMatrixWorld();
  const parts:THREE.BufferGeometry[]=[];
  rig.group.traverseVisible(o=>{
    if(!(o instanceof THREE.Mesh))return;
    const geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
    const finish=o.material as THREE.MeshStandardMaterial;
    const color=finish.color.clone().multiplyScalar(1.35).addScalar(.022);
    parts.push(tintPart(geo.applyMatrix4(o.matrixWorld),color));
  });
  const geometry=mergeGeometries(parts).center();
  for(const part of parts)part.dispose();
  const size=geometry.boundingBox!.getSize(new THREE.Vector3());
  const gun=new THREE.Mesh(geometry,new THREE.MeshPhongMaterial({
    vertexColors:true,map:patina('gunmetal'),shininess:24,specular:0x383536
  }));
  gun.name='mounted-'+weapon.id;
  gun.scale.setScalar(Math.min(width/size.x,.72/size.y));
  return gun;
}

function buildWallBuy(station:StationDef): THREE.Group {
  const g=new THREE.Group();
  g.name='weapon-rack';
  const gun=displayWeapon(WEAPONS[station.weapon!],1.46);
  gun.position.set(0,1.37,.135);
  // Tight contact shadow baked onto the slats below the display lamp.
  const shadow=new THREE.Mesh(gun.geometry,new THREE.MeshBasicMaterial({color:0x211b13}));
  shadow.position.set(.016,1.322,-.006);
  shadow.scale.set(gun.scale.x,gun.scale.y,.012);
  g.add(shadow);
  gun.castShadow=gun.receiveShadow=true;
  g.add(gun);

  // Two bolted feet, folded angle posts and a slatted oak backboard.
  const wood:THREE.BufferGeometry[]=[],steel:THREE.BufferGeometry[]=[];
  function bar(parts:THREE.BufferGeometry[],color:number,x:number,y:number,z:number,w:number,h:number,d:number){
    const geo=sharedGeo.box.clone().scale(w,h,d).translate(x,y,z);
    parts.push(tintPart(geo,new THREE.Color(color)));
  }
  for(const side of [-1,1]){
    const x=side*.91;
    bar(steel,0x353b39,x,1.08,-.14,.098,2.16,.11);
    bar(steel,0x65645a,x,.045,0,.213,.09,.65);
    bar(steel,0x4a4e49,x,.179,-.084,.152,.183,.179);
    for(const z of [-.26,.26])bar(steel,0x85827a,x,.102,z,.062,.024,.062);
    for(const y of [.43,1.02,1.83,2.12])
      bar(steel,0x676961,x,y,-.075,.148,.069,.047);
  }
  for(const y of [.32,.85,1.76,2.09])bar(steel,0x383c36,0,y,-.14,1.8,.084,.099);
  for(let i=0;i<7;i++){
    const y=.823+i*.147;
    bar(wood,[0xdeac6d,0xc59562,0xd9a875][i%3],0,y,-.049,1.724,.138,.079);
    for(const side of [-1,1])bar(steel,0x343530,side*.798,y,-.004,.031,.031,.019);
  }
  // Sample the side profile so the two padded hooks meet the underside of
  // this specific stock and fore-end, even with a curved magazine or bipod.
  const vertices=gun.geometry.attributes.position;
  for(const x of [-.39,.36]){
    let bottom=Infinity;
    for(let i=0;i<vertices.count;i++){
      if(Math.abs(vertices.getX(i)*gun.scale.x-x)<.057)
        bottom=Math.min(bottom,vertices.getY(i)*gun.scale.y);
    }
    const y=gun.position.y+(Number.isFinite(bottom)?bottom:-.08);
    bar(steel,0x343531,x,y+.07,.014,.107,.226,.035);
    bar(steel,0xf4bd69,x,y-.023,.132,.068,.046,.247);
    bar(steel,0x949282,x,y+.039,.246,.074,.127,.049);
    for(const dy of [-.016,.156])bar(steel,0xd3ad6c,x,y+dy,.037,.028,.028,.017);
  }
  // Rolled edges around the riveted enamel price strip and a hooded work light.
  bar(steel,0x252c29,0,1.966,.003,1.78,.37,.099);
  bar(steel,0x444943,0,2.162,.072,1.93,.076,.39);
  for(const [parts,map] of [[wood,patina('walnut')],[steel,patina('gunmetal')]] as const){
    const frame=new THREE.Mesh(mergeGeometries(parts),new THREE.MeshLambertMaterial({
      map,vertexColors:true,emissive:parts===wood?0x674623:0x231f18
    }));
    frame.receiveShadow=frame.castShadow=true;
    g.add(frame);
    for(const geo of parts)geo.dispose();
  }
  addBox(g,new THREE.MeshBasicMaterial({color:0xffdd94}),0,2.124,.243,1.55,.031,.055);
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=104;
  const ctx=canvas.getContext('2d')!;
  ctx.fillStyle='#121914';ctx.fillRect(0,0,512,104);
  ctx.fillStyle='#ffd47c';ctx.fillRect(0,0,10,104);
  ctx.fillStyle='#7fbba0';ctx.font='bold 19px monospace';
  ctx.fillText('ARMORY  /  ISSUE WINDOW',24,22);
  for(let j=0;j<22;j++)ctx.fillRect(381+j*5,7,j%3?2:4,17);
  ctx.fillStyle='#ffd47c';ctx.font='bold 43px monospace';ctx.textAlign='center';
  ctx.fillText(WEAPONS[station.weapon!].name+' / '+station.cost,258,68,466);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  const label=new THREE.Mesh(new THREE.PlaneGeometry(1.78,.362),new THREE.MeshBasicMaterial({map}));
  label.position.set(0,1.966,.056);
  g.add(label);
  return g;
}

// Merge the boards and cartridges separately so an open crate costs three draws.
function buildAmmoCrate(){
  const root=new THREE.Group();
  root.name='ammo-crate';
  const boards:THREE.BufferGeometry[]=[];
  const rack:THREE.BufferGeometry[]=[];
  const box=new THREE.BoxGeometry();
  const shell=new THREE.CylinderGeometry(.032,.032,.228,10);
  const tip=new THREE.CylinderGeometry(.006,.026,.088,10);
  const rim=new THREE.CylinderGeometry(.036,.036,.018,10);
  function part(parts:THREE.BufferGeometry[],shape:THREE.BufferGeometry,tint:number,
    x:number,y:number,z:number,w=1,h=1,d=1){
    const geo=shape.clone().scale(w,h,d).translate(x,y,z);
    parts.push(tintPart(geo,new THREE.Color(tint)));
  }
  function batch(parts:THREE.BufferGeometry[],material:THREE.Material,name:string){
    const mesh=new THREE.Mesh(mergeGeometries(parts),material);
    mesh.name=name;
    mesh.castShadow=mesh.receiveShadow=true;
    root.add(mesh);
    for(const geo of parts)geo.dispose();
  }
  part(boards,box,0x573923,0,.06,0,1.2,.12,.76);
  for(const side of [-1,1]){
    for(let i=0;i<4;i++){
      const color=[0xc08a54,0xa87848,0xc59760,0xae7645][i];
      part(boards,box,color,0,.18+i*.122,side*.358,1.2,.118,.056);
      part(boards,box,color,side*.57,.18+i*.122,0,.06,.118,.66);
    }
    for(const end of [-1,1]){
      part(boards,box,0x895c38,end*.483,.359,side*.402,.105,.49,.043);
      for(const y of [.18,.54])part(boards,box,0x363530,end*.483,y,side*.426,.026,.026,.012);
      part(boards,box,0x58412c,side*.635,.46,end*.135,.072,.12,.056);
    }
    part(boards,box,0x443d32,side*.65,.472,0,.076,.057,.33);
  }
  // Recessed tray, timber divider and a black stencil on both long faces.
  part(boards,box,0x322319,0,.4,0,1.09,.055,.66);
  part(boards,box,0x996940,0,.51,0,.046,.22,.66);
  const stencil=['01110 10001 10001 01110','10001 11011 11011 10001',
    '11111 10101 10101 10001','10001 10001 10001 10001','10001 10001 10001 01110'];
  for(const face of [-1,1])stencil.forEach((line,row)=>{
    for(const match of line.matchAll(/1+/g)){
      const width=match[0].length;
      part(boards,box,0x241b12,face*(match.index!+width/2-11.5)*.032,
        .414-row*.032,face*.388,width*.032,.033,.006);
    }
  });
  batch(boards,new THREE.MeshLambertMaterial({vertexColors:true,map:patina('walnut')}),'ammo-wood');
  const brass=new THREE.MeshPhongMaterial({vertexColors:true,shininess:48,specular:0xe1bd75,emissive:0x301b08});
  for(const side of [-1,1]){
    for(let row=0;row<6;row++)for(let col=0;col<5;col++){
      const x=side*(.089+col*.095),z=(row-2.5)*.101;
      const base=.425+((row*3+col)%4)*.006;
      part(rack,shell,0xf5c15b,x,base+.114,z);
      part(rack,rim,0xffda81,x,base+.009,z);
      part(rack,tip,0xcf6735,x,base+.272,z);
    }
    batch(rack,brass,side<0?'ammo-left':'ammo-right');
    rack.length=0;
  }
  box.dispose();shell.dispose();tip.dispose();rim.dispose();
  return root;
}

export function buildStation(s: StationDef, parent: THREE.Object3D): THREE.Group {
  switch (s.type) {
    case 'perk': return buildPerkMachine(parent);
    case 'reforge': return buildReforge(parent);
    case 'crate': return buildMysteryCrate();
    case 'wallbuy': return buildWallBuy(s);
    case 'ammo': return buildAmmoCrate();
    default: return new THREE.Group();
  }
}

function buildProp(p: PropDef, parent: THREE.Object3D): { group: THREE.Group; hx: number; hz: number } | null {
  let group: THREE.Group | undefined;
  // Half-extents matching the actual mesh footprint (not a padded circle).
  let hx = 0.45;
  let hz = 0.45;
  switch (p.type) {
    case 'truck': group = buildTruck(parent,p.z < -12); hx = 1.1; hz = 2.7; break;
    case 'jeep': group = buildJeep(parent,p.z < -12); hx = 0.9; hz = 1.7; break;
    case 'sandbags': group = buildSandbags(parent); hx = 1.45; hz = 0.3; break;
    case 'crate': group = buildCrate(parent, false); hx = 0.45; hz = 0.45; break;
    case 'crate_stack': group = buildCrate(parent, true); hx = 1.35; hz = 0.55; break;
    case 'barrel': group = buildBarrel(parent); hx = 0.42; hz = 0.42; break;
    case 'bed': group = buildBed(parent); hx = 1.0; hz = 0.45; break;
    case 'locker': group = buildLocker(parent); hx = 0.3; hz = 0.25; break;
    case 'table': group = buildTable(parent); hx = 0.9; hz = 0.45; break;
    case 'tank': group = buildTank(parent); hx = 0.7; hz = 0.7; break;
    case 'terminal': group = buildTerminal(parent); hx = 0.4; hz = 0.2; break;
    case 'rack': group = buildRack(parent); hx = 1.2; hz = 0.25; break;
    case 'floodlight': group = buildFloodlight(parent); hx = 0.15; hz = 0.15; break;
    case 'tree': group = buildTree(parent); hx = 0.25; hz = 0.25; break;
    case 'debris': group = buildDebris(parent); hx = 1.2; hz = 1.2; break;
    case 'fence': group = buildFence(parent); hx = 4.5; hz = 0.1; break;
  }
  if (!group) return null;
  group.position.set(p.x, 0, p.z);
  group.rotation.y = p.rot ?? 0;
  parent.add(group);
  return { group, hx, hz };
}

export function buildBoards(scene:THREE.Scene,data:MapData,height=(_x:number,_z:number)=>0){
  const barricadeMeshes=new Map<string,THREE.Group>();
  const trim=new THREE.MeshLambertMaterial({color:0x242c2e});
  // Each board is a damage stage. Rotate the assembly so the grain and
  // stagger stay in the same local plane on both axes.
  const wood=[0,1,2].map(i=>new THREE.MeshLambertMaterial({map:TX.boardTexture(i)}));
  for(const b of data.barricades){
    const g=new THREE.Group();
    for(let i=0;i<5;i++){
      const plank=addBox(g,wood[i%3],0,.22+i*.25,(i%2)*.038,b.width+.24,.191,.125);
      if(i%2===0){
        const strap=addBox(plank,trim,0,0,0,.96,.36,1.11);
        strap.visible=false;
      }
      plank.rotation.z=[.06,-.07,.025,.085,-.045][i]*3.4/b.width;
    }
    g.rotation.y=b.axis==='z'?Math.PI/2:0;
    g.position.set(b.x,height(b.x,b.z),b.z);
    scene.add(g);
    barricadeMeshes.set(b.id, g);
  }

  return barricadeMeshes;
}

export function buildMap(scene: THREE.Scene, data: MapData = OUTPOST_13): BuiltMap {
  const flickerLights: FlickerLight[] = [];
  const doorMeshes = new Map<string, THREE.Group>();
  const barricadeMeshes = buildBoards(scene,data);
  const stationGroups = new Map<string, THREE.Group>();
  const propColliders: BuiltMap['propColliders'] = [];

  // Ground: asphalt base + courtyard slab
  const expansion = buildExpansion(scene);
  buildAftermath(scene,data);
  residue(scene,data,false);
  const court = new THREE.Mesh(new THREE.PlaneGeometry(25, 21), new THREE.MeshStandardMaterial({ roughness:0.68 }));
  court.name='Apron';
  court.rotation.x = -Math.PI / 2;
  court.position.set(0, 0.005, 0);
  court.receiveShadow = true;
  scene.add(court);

  // Interior floors
  // Surface geometry is in sectors.glb. Keep the structural roofs for rain and shadows.
  const roofs: BuiltMap['roofs'] = [
    ...(data.passages??[]).map(p=>p.bounds),
    ...links.map(({x,n,s}):[number,number,number,number]=>[x-1.8,n,x+1.8,s]),
    [18,-34,37,-13],[-14,-30,14,-12],[-38,-8,-16,8],
    [16,-8,38,8],[-14,12.5,14,30],[-34,14,-20,22],
  ];
  const ceiling = new THREE.MeshLambertMaterial({color: 0x495360});
  for(const [x1,z1,x2,z2] of roofs)
    addBox(scene,ceiling,(x1+x2)/2,3.68,(z1+z2)/2,x2-x1,.14,z2-z1);
  roofs.push([-39,-24,-18,-14.55]);

  // Walls
  const panels = new Map<string,THREE.Group>();
  const hazard = new THREE.MeshBasicMaterial({color:0xffb538});
  const sheeting = materialFor('metal');
  for (const w of data.walls) {
    if (!w.breach) continue;
    const panel = new THREE.Group();
    panel.position.set(w.x,0,w.z);
    addBox(panel,sheeting,0,w.h/2,0,w.w,w.h,w.d);
    for(const side of [-1,1]) {
      for(const tilt of [-1,1]) {
        const beam=addBox(panel,hazard,side*(w.w/2+0.025),w.h/2,0,0.05,2.65,0.12);
        beam.rotation.x=tilt*0.75;
      }
    }
    scene.add(panel);
    panels.set(w.breach,panel);
  }
  // One draw call per surface, including the stepped retaining walls.
  for (const kind of new Set(data.walls.map(w => w.mat))) {
    const walls = data.walls.filter(w => !w.breach && w.mat === kind);
    const wallMaterial=materialFor(kind);
    // Scale the horizontal UVs with wall length to avoid stretching a tile over 40 m.
    wallMaterial.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
        #include <uv_vertex>
        #ifdef USE_MAP
          float span=abs(normal.x)>.5?length(instanceMatrix[2].xyz):length(instanceMatrix[0].xyz);
          vMapUv.x*=max(1.,span/3.6);
        #endif
      `);
    };
    const batch = new THREE.InstancedMesh(sharedGeo.box, wallMaterial, walls.length);
    walls.forEach((w,i) => batch.setMatrixAt(i, new THREE.Matrix4()
      .makeScale(w.w,w.h,w.d).setPosition(w.x,(w.y ?? 0)+w.h/2,w.z)));
    batch.castShadow = batch.receiveShadow = true;
    scene.add(batch);
  }

  // Shutters retract into a fixed motor housing.
  const trim=new THREE.MeshLambertMaterial({color:0x242c2e});
  const stripe=new THREE.MeshLambertMaterial({color:0xe29a38});
  const shutter=new THREE.MeshStandardMaterial({map:patina('gunmetal'),color:0x87918d,metalness:.45,roughness:.61});
  for (const d of data.doors) {
    const g = new THREE.Group();
    const wide=d.w>d.d, span=Math.max(d.w,d.d);
    const frame=new THREE.Group();
    frame.position.set(d.x,0,d.z);
    frame.rotation.y=wide?0:Math.PI/2;
    scene.add(frame);
    frame.add(g);
    addBox(g,shutter,0,d.h/2,0,span,d.h,.57).name='door-slab';
    addBox(frame,trim,0,d.h+.12,0,span+.28,.32,.86);
    for(const side of [-1,1]){
      addBox(frame,trim,side*(span/2+.06),d.h/2,0,.14,d.h,.81);
      addBox(g,stripe,side*(span/2-.19),d.h/2,0,.115,d.h,.6);
      addBox(g,trim,0,1.16,side*.32,.83,.14,.1);
      addBox(g,hazard,0,1.18,side*.38,.62,.05,.035);
    }
    for(let y=.14;y<d.h;y+=.41)addBox(g,trim,0,y,0,span,.032,.62);
    // Merge repeated slats and rails in local space so the shutter stays animatable.
    for(const parent of [g,frame]){
      const bars=parent.children.filter((m):m is THREE.Mesh=>m instanceof THREE.Mesh && m.material===trim);
      const sections=bars.map(bar=>{
        bar.updateMatrix();
        parent.remove(bar);
        return bar.geometry.clone().applyMatrix4(bar.matrix);
      });
      const rails=new THREE.Mesh(mergeGeometries(sections),trim);
      rails.castShadow=rails.receiveShadow=true;
      parent.add(rails);
      for(const section of sections)section.dispose();
    }
    doorMeshes.set(d.id, g);
  }

  // Props
  for (const p of data.props) {
    const built = buildProp(p, scene);
    if(built) weatherProp(built.group,p.type);
    if (built) propColliders.push({
      x: p.x, z: p.z, hx: built.hx, hz: built.hz, rot: p.rot ?? 0,
      // The motor pool's sloped cab and canvas are batched in sectors.glb.
      top: p.z < -12 && p.type==='truck' ? 2.69 : p.z < -12 && p.type==='jeep' ? 2.02 :
        new THREE.Box3().setFromObject(built.group).max.y,
      wood: p.type==='crate'||p.type==='crate_stack',
      cover: ['crate','crate_stack','sandbags'].includes(p.type) ? built.group : undefined,
      barrel: p.type === 'barrel' ? built.group : undefined,
    });
  }

  // Stations
  for (const s of data.stations) {
    const group = buildStation(s, scene);
    group.position.set(s.x, 0, s.z);
    group.rotation.y = s.rot;
    scene.add(group);
    stationGroups.set(s.id, group);
    // Supply colliders are installed at their seeded positions by Game.
    if (s.type === 'ammo' || s.type === 'wallbuy' || s.type === 'crate') continue;
    const fp = s.type === 'reforge' ? { hx: 0.8, hz: 0.6 } : { hx: 0.5, hz: 0.3 };
    propColliders.push({ x: s.x, z: s.z, hx: fp.hx, hz: fp.hz, rot: s.rot });
  }

  // Lights
  for (const l of data.lights) {
    const light = new THREE.PointLight(l.color, l.intensity, l.range);
    light.position.set(l.x, l.y, l.z);
    scene.add(light);
    const lens = new THREE.MeshBasicMaterial({ color: l.color });
    const fixture=addBox(scene, lens, l.x, l.y + 0.12, l.z, 0.74, 0.09, 0.18);
    fixture.castShadow = false;
    if (l.y < 3.6) addBox(scene, ceiling, l.x, l.y + 0.29, l.z, 0.86, 0.27, 0.25);
    else {
      const pole = new THREE.Mesh(sharedGeo.cyl, ceiling);
      pole.scale.set(0.065, l.y + 0.12, 0.065);
      pole.position.set(l.x, pole.scale.y / 2, l.z);
      scene.add(pole);
    }
    light.userData.lens = lens;
    light.userData.floodlight = l.y >= 4.5;
    light.userData.baseColor = new THREE.Color(l.color);
    {
      flickerLights.push({fixture,
        light,
        phase: Math.random() * Math.PI * 2,
        speed: l.flicker ? 6 + Math.random() * 6 : 0,
        baseIntensity: l.intensity,
        min: l.flicker ? l.intensity * 0.25 : l.intensity,
      });
    }
  }

  // Landmarks: radio tower + water tower
  const towerMat = new THREE.MeshLambertMaterial({ color: 0x4a4a52 });
  const rt = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(sharedGeo.box, towerMat);
    seg.position.set(0, 1 + i * 2.4, 0);
    seg.scale.set(0.5 - i * 0.06, 2.4, 0.5 - i * 0.06);
    rt.add(seg);
  }
  const beacon = new THREE.Mesh(sharedGeo.sphere, new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2222, emissiveIntensity: 1.5 }));
  beacon.position.set(0, 15.5, 0);
  beacon.scale.setScalar(0.35);
  beacon.name = 'beacon';
  rt.add(beacon);
  rt.position.set(40, 0, -32);
  scene.add(rt);

  const wt = new THREE.Group();
  const tank = new THREE.Mesh(sharedGeo.cyl, towerMat);
  tank.position.y = 6;
  tank.scale.set(3, 2.5, 3);
  wt.add(tank);
  for (let i = 0; i < 4; i++) {
    const leg = new THREE.Mesh(sharedGeo.box, towerMat);
    const a = (i / 4) * Math.PI * 2;
    leg.position.set(Math.cos(a) * 2.2, 2.4, Math.sin(a) * 2.2);
    leg.scale.set(0.3, 4.8, 0.3);
    wt.add(leg);
  }
  wt.position.set(-40, 0, 32);
  scene.add(wt);

  // Sky/fog
  scene.background = new THREE.Color(0x0a0d12);
  scene.fog = new THREE.FogExp2(0x0a0d12, 0.022);

  return { scene, panels, expansion, roofs, flickerLights, doorMeshes, barricadeMeshes, stationGroups, propColliders };
}

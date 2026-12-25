import * as THREE from 'three';
import { lanes, ramp } from './Elevation';
import * as TX from './Textures';

function sign(scene: THREE.Scene, text: string, x: number, y: number, z: number, yaw = 0, color = '#ffbd57') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#101b21';
  ctx.fillRect(0,0,512,96);
  ctx.fillStyle = color;
  ctx.fillRect(0,0,12,96);
  ctx.font = 'bold 50px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(text,260,66,465);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(3.2,0.6), new THREE.MeshBasicMaterial({map}));
  board.position.set(x,y,z);
  board.rotation.y = yaw;
  scene.add(board);
}

export function buildExpansion(scene: THREE.Scene) {
  const asphalt = new THREE.MeshLambertMaterial({map: TX.asphaltTexture()});
  const steel = new THREE.MeshLambertMaterial({map: TX.metalPanelTexture()});
  const gold = new THREE.MeshBasicMaterial({color: 0xdba338});
  const status = new THREE.MeshBasicMaterial({color: 0xff4828});
  const cube = new THREE.BoxGeometry();
  function box(mat: THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number) {
    const mesh = new THREE.Mesh(cube,mat);
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,d);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }
  // Preserve continuous asphalt UVs across the two cutouts.
  for (const [left,right,north,south] of [[-80,80,-80,33],[-80,80,37,80],[-80,-35,33,37],[-3,3,33,37],[35,80,33,37]]) {
    const geo = new THREE.PlaneGeometry(right-left,south-north);
    const uv = geo.attributes.uv;
    for (let i=0; i<uv.count; i++)
      uv.setXY(i,(80+left+uv.getX(i)*(right-left))/160,(80-south+uv.getY(i)*(south-north))/160);
    const ground = new THREE.Mesh(geo,asphalt);
    ground.rotation.x = -Math.PI/2;
    ground.position.set((left+right)/2,-0.01,(north+south)/2);
    ground.receiveShadow = true;
    scene.add(ground);
  }
  const lamps: THREE.PointLight[] = [];
  for (const l of lanes) {
    const mid = (l.left+l.right)/2;
    const z = (l.north+l.south)/2;
    const width = l.right-l.left-2*ramp;
    const depth = l.south-l.north;
    box(steel,mid,l.height-0.08,z,width,0.16,depth);
    for (const side of [-1,1]) {
      const x = mid+side*(width+ramp)/2;
      const angle = Math.atan2(-side*l.height,ramp);
      const len = Math.hypot(ramp,l.height);
      const slope = box(steel,x,l.height/2-0.085,z,len,0.15,depth);
      slope.rotation.z = angle;
      for (const edge of [-1,1])
        box(gold,x,l.height/2+0.012,z+edge*(depth/2-0.5),len,0.022,0.1).rotation.z = angle;
    }
    if (l.height < 0) {
      box(steel,mid,0.02,z,width,0.28,depth).castShadow = true;
      for (const side of [-1,1]) {
        box(steel,mid,-0.55,z+side*1.52,width,0.26,0.29);
        box(status,mid,-0.95,z+side*1.68,width,0.055,0.08);
        sign(scene,mid>0?'RESEARCH  /  B1':'MAINTENANCE',mid+side*(width/2+0.03),0.43,z,side*Math.PI/2);
      }
      const lamp = new THREE.PointLight(0xff612c, 12, 12);
      lamp.position.set(mid,-0.6,z);
      scene.add(lamp);
      lamps.push(lamp);
    } else {
      for (let i=-1; i<=1; i++) {
        box(steel,mid+i*2.55,1.55,l.south+0.32,2.3,3.1,0.06);
        box(gold,mid+i*2.55,3.15,l.south+0.36,2.3,0.08,0.06);
      }
      sign(scene,l.name.toUpperCase(),mid,3.94,l.south+0.34);
    }
  }
  for (const x of [-38,-32,-26,-20]) box(gold,x,0.006,-20,0.095,0.012,9);
  const red = new THREE.MeshBasicMaterial({color:0xef5141});
  for (const [w,h] of [[1.8,0.52],[0.52,1.8]]) box(red,32,2,-12.65,w,h,0.05);
  sign(scene,'FIELD HOSPITAL',22,2.4,-12.67,0,'#93ffe2');
  sign(scene,'MOTOR POOL',-21,2.5,-12.67);
  sign(scene,'M4   /   1500',-38.6,2.35,-18,Math.PI/2);
  sign(scene,'TRIAGE',36.65,2.45,-20,-Math.PI/2,'#93ffe2');
  sign(scene,'GENERATOR',-4,2.4,12.16,Math.PI);
  sign(scene,'<  POWER',-5,2.25,29.65,Math.PI);
  sign(scene,'MAIN BREAKER',-24.5,2.55,14.34);
  box(status,-24.5,1.58,15.13,2.4,0.24,0.08);
  for (const x of [-25.4,-24.8,-24.2,-23.6]) box(steel,x,1.08,15.2,0.24,0.45,0.18);
  sign(scene,'BARRACKS',-4,2.5,-9.66);
  sign(scene,'LAB  /  MED',12.16,2.45,-4,-Math.PI/2);
  sign(scene,'MED  >',30.4,2.45,-7.65);
  sign(scene,'ARMORY',-12.16,2.45,-4,Math.PI/2);
  // Flush-mounted containment panels keep the narrow service route walkable.
  const cyan=new THREE.MeshBasicMaterial({color:0x69efd9});
  for (const x of [14,19,24]) {
    box(steel,x,-2,33.04,3.4,2.7,0.12);
    for (const side of [-1,1]) box(cyan,x+side*1.54,-2,33.12,0.055,2.4,0.04);
    sign(scene,x===24?'000  /  VACANT':'BIO  /  SEALED',x,-1.75,33.13,0,x===24?'#ff7357':'#69efd9');
  }
  sign(scene,'B1  /  RESEARCH',19,-1.8,36.92,Math.PI);
  // Radio aerial on the hospital exterior, visible from the north approach.
  box(steel,37.12,5,-31,0.23,10,0.23);
  for (const y of [6,7,8]) box(steel,37.12,y,-31,0.1,0.1,2.5);
  box(red,37.12,10,-31,0.28,0.32,0.28);
  sign(scene,'COMMS',37.34,2,-31,Math.PI/2);
  return {status,lamps};
}

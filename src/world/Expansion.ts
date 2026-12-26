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
  for (const [w,h] of [[1.8,0.52],[0.52,1.8]]) box(red,32,2,-12.5,w,h,0.05);
  sign(scene,'FIELD HOSPITAL',22,2.4,-12.53,0,'#93ffe2');
  sign(scene,'MOTOR POOL',-21,2.5,-12.37);
  sign(scene,'TRIAGE',36.48,2.45,-20,-Math.PI/2,'#93ffe2');
  sign(scene,'GENERATOR',-4,2.4,12.02,Math.PI);
  sign(scene,'<  POWER',-5,2.25,29.36,Math.PI);
  sign(scene,'MAIN BREAKER',-24.5,2.55,15.18);
  box(status,-24.5,1.58,15.13,2.4,0.24,0.08);
  for (const x of [-25.4,-24.8,-24.2,-23.6]) box(steel,x,1.08,15.2,0.24,0.45,0.18);
  sign(scene,'BARRACKS',-4,2.5,-9.3);
  sign(scene,'13   /   AIR MED',4,2.5,-9.3,0,'#b5ded2');
  sign(scene,'POWER  /  04',-4,2.5,9.3,Math.PI);
  sign(scene,'LAB  /  MED',11.8,2.45,-4,-Math.PI/2);
  sign(scene,'MED  >',30.4,2.45,-7.49);
  sign(scene,'ARMORY',-11.8,2.45,-4,Math.PI/2);
  for(const x of [14,19,24])
    sign(scene,x===24?'000  /  VACANT':'BIO  /  SEALED',x,-.74,33.69,0,x===24?'#ff7357':'#69efd9');
  sign(scene,'B1  /  RESEARCH',19,-1.8,36.54,Math.PI);
  sign(scene,'WEST  /  RELAY',-19,-.77,33.69,0,'#ffae56');
  sign(scene,'ISSUE  /  03',-33.9,2.99,-7.45);
  sign(scene,'ADMISSIONS',21,2.78,-13.53,Math.PI,'#85ffd9');
  sign(scene,'SPECIMEN  000',34,2.79,-7.55,0,'#99f2ff');
  sign(scene,'BUNK  /  A',-3.8,2.82,-20.39);
  sign(scene,'BUNK  /  B',3.8,2.82,-21.59,Math.PI);
  sign(scene,'SECTOR  CONTROL',6,3.14,29.31,Math.PI);
  // Two-sided signs are visible before the turn, above the combat sightline.
  for(const [text,x,z,yaw] of [
    ['B1  /  TUNNELS',0,29.36,Math.PI],['RELAY  ←   →  ISOLATION',0,36.58,Math.PI],
    ['WATERWORKS',-33.47,18,Math.PI/2],['GENERATOR  →',-37,17.04,0],
    ['AIR MED  /  RAMP',14.46,23,Math.PI/2],['←  AIR MED',28,15.58,Math.PI],
    ['DISPATCH',28,7.56,Math.PI],['MOTOR POOL',-29,-7.52,0],
    ['WEST  /  GARAGE',-16,-33.56,0],['RADIO  /  13',36.53,-31,-Math.PI/2],
    ['MEDICAL',27,-7.5,0],['LAB TRANSFER',27,-13.5,Math.PI]
  ] as const)sign(scene,text,x,2.85,z,yaw);
  // Radio aerial on the hospital exterior, visible from the north approach.
  box(steel,37.12,6.8,-31,0.23,6.4,0.23);
  for (const y of [6,7,8]) box(steel,37.12,y,-31,0.1,0.1,2.5);
  box(red,37.12,10,-31,0.28,0.32,0.28);
  sign(scene,'COMMS',37.49,2.91,-31,Math.PI/2);
  // Inset route studs and reflective striping share a single draw call.
  const marks=new THREE.InstancedMesh(cube,new THREE.MeshBasicMaterial(),128);
  const stamp=new THREE.Object3D();
  let count=0;
  const mark=(x:number,y:number,z:number,w:number,d:number,angle:number,color:number)=>{
    stamp.position.set(x,y,z);
    stamp.rotation.y=angle;
    stamp.scale.set(w,0.018,d);
    stamp.updateMatrix();
    marks.setMatrixAt(count,stamp.matrix);
    marks.setColorAt(count++,new THREE.Color(color));
  };
  for(const side of [-1,1]){
    for(let i=0;i<=8;i++) mark(25+i,3.53,23.5+3*side,0.28,0.14,0,0x83ffe2);
    for(let i=0;i<9;i++) mark(10+i*2,-3.47,35+side*1.18,0.64,0.08,0,0x57d9c4);
    for(let i=0;i<6;i++) mark(27+side*0.25,0.018,-9-i*1.4,0.68,0.1,side*-0.55,0x80dfca);
  }
  marks.count=count;
  scene.add(marks);
  sign(scene,'EVAC   /   ROOF',29,2.4,27.4,0,'#89ffe1');
  sign(scene,'WARD  02',26,2.55,-33.48,0,'#a9ffed');
  sign(scene,'NO RETURN',-17,2.35,16.97,0,'#ff8356');
  const beacon = new THREE.PointLight(0x60ffcc,0,9);
  beacon.position.set(29,5.1,23.5);
  scene.add(beacon);
  return {status,lamps,beacon};
}

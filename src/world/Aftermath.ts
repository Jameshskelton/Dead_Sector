import * as THREE from 'three';
import type {MapData} from './MapData';

// Permanent scenery is flush to existing cover or outside the playable fence.
export function buildAftermath(scene:THREE.Scene,data:MapData){
  let seed=1842;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const block=new THREE.BoxGeometry();
  const paint=new THREE.InstancedMesh(block,new THREE.MeshLambertMaterial(),1800);
  const hot=new THREE.InstancedMesh(block,new THREE.MeshBasicMaterial(),256);
  paint.count=hot.count=0;
  const pose=new THREE.Object3D();
  function stamp(x:number,y:number,z:number,w:number,h:number,d:number,color:number,angle=0,lit=false,roll=0){
    pose.position.set(x,y,z);
    pose.scale.set(w,h,d);
    pose.rotation.set(0,angle,roll);
    pose.updateMatrix();
    const batch=lit?hot:paint;
    batch.setMatrixAt(batch.count,pose.matrix);
    batch.setColorAt(batch.count++,new THREE.Color(color));
  }
  // Sodium windows, ventilation stacks and service towers beyond the perimeter.
  for(let i=0;i<48;i++){
    const a=i*Math.PI/24;
    const x=Math.sin(a)*69,z=Math.cos(a)*61;
    const height=6+random()*13;
    stamp(x,height/2,z,7,height,7,0x272c2d,a);
    stamp(x,height,z,7.3,.38,7.3,0x161d20,a);
    for(let j=-2;j<=2;j++){
      if(random()<.4) continue;
      stamp(x+j*Math.cos(a)-3.54*Math.sin(a),height-2,z-j*Math.sin(a)-3.54*Math.cos(a),
        .64,.76,.08,random()>.5?0xd87833:0x769898,a,true);
    }
    if(i%4===0){
      stamp(x,height+4,z,1,9,1,0x4f3730);
      stamp(x,height+8.6,z,.5,.35,.5,0xff4220,0,true);
    }
  }
  for(const x of [-41,41]) for(const z of [-36,36]){
    for(const side of [-1,1]){
      for(const end of [-1,1]) stamp(x+side*1.55,4,z+end*1.55,.24,8,.24,0x393e39);
      stamp(x,4,z+side*1.55,.17,7.6,.17,0x3d433b,0,false,side*.42);
    }
    stamp(x,8,z,4.8,.35,4.8,0x373931);
    stamp(x,9,z,3.8,1.9,3.8,0x4a4740);
    stamp(x,9.7,z,3.85,.72,3.85,0xcb6428,0,true);
    stamp(x,10.35,z,4.6,.48,4.6,0x1d211e);
    for(let i=-1;i<=1;i++) stamp(x+i,9.76,z,.09,1,3.93,0x25251e);
  }
  // Chipped zone stripes, damp skirting and exposed conduits on both wall faces.
  for(const wall of data.walls){
    const {x,z,w,d,h}=wall;
    const len=Math.max(w,d);
    if(wall.breach || h<3 || len<2.5 || wall.y) continue;
    const stripe=x>16&&z<0?0x47827e:z>11?0xb88236:z<-10?0x77473a:0x67684b;
    for(const side of [-1,1]){
      const layer=(y:number,t:number,c:number,out:number)=>
        stamp(x+(d>w?side*out:0),y,z+(w>d?side*out:0),w>d?len:.026,t,d>w?len:.026,c);
      layer(.16,.32,0x252722,.304);
      layer(1.15,.21,stripe,.306);
      layer(1.34,.042,0xc8ba93,.307);
      layer(h-.46,.075,0x332e27,.34);
    }
  }
  // Records and a broken trail from triage to the isolation ward.
  for(const [x,z] of [[24,-18],[25,-25],[-5,-21],[3,4],[26,1],[-29,3]]){
    for(let i=0;i<11;i++) stamp(x+random()*3-1.5,.025+i*.0005,z+random()*2-1,.21,.005,.29,
      i%3?0xa6a08a:0x716c54,random()*6);
    for(let i=0;i<22;i++) stamp(x+.4*random()+Math.sin(i*.27),.033,z-i*.115,.04+random()*.21,.006,
      .06+random()*.37,i%2?0x501d16:0x351712,random());
  }
  // Overhead service racks leave the corridors free.
  for(const x of [-26,26]) for(let j=0;j<4;j++)
    stamp(x,3.27,-1.5+j*.23,18,.125,.13,j===1?0x884329:0x343d3c);
  paint.receiveShadow=true;
  paint.name='Outpost / static detail';
  hot.name='Outpost / skyline lights';
  scene.add(paint,hot);
}

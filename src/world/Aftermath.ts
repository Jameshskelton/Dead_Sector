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
  // A single low-sided branch mesh breaks up the industrial skyline.
  const wood=new THREE.InstancedMesh(new THREE.CylinderGeometry(.27,.5,1,5,1,true),
    new THREE.MeshLambertMaterial({color:0x433c34}),32*31);
  const up=new THREE.Vector3(0,1,0);
  wood.count=0;
  function branch(start:THREE.Vector3,direction:THREE.Vector3,width:number,level:number){
    pose.position.copy(start).addScaledVector(direction,.5);
    pose.scale.set(width,direction.length(),width);
    pose.quaternion.setFromUnitVectors(up,direction.clone().normalize());
    pose.updateMatrix();wood.setMatrixAt(wood.count++,pose.matrix);
    if(!level)return;
    const end=start.clone().add(direction);
    const a=random()*Math.PI*2;
    for(const s of [-1,1]){
      const v=direction.clone().multiplyScalar(.6);
      v.x+=Math.cos(a)*s*level*.48;
      v.z+=Math.sin(a)*s*level*.48;
      v.y*=.71+random()*.66;
      branch(end,v,width*.62,level-1);
    }
  }
  for(let i=0;i<32;i++){
    const t=i/8*Math.PI/2;
    const r=1/Math.max(Math.abs(Math.cos(t)),Math.abs(Math.sin(t)));
    branch(new THREE.Vector3(52*r*Math.cos(t),-.3,44*r*Math.sin(t)),
      new THREE.Vector3(random()-.5,3.6+random()*3,random()-.5),.46+random()*.35,4);
  }
  wood.name='Outpost / bare trees';
  scene.add(wood);
  // Windblown deposits collect against the four courtyard wings, with
  // scattered shale and curled leaves trailing toward the impact site.
  const litter=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.5,0),new THREE.MeshLambertMaterial(),720);
  litter.name='Outpost / storm litter';
  litter.receiveShadow=true;
  for(let i=0;i<litter.count;i++){
    const t=i%4,side=t<2?-1:1,along=(random()*2-1);
    const depth=.33+random()**4*3.9;
    let x=t%2?side*(12.2-depth):along*11.8;
    let z=t%2?along*9.15:side*(9.7-depth);
    if(i%7===0){x=4.8+(random()-.5)*6;z=-5.1+(random()-.5)*3.6;}
    const stone=i%5===0,r=.046+random()*.17;
    pose.position.set(x,.017,z);
    pose.rotation.set(random()*.15,random()*6.28,.16*random());
    pose.scale.set(r,stone?r*.47:.021,r*(stone?.78:.46));pose.updateMatrix();
    litter.setMatrixAt(i,pose.matrix);
    litter.setColorAt(i,new THREE.Color(stone?0x69655a:[0x745233,0x4f442e,0x9d793d,0x503825][i%4]));
  }
  scene.add(litter);
  paint.receiveShadow=true;
  paint.name='Outpost / static detail';
  hot.name='Outpost / skyline lights';
  scene.add(paint,hot);
}

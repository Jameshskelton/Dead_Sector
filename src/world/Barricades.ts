import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {MapData} from './MapData';
import {boardTexture} from './Textures';

// Profile the two halves separately so a torn board has a real opening from either side.
function timber(length:number,h:number,stage:number){
  const pieces:THREE.BufferGeometry[]=[];
  for(const side of [-1,1]){
    const edge=length/2;
    const shape=new THREE.Shape();
    shape.moveTo(edge,-h);
    shape.lineTo(edge-.018,h*.72);
    shape.lineTo(edge-.065,h);
    shape.lineTo(.44,h*.94);
    if(stage===0){shape.lineTo(0,h);shape.lineTo(0,-h);}
    else {
      const gap=stage===1?0:.38;
      shape.lineTo(gap+.26,h);
      shape.lineTo(gap+.05,h*.62);
      shape.lineTo(gap+.39,h*.55);
      shape.lineTo(gap+.12,h*.32);
      shape.lineTo(gap,h*.22);
      shape.lineTo(gap+.23,h*.04);
      shape.lineTo(gap+.025,-h*.12);
    }
    if(stage)shape.lineTo(stage===2 ? .54 : .015,-h);
    shape.lineTo(edge*.73,-h*.94);
    const part=new THREE.ExtrudeGeometry(shape,{depth:.074,bevelEnabled:false});
    part.translate(0,0,-.037);
    if(side<0)part.rotateZ(Math.PI);
    const pos=part.attributes.position,uv=part.attributes.uv;
    const colors=[];
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i);
      uv.setXY(i,x/length+.5,y/(2*h)+.5);
      const cut=stage && Math.abs(x)<.8 && Math.abs(part.attributes.normal.getZ(i))<.5;
      if(cut)colors.push(1.75,1.65,1.38);
      else colors.push(1,1,1);
    }
    part.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    pieces.push(part);
  }
  return mergeGeometries(pieces);
}

function fasteners(span:number,h:number){
  const parts:THREE.BufferGeometry[]=[];
  for(const side of [-1,1])for(const row of [-1,1]){
    const x=side*(span/2+.115)+row*.037,y=row*h*.55;
    for(const [radius,depth,color] of [[.048,.077,0x472615],[.032,.094,0x737273],[.023,.099,0xd1c9b4]]){
      const head=new THREE.CylinderGeometry(radius,radius,depth,8).rotateX(Math.PI/2).translate(x,y,0);
      const tint=new THREE.Color(color);
      const colors=[];
      for(let i=0;i<head.attributes.position.count;i++)colors.push(tint.r,tint.g,tint.b);
      head.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
      parts.push(head);
    }
  }
  return mergeGeometries(parts);
}

export function buildBoards(scene:THREE.Scene,data:MapData,height=(_x:number,_z:number)=>0){
  const roots=new Map<string,THREE.Group>();
  const wood=[0,1,2].map(i=>new THREE.MeshLambertMaterial({map:boardTexture(i),vertexColors:true}));
  const metal=new THREE.MeshPhongMaterial({vertexColors:true,shininess:21});
  const iron=new THREE.MeshLambertMaterial({color:0x474849});
  const cache=new Map<number,THREE.Group>();
  for(const b of data.barricades){
    let root=cache.get(b.width);
    if(root)root=root.clone();
    else {
      root=new THREE.Group();
      // First to fail is the middle rail, followed by the two cross braces.
      const layout=[[.65,.09,0],[2.08,-.15,0],[1.36,1.32,.079],[1.36,-1.32,.158],[1.34,.19,0]];
      for(const [i,[y,rise,z]] of layout.entries()){
        const plank=new THREE.Group();
        const span=Math.hypot(b.width,rise),h=i===2||i===3 ? .119 : .153;
        plank.position.set(0,y,z);
        plank.rotation.z=Math.atan2(rise,b.width);
        for(let stage=0;stage<3;stage++){
          const rail=new THREE.Mesh(timber(span+.55,h,stage),wood[i%3]);
          rail.visible=stage===0;
          plank.add(rail);
        }
        plank.add(new THREE.Mesh(fasteners(span,h),metal));
        const straps=new THREE.Group();
        for(const sign of [-1,1]){
          const band=new THREE.Mesh(new THREE.BoxGeometry(.115,2*h+.022,.09),iron);
          band.position.x=sign*(span/2-.34);
          straps.add(band);
        }
        straps.visible=false;
        plank.add(straps);
        root.add(plank);
      }
      cache.set(b.width,root);
    }
    root.rotation.y=b.axis==='z'?Math.PI/2:0;
    root.position.set(b.x,height(b.x,b.z),b.z);
    // Recess the nailers behind the rails, clear of the passage after a breach.
    root.updateMatrix();
    for(const side of [-1,1]){
      const jamb=new THREE.Mesh(new THREE.BoxGeometry(.24,2.22,.26),iron);
      jamb.position.set(side*(b.width/2+.12),1.55,-.17);
      jamb.applyMatrix4(root.matrix);
      scene.add(jamb);
    }
    scene.add(root);
    roots.set(b.id,root);
  }
  return roots;
}

export function setBoardDamage(root:THREE.Group,count:number,health:number,reinforced:boolean){
  root.children.forEach((plank,i)=>{
    plank.visible=i<count;
    const wear=i===count-1?count-health:0;
    const stage=wear>.55?2:wear>0?1:0;
    const [whole,cracked,split,,straps]=plank.children;
    whole.visible=stage===0;
    cracked.visible=stage===1;
    split.visible=stage===2;
    straps.visible=reinforced;
  });
}

import * as T from 'three';
import {randomStream} from '../core/SeededRandom';
import type {MapData} from './MapData';
import {floorAt,mercyX} from './Elevation';

// One sheet of contact dirt, prints and paper. All marks are world-anchored,
// separate from live hit effects and from the random streams used by the game.
function sheet(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  const c=canvas.getContext('2d')!,rnd=randomStream(1813);
  function cell(i:number,draw:()=>void){
    c.save();c.translate(i%4*256,Math.floor(i/4)*256);
    c.beginPath();c.rect(3,3,250,250);c.clip();draw();c.restore();
  }
  function dab(x:number,y:number,w:number,h:number,color:string,angle=0){
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,angle,0,Math.PI*2);c.fill();
  }
  for(let i=0;i<3;i++)cell(i,()=>{
    // Flaking plaster, moss and vertical water damage.
    for(let j=0;j<95;j++){
      const x=128+(rnd()-.5)*201,y=rnd()*64;
      const len=(200-y)*rnd()*(1-Math.abs(x-128)/140);
      dab(x,y+len*.5,1+rnd()*11,len*.68,'#281f1716');
      c.fillStyle=i===1?'#512e1899':'#21251c76';
      for(let k=0;k<len;k++)if(rnd()>.31)c.fillRect(x+rnd()*3,y+k,1+rnd()*3,2);
    }
    for(let k=0;k<780;k++){
      const x=128+(rnd()-.5)*207,y=rnd()**2*112;
      dab(x,y,rnd()*6,rnd()*3,k%5?'#1c1a1538':'#d4c6a644');
    }
  });
  cell(3,()=>{
    for(let j=0;j<8;j++){
      let x=124,y=138;
      for(let k=0;k<80;k++){
        x+=Math.cos(j*2.44)*1.36+rnd()*4-2;y+=Math.sin(j*2.44)*1.42+rnd()*4-2;
        c.fillStyle='#d6d1bb88';c.fillRect(x+2,y+1,2,2);
        c.fillStyle='#131418bc';c.fillRect(x,y,3,3);
      }
    }
  });
  cell(4,()=>{
    for(let i=0;i<44;i++)dab(128,128,122-i*2.6,121-i*2.55,'#0a090811');
  });
  cell(5,()=>{
    for(let i=0;i<1200;i++){
      const t=rnd()*6.28,r=rnd()**2*105;
      dab(128+r*Math.cos(t),128+r*Math.sin(t),rnd()*6,rnd()*3,i%4?'#40191188':'#23120ebd',t);
    }
  });
  cell(6,()=>{
    for(let i=0;i<15;i++)for(const s of [-1,1]){
      if(i===9||i===10)continue;
      const w=21+10*Math.sin(i*.37);
      dab(128+s*w,23+i*15,w,6,'#421f16b8',s*.22);
    }
  });
  cell(7,()=>{
    for(let j=0;j<12;j++){
      c.fillStyle='#35191762';
      c.fillRect(28+rnd()*178,20+rnd()*80,2+rnd()*11,40+rnd()*110);
    }
  });
  const headers=['ISOLATION','STAFF ONLY','MISSING','18 : 42','WARD  C','NO ENTRY','03 : 17','TRANSFER'];
  headers.forEach((title,i)=>cell(8+i,()=>{
    c.fillStyle='#171813a1';c.fillRect(34,16,196,231);
    c.fillStyle=i%2?'#bcb69d':'#cec8ac';c.fillRect(29,11,196,231);
    c.fillStyle=i%3?'#623029':'#29393b';c.fillRect(37,20,180,36);
    c.font='bold 23px monospace';c.textAlign='center';c.fillStyle='#ebe1bb';c.fillText(title,127,46,173);
    c.fillStyle='#686352';
    for(let j=0;j<18;j++)c.fillRect(43,66+j*9,95+rnd()*74,j%5?2:4);
    if(i===2||i===7){
      c.fillStyle='#33322b';c.fillRect(67,61,126,115);
      dab(129,109,27,37,'#8e8771');dab(129,163,52,17,'#8e8771');
      dab(129,96,30,19,'#403a31');
      for(const s of [-1,1])dab(129+s*12,116,7,3,'#292720');
    }
    for(let k=0;k<350;k++)dab(30+rnd()*193,12+rnd()*228,rnd()*5,rnd()*3,'#4c311629');
    c.fillStyle='#c2aa73b8';c.fillRect(88,6,81,18);
    c.fillStyle='#90392399';c.font='bold 18px monospace';c.rotate(-.15);c.fillText(i%2?'RECALLED':'VOID',123,219);
  }));
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.magFilter=T.NearestFilter;
  return map;
}

export function residue(scene:T.Scene,data:MapData,ward:boolean){
  const random=randomStream(ward?317:1842);
  const positions:number[]=[],uv:number[]=[],normal:number[]=[];
  const p=new T.Vector3(),q=new T.Quaternion(),e=new T.Euler();
  function mark(id:number,x:number,y:number,z:number,w:number,h:number,yaw:number,flat=false,roll=0){
    q.setFromEuler(e.set(flat?-Math.PI/2:0,yaw,roll,'YXZ'));
    const n=p.set(0,0,1).applyQuaternion(q);
    for(let k=0;k<6;k++)normal.push(n.x,n.y,n.z);
    for(const j of [0,1,3,0,3,2]){
      const u=j%2,v=j>>1;
      p.set((u-.5)*w,(v-.5)*h,0).applyQuaternion(q);
      positions.push(x+p.x,y+p.y,z+p.z);
      uv.push((id%4+.012+u*.976)/4,1-(Math.floor(id/4)+.988-v*.976)/4);
    }
  }
  for(const wall of data.walls){
    const {x,z,w,d,h}=wall,len=Math.max(w,d);
    if(wall.breach||h<3||len<3.2||Math.min(w,d)>1)continue;
    const along=w>d,base=wall.y??0;
    for(const s of [-1,1])for(let j=0;j<Math.floor(len/3);j++){
      const a=(j+.5)*3-len/2,offset=s*(Math.min(w,d)/2+(ward?.018:.048));
      const px=x+(along?a:offset),pz=z+(along?offset:a),yaw=along?s<0?Math.PI:0:s*Math.PI/2;
      const layer=(id:number,y:number,width:number,height:number,r=0)=>mark(id,px,y,pz,width,height,yaw,false,r);
      for(let f=0;f<Math.max(1,Math.floor(h/4));f++){
        const y=base+f*4;
        layer(j%3,y+Math.min(3.43,h-.24)-1.03,1+random()*2,2.04);
        if(random()<.42)layer(3,y+1.37,1.55,2.21);
        else if(random()<.3)layer(8+Math.floor(random()*8),y+1.76,.64,.75,random()*.16-.08);
        // Feather grime where the baseboard meets the floor.
        if(Math.abs(floorAt(px,pz)-y)<.02)mark(4,px,y+.024,pz,3,1.32,yaw,true);
      }
    }
  }
  const origin=ward?mercyX:0;
  // Boot tracks stop abruptly at the crash and at the upstairs operating room.
  const paths=ward?[[0,37,0,30,0],[-5,14,-5,3,4],[1,-9,6,-17,8]]:
    [[-1,6,4,-4,0],[23,-15,27,-24,0],[-25,6,-29,-4,0],[1,14,-2,24,0],[20,4,32,3,0]];
  for(const [x,z,tx,tz,y] of paths){
    const yaw=Math.atan2(x-tx,z-tz),steps=Math.ceil(Math.hypot(tx-x,tz-z)/.55);
    for(let i=0;i<steps;i++){
      const offset=i%2?.119:-.119;
      mark(6,origin+x+(tx-x)*i/steps+Math.cos(yaw)*offset,y+.029,z+(tz-z)*i/steps-Math.sin(yaw)*offset,.25,.31,yaw+offset,true);
    }
    mark(5,origin+tx,y+.026,tz,1.15,1.92,yaw,true);
    mark(7,origin+tx,y+.027,tz,1.3,3.25,yaw,true);
    for(let i=0;i<13;i++)mark(8+i%8,origin+tx+random()*3-1.5,y+.036+i*.0004,tz+random()*2-1,.28,.33,random()*6,true);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const mesh=new T.Mesh(geo,new T.MeshLambertMaterial({map:sheet(),transparent:true,depthWrite:false,alphaTest:.028}));
  mesh.name='Quarantine / surface history';
  mesh.receiveShadow=true;
  scene.add(mesh);
}

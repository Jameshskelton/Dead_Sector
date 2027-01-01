import {buildGenerator} from './AtomicGenerator';
import {residue} from './Residue';
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {randomStream} from '../core/SeededRandom';
import {buildBoards,buildStation,type BuiltMap} from './MapBuilder';
import {mercyX as X,floorAt} from './Elevation';
import {serviceGates,lifts,purge,sprinkler,mercy,mercyTasks,mercyMed,mercyPower,mercyPad,wings,levels,landings,rises} from './MercyData';

const porcelain=0xcfcbb0, enamel=0x427c78, steel=0x637274, black=0x182427,
  rust=0x702920, amber=0xffb350, ice=0xb7fff4, red=0xff3f29;
export function buildMercy(scene:T.Scene):BuiltMap{
  residue(scene,mercy,true);
  const random=randomStream(317);
  const stationGroups=new Map<string,T.Group>(),props:BuiltMap['propColliders']=[];
  const lamps:T.PointLight[]=[],status=new T.MeshBasicMaterial();
  const cube=new T.BoxGeometry(),round=new RoundedBoxGeometry(1,1,1,2,.13);
  const drum=new T.CylinderGeometry(.5,.5,1,16);
  const paint=new T.MeshPhongMaterial({shininess:19,specular:0x24272b});
  const panels=new Map<string,T.Group>();
  const tubes=new T.MeshBasicMaterial();
  const lit=new T.MeshBasicMaterial();
  const batch=new Map<T.Material,Map<T.BufferGeometry,{matrix:T.Matrix4;color:number}[]>>();
  const part=new T.Object3D();
  function piece(color:number,x:number,y:number,z:number,w:number,h:number,d:number,
                 mat:T.Material=paint,geo:T.BufferGeometry=cube,pitch=0,roll=0,yaw=0){
    let group=batch.get(mat);
    if(!group)batch.set(mat,group=new Map());
    let list=group.get(geo);
    if(!list)group.set(geo,list=[]);
    part.position.set(X+x,y,z);part.scale.set(w,h,d);
    part.rotation.set(pitch,yaw,roll,'YXZ');part.updateMatrix();
    list.push({matrix:part.matrix.clone(),color});
  }
  function surface(w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void){
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    draw(canvas.getContext('2d')!);
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    return map;
  }
  function sign(text:string,x:number,y:number,z:number,width:number,back=false){
    const map=surface(512,80,c=>{
      c.fillStyle='#123836';c.fillRect(0,0,512,80);
      c.fillStyle='#abeee0';c.fillRect(0,74,512,6);
      c.font='bold 42px monospace';c.textAlign='center';
      c.fillText(text,256,54,489);
    });
    const panel=new T.Mesh(new T.PlaneGeometry(width,.67),new T.MeshBasicMaterial({map}));
    panel.position.set(X+x,y,z);
    if(back)panel.rotation.y=Math.PI;
    scene.add(panel);
    return panel;
  }
  const wear=randomStream(609);
  const ceilingMap=surface(256,256,c=>{
    c.fillStyle='#333838';c.fillRect(0,0,256,256);
    for(let j=0;j<16;j++){
      const x=j%4*64,y=Math.floor(j/4)*64;
      c.fillStyle=wear()<.18?'#645846':'#928f7e';c.fillRect(x+1,y+1,62,62);
      c.fillStyle='#b6b39c';c.fillRect(x+2,y+1,61,1);
      for(let i=0;i<400;i++){
        c.fillStyle=i%3?'#251f155e':'#ece1bc47';
        c.fillRect(x+wear()*62,y+wear()*62,1,1);
      }
    }
    for(let j=0;j<135;j++){
      const a=wear()*6.28,r=39+wear()*13;
      c.fillStyle='#47301c34';c.fillRect(185+Math.cos(a)*r,67+Math.sin(a)*r*.73,6,7);
    }
  });
  ceilingMap.wrapS=ceilingMap.wrapT=T.RepeatWrapping;ceilingMap.repeat.set(13,4);
  const ceiling=new T.MeshLambertMaterial({map:ceilingMap});
  const tile=surface(256,256,c=>{
    c.fillStyle='#404d49';c.fillRect(0,0,256,256);
    for(let i=0;i<64;i++){
      c.fillStyle=['#a2a892','#919d90','#879487','#a5a994'][i%4===0?1:Math.floor(random()*4)];
      c.fillRect(i%8*32,Math.floor(i/8)*32,31,31);
    }
    for(let j=0;j<48;j++){
      let x=wear()*256,y=wear()*256;
      for(let i=0;i<32;i++){
        c.fillStyle='#342e277a';c.fillRect(x,y,1.6,1.3);
        x+=wear()*2.8-1.25;y+=.81;
      }
    }
    for(let i=0;i<3500;i++){
      c.fillStyle=i%2?'#2e252218':'#e4dece20';
      c.fillRect(random()*256,random()*256,random()*4,2);
    }
  });
  tile.wrapS=tile.wrapT=T.RepeatWrapping;tile.repeat.set(13,4);
  const terrazzo=new T.MeshPhongMaterial({map:tile,bumpMap:tile,bumpScale:.034,shininess:29,specular:0x49595a});
  const wingTile=tile.clone(),wingGrid=ceilingMap.clone();
  wingTile.repeat.x=wingGrid.repeat.x=2;
  const wingFloor=terrazzo.clone(),wingCeiling=ceiling.clone();
  wingFloor.map=wingFloor.bumpMap=wingTile;
  wingCeiling.map=wingGrid;
  const stains=surface(128,128,c=>{
    c.fillStyle='#e5e1d4';c.fillRect(0,0,128,128);
    for(let i=0;i<180;i++){
      c.fillStyle='#40372a15';c.fillRect(random()*128,0,random()*4,random()*47);
      c.fillStyle='#2d241c24';c.fillRect(random()*128,127-random()*13,3,15);
    }
  });
  // Mineral runs, hairline cracks and grime at the wall/floor joint.
  const stainContext=(stains.image as HTMLCanvasElement).getContext('2d')!;
  for(let i=0;i<28;i++){
    stainContext.fillStyle='rgba(30,28,19,'+(.26*Math.exp(-i/8))+')';
    stainContext.fillRect(0,127-i,128,1);
  }
  for(let j=0;j<4;j++){
    let x=random()*128;
    stainContext.fillStyle='#493e2d59';
    const y=random()*96;
    for(let k=0;k<22;k++){x+=random()*2-1;stainContext.fillRect(x,y+k,.76,1.4);}
  }
  const plaster=new T.MeshPhongMaterial({map:stains,bumpMap:stains,bumpScale:.042,shininess:4,specular:0x131414});
  const lower=new T.MeshLambertMaterial({map:stains});
  const age=surface(128,128,c=>{
    c.fillStyle='#a09c85';c.fillRect(0,0,128,128);
    for(let i=0;i<1000;i++){
      c.fillStyle=i%4?'#56473244':'#dfd9b333';
      c.fillRect(128*wear(),128*wear(),1,wear()*7);
    }
    for(let i=0;i<32;i++){
      c.fillStyle='#56292064';c.fillRect(wear()*128,113+wear()*18,wear()*15,10);
    }
    for(let i=0;i<7;i++){c.fillStyle='#49362b6a';c.fillRect(wear()*128,0,1,128);}
  });
  const cloth=new T.MeshLambertMaterial({map:age});
  const monitor=surface(128,80,c=>{
    c.fillStyle='#092626';c.fillRect(0,0,128,80);
    c.fillStyle='#63ffc2';
    for(let i=0;i<128;i++){
      const p=i%58;
      c.fillRect(i,38+(p===23?-24:p===24?14:p>14&&p<20?-5:0),2,p===23?34:2);
    }
    c.font='bold 15px monospace';c.fillText('000   03:17',6,70);
  });
  const pulse=new T.MeshBasicMaterial({map:monitor});
  function bed(x:number,y:number,z:number,covered:boolean){
    props.push({x:X+x,z,hx:.56,hz:1.12,top:1.13,rot:0});
    piece(steel,x,y+.56,z,1.09,.13,2.15);
    piece(porcelain,x,y+.73,z,1,.2,2,paint,round);
    piece(0xbdb6a4,x,y+.87,z-.66,.83,.14,.45,paint,round);
    piece(covered?0x7b8780:enamel,x,y+.86,z+.32,1.01,.08,1.28,cloth);
    if(covered){
      piece(0xb4b59f,x,y+1.02,z,.7,.39,1.76,cloth,round,-.08);
      piece(rust,x+.24,y+1.21,z-.3,.12,.02,.44,paint,cube,-.08);
    }
    for(const side of [-1,1]){
      piece(steel,x,y+.88,z+side*1.05,1.12,.54,.06);
      for(const foot of [-1,1]){
        piece(steel,x+side*.44,y+.33,z+foot*.85,.06,.46,.06);
        piece(black,x+side*.44,y+.12,z+foot*.85,.2,.1,.2,paint,drum,Math.PI/2);
      }
      piece(steel,x+side*.54,y+.95,z,.033,.04,1.95);
    }
    piece(steel,x-.54,y+1.42,z-.84,.036,2.13,.036);
    piece(steel,x-.4,y+2.47,z-.84,.34,.035,.035);
    piece(covered?rust:0xb7dace,x-.27,y+2.21,z-.84,.16,.38,.07,paint,round);
    // A drip chamber, tubing and clamp lead from the bag to the rail.
    piece(porcelain,x-.27,y+1.97,z-.84,.047,.103,.047);
    piece(enamel,x-.27,y+1.74,z-.84,.018,.38,.018);
    piece(covered?rust:steel,x-.27,y+1.71,z-.84,.056,.079,.043);
    piece(enamel,x-.27,y+1.31,z-.84,.018,.53,.018);
    piece(enamel,x-.39,y+1.05,z-.84,.26,.018,.018);
    // Chart clipped to the footboard, triage stripe and carbon-copy rows.
    piece(0x604b35,x+.12,y+.92,z+1.09,.37,.42,.028);
    piece(0xd9d3ad,x+.12,y+.92,z+1.11,.32,.375,.014);
    piece(steel,x+.12,y+1.105,z+1.123,.14,.051,.017);
    piece(covered?rust:enamel,x+.12,y+1.03,z+1.12,.28,.035,.01);
    for(let i=0;i<5;i++)
      piece(0x676e60,x+.096,y+.98-i*.047,z+1.12,.21-i%2*.073,.009,.009);
    piece(black,x+.37,y+1.39,z-1.02,.54,.39,.2,paint,round);
    piece(0xffffff,x+.37,y+1.39,z-.915,.46,.31,.015,pulse);
  }
  // Floor-level light and grime plates. Reuse the batcher for the whole
  // hospital so each texture costs one draw regardless of the fixture count.
  const plane=new T.PlaneGeometry();
  function falloff(add:boolean){
    const map=surface(96,96,c=>{
      for(let i=48;i>0;i--){
        c.fillStyle=add?'rgba(255,255,255,.043)':'rgba(0,0,0,.066)';
        c.beginPath();c.arc(48,48,i,0,Math.PI*2);c.fill();
      }
    });
    return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,
      opacity:add?.22:.84,blending:add?T.AdditiveBlending:T.NormalBlending});
  }
  const dark=falloff(false),pool=falloff(true);
  function shade(x:number,y:number,z:number,w:number,d:number,tint=0){
    piece(tint||0xffffff,x,y+(tint?.021:.017),z,w,d,1,tint?pool:dark,plane,-Math.PI/2);
  }
  // Oversized enamel department plates and hand-exposed chest films.
  const film=new T.MeshBasicMaterial({map:surface(192,224,c=>{
    c.fillStyle='#172e38';c.fillRect(0,0,192,224);
    c.fillStyle='#92b7be';c.fillRect(4,4,184,216);
    for(const s of [-1,1]){
      c.fillStyle='#223f4a';c.beginPath();
      c.ellipse(96+s*39,115,34,76,s*-.15,0,Math.PI*2);c.fill();
      for(let j=0;j<11;j++){
        c.strokeStyle='#cee8dd80';c.lineWidth=4;c.beginPath();
        c.ellipse(96+s*32,59+j*12,43,20,s*.27,0,Math.PI);c.stroke();
      }
    }
    c.fillStyle='#cfebdfb8';
    for(let j=0;j<23;j++)c.fillRect(89,16+j*8,14,6);
    c.font='bold 16px monospace';c.fillText('R    SMH / 317',12,208);
    for(let j=0;j<1600;j++)c.fillRect(wear()*192,wear()*224,1,1);
  })});
  const colors=[0xe6b470,0x7cd3bf,0x87c9ee,0xf6ab59,0xbabbd8,0xef836a];
  const torus=new T.TorusGeometry(.42,.076,6,24);
  const glass=0x172e36,walnut=0x72432b;
  for(const [n,{side:s,z,level,name}] of wings.entries()){
    const y=4*level,x=30*s,tint=colors[n];
    const solid=(u:number,v:number,w:number,h:number,d:number)=>{
      props.push({x:X+u,z:v,hx:w/2,hz:d/2,top:h,rot:0});
      shade(u,y,v,w+1.8,d+1.5);
    };
    // Portal frames stop above head height. Side passages keep their full width.
    for(const end of [-1,1]){
      const throat=z+end*5;
      for(const edge of [-1,1]){
        piece(steel,26*s,y+1.42,throat+edge*1.54,.59,2.84,.13);
        piece(black,26*s,y+.32,throat+edge*1.54,.61,.64,.15);
      }
      piece(steel,26*s,y+3.34,throat,.56,1.15,3.22);
      piece(tint,25.69*s,y+2.83,throat,.08,.065,2.97,lit);
      const plaque=sign(name,25.7*s,y+3.29,throat,2.85);
      plaque.rotation.y=-s*Math.PI/2;
      piece(black,x,y+3.78,throat,2.52,.12,.54);
      for(const k of [-1,1])piece(tint,x,y+3.69,throat+k*.13,2.35,.06,.072,tubes);
      shade(x,y,throat,6,6,tint);
      for(let i=0;i<6;i++)piece(tint,s*(24.4+i*.66),y+.011,throat,.46,.009,.14);
    }
    // Each call box repeats the last message left on extension 317.
    const phone=wings[n].phone;
    const px=phone.x-X;
    piece(0x462522,px,y+1.53,phone.z,.28,.86,.46,paint,round);
    piece(red,px+s*.15,y+1.53,phone.z,.085,.62,.095,paint,round);
    for(const k of [-1,1])piece(rust,px+s*.2,y+1.53+k*.25,phone.z,.16,.15,.19,paint,round);
    piece(amber,px,y+2.02,phone.z,.24,.09,.26,lit);
    const ext=sign('EXT 317',px,y+2.39,phone.z,1.37);
    ext.rotation.y=s*Math.PI/2;ext.scale.y=.58;
    for(let j=0;j<18;j++){
      const t=j/17;
      piece(black,px+s*.17,y+1.23-.56*Math.sin(t*Math.PI),phone.z+.19*t,.019,.105,.023);
    }
    // A narrow window onto the city, safety mesh and a low iron radiator.
    piece(black,33.76*s,y+2.24,z,.08,2.15,5.6);
    for(let k=-3;k<=3;k++){
      piece(k===-2?tint:0x49606b,33.7*s,y+2.26,z+k*.76,.025,1.93,.7,lit);
      for(let j=0;j<4;j++)piece(glass,33.67*s,y+1.56+j*.45,z+k*.76,.04,.032,.71);
    }
    piece(steel,33.59*s,y+1.16,z,.52,.085,5.72);
    for(let k=-12;k<=12;k++)piece(0x847e68,33.57*s,y+.57,z+k*.19,.4,.91,.145,paint,round);
    solid(33.58*s,z,.44,1.2,5.58);
    for(let k=-2;k<=2;k++)piece(tint,32.1*s,y+.026,z+k*.86,2.65,.006,.39,pool,cube,0,0,s*.2);
    const captions=['LAST WASH   /   03:17','DISCHARGED   /   0','FILM 317   /   NO PULSE','LIGHT A CANDLE','DRAWER  03   /   EMPTY','TYPE O   /   HOLD'];
    sign(captions[n],x,y+3.08,z-7.71,5.4);
    if(n===0){
      // Industrial washers. A single red sheet caught in the door seal.
      for(const dx of [-2,0,2]){
        piece(0x77908c,x+dx,y+1.08,z-6.87,1.85,2.16,1.4,paint,round);
        piece(black,x+dx,y+1,z-6.15,1.21,.09,1.21,paint,drum,Math.PI/2);
        piece(steel,x+dx,y+1,z-6.06,1.43,1.43,.72,paint,torus);
        for(let k=-2;k<=2;k++)piece(k?ice:red,x+dx+k*.16,y+1.85,z-6.14,.1,.08,.05,lit);
      }
      solid(x,z-6.87,5.86,2.16,1.48);
      piece(rust,x,y+.57,z-5.95,.51,1.11,.14,cloth,round,.16);
      piece(steel,x,y+.65,z,2.32,1.03,1.31,paint,round);
      for(let j=0;j<8;j++)piece(j%3?porcelain:0x88594a,x+wear()-.5,y+1.13+j*.063,z+wear()*.45-.22,1.31,.16,.76,cloth,round,0,.11,wear());
      solid(x,z,2.32,1.55,1.31);
    }else if(n===1){
      for(const dz of [-1.35,1.35]){
        for(const dx of [-1.49,1.49])piece(steel,x+dx,y+1.34,z+dz,.07,2.68,.74);
        for(let r=0;r<6;r++){
          piece(steel,x,y+.24+r*.45,z+dz,3.03,.06,.75);
          for(let j=-9;j<=9;j++){
            if(wear()<.14)continue;
            const u=x+j*.15,v=y+.44+r*.45;
            piece([walnut,0xb5a07a,0x535543,0x784338][j&3],u,v,z+dz,.13,.35,.57);
            piece(porcelain,u,v+.06,z+dz+.29,.09,.11,.02);
          }
        }
        solid(x,z+dz,3,2.7,.75);
      }
    }else if(n===2){
      // Scanner with a hollow gantry, stainless sliding bed and film lightbox.
      piece(0xd1d9c9,x,y+1.58,z,3.12,3.12,5.6,paint,torus);
      piece(ice,x,y+1.58,z+.25,2.81,2.81,2.25,lit,torus);
      piece(steel,x,y+.44,z+.71,.86,.88,2.78);
      piece(porcelain,x,y+.98,z+.69,1.1,.19,3.1,paint,round);
      solid(x,z,3.05,3.12,1.03);solid(x,z+1.35,1.1,1.08,1.8);
      for(const dx of [-1.26,0,1.26])piece(0xe2ffff,x+dx,y+1.75,z-7.72,1.21,1.57,1,film,plane);
    }else if(n===3){
      for(const h of [false,true])piece(amber,x,y+(h?2.21:1.86),z-7.6,h?1.62:.23,h?.23:2.34,.15,lit);
      for(const dz of [-2,0,2]){
        piece(walnut,x,y+.47,z+dz,3.37,.17,.62);
        piece(walnut,x,y+.82,z+dz+.27,3.36,.68,.1,paint,cube,.14);
        for(const side of [-1,1])piece(walnut,x+side*1.57,y+.38,z+dz,.13,.76,.76);
        solid(x,z+dz,3.37,1.14,.7);
      }
      piece(walnut,x,y+.45,z-6.46,3,.9,.91);
      solid(x,z-6.46,3,1,.91);
      for(let k=-7;k<=7;k++){
        const h=.12+wear()*.24,u=x+k*.17,v=z-6.72+wear()*.5;
        piece(porcelain,u,y+.9+h/2,v,.08,h,.08,paint,drum);
        piece(amber,u,y+.95+h,v,.05,.11,.05,lit,drum);
      }
      shade(x,y,z-5.7,6,4,amber);
    }else if(n===4){
      for(let col=-1;col<=1;col++)for(let r=0;r<3;r++){
        const u=x+col*1.72,v=y+.48+r*.9;
        piece(black,u,v,z-7.58,1.72,.91,.29);
        if(!col&&r===1)continue;
        piece(steel,u,v,z-7.39,1.63,.81,.11);
        piece(black,u,v,z-7.3,.5,.09,.12);
        piece(porcelain,u+.54,v+.19,z-7.32,.29,.14,.04);
      }
      piece(steel,x,y+1,z-6.24,1.54,.1,2.62);
      solid(x,z-6.24,1.54,1.05,2.62);
      bed(x,y,z,true);
    }else{
      for(const dx of [-2,0,2]){
        piece(steel,x+dx,y+1.36,z-7.1,1.87,2.72,1.1,paint,round);
        piece(glass,x+dx,y+1.48,z-6.52,1.57,2.04,.07);
        for(let j=-2;j<=2;j++)for(let r=0;r<4;r++){
          const u=x+dx+j*.28,v=y+.71+r*.49;
          piece(0x8e221b,u,v,z-6.43,.23,.34,.1,paint,round);
          piece(porcelain,u,v+.06,z-6.365,.16,.1,.04);
          piece(red,u,v-.2,z-6.41,.26,.025,.065,lit);
        }
      }
      solid(x,z-7.08,5.87,2.72,1.38);
      bed(x,y,z,false);
    }
  }
  for(const w of mercy.walls){
    const y=w.y??0,x=w.x-X;
    const outside=w.z<=-32;
    piece(outside?steel:porcelain,x,y+w.h/2,w.z,w.w,w.h,w.d,outside?paint:plaster);
    if(outside&&w.h>1.38&&w.d<3){
      for(let i=-3;i<=3;i++)piece(black,x,y+.88+i*.17,w.z+w.d/2,w.w*.81,.083,.07);
    }else if(!outside){
      piece([0x576f62,enamel,0x495b65][Math.min(2,Math.floor(y/4))],x,y+.67,w.z,w.w+.025,1.34,w.d+.025,lower);
      piece(0xd4ac51,x,y+1.36,w.z,w.w+.04,.07,w.d+.04);
      piece(black,x,y+.09,w.z,w.w+.06,.18,w.d+.06);
    }
  }
  for(const [i,z] of landings.entries()){
    const y=i*4,roof=i===3;
    piece(roof?0x586066:0xffffff,0,y-.105,z,52,.21,roof?20:16,roof?paint:terrazzo);
    if(roof)continue;
    for(const s of [-1,1]){
      piece(0xd3d8c4,30*s,y-.105,z,8,.21,16,wingFloor);
      piece(0x959687,30*s,y+4,z,8,.23,16,wingCeiling);
    }
    piece(0xb4b9ac,0,y+4,z,52,.23,16,ceiling);
    // Each bed bay has a sealed observation window, headwall and service rail.
    for(const side of [-1,1])for(const end of [-1,1]){
      const x=side*8,face=z+end*3.32;
      piece(black,x,y+2.18,face,3.12,1.34,.082);
      for(let j=-2;j<=2;j++){
        const u=x+j*.59;
        piece((j+i+side)%3?0x4b625e:0x243436,u,y+2.17,face+end*.045,.55,1.19,.03);
        piece(steel,u+.284,y+2.17,face+end*.079,.032,1.24,.055);
        if(i===2&&j===side)continue;
        for(let k=0;k<4+(j+i)%3;k++)
          piece(k%2?0x907e67:0x686c5e,u,y+2.7-k*.123,face+end*.103,.55,.082,.04,paint,cube,.4,k===5?.18:0);
      }
      piece(steel,x,y+1.47,face,3.3,.084,.32);
      piece(black,x,y+1.12,face,3.97,.12,.16);
      if(i>0){
        piece(steel,x,y+1.64,face-end*.36,3.6,.2,.14);
        for(let j=-2;j<=2;j++)piece(j%2?red:ice,x+j*.45,y+1.64,face-end*.45,.112,.135,.052);
      }
      // Galvanized return grille with two missing slats.
      piece(black,x,y+3.842,z+end*4.25,1.42,.062,.76);
      for(let k=-5;k<=5;k++)if(k!==i)
        piece(steel,x+k*.12,y+3.796,z+end*4.25,.074,.046,.72);
    }
    // Exposed oxygen and vacuum lines, ferrules and wet oxidized welds.
    for(const s of [-1,1]){
      for(let k=0;k<3;k++){
        const x=s*(3.44+k*.27);
        piece([0x79503d,0x697c72,0x9c8945][k],x,y+3.48,z,.145,16,.145,paint,drum,Math.PI/2);
        for(const dz of [-6,-2,2,6])piece(black,x,y+3.48,z+dz,.19,.12,.19,paint,drum,Math.PI/2);
      }
      for(const dz of [-6,-2,2,6]){
        piece(steel,s*3.71,y+3.36,z+dz,1.04,.07,.11);
        piece(steel,s*4.19,y+3.66,z+dz,.06,.58,.11);
      }
      for(let j=0;j<16;j++){
        const x=s*(2.45+random()*.78),zz=z-7+random()*14;
        piece(0x534f41,x,y+.008,zz,.19,.006,.28,paint,cube,0,0,random());
        piece(j%3?0xb4ae95:0x868876,x,y+.013,zz,.18,.005,.26,paint,cube,0,0,random());
      }
    }
    for(const x of [-22,-11,0,11,22]){
      for(const dz of [-5,0,5]){
        piece(black,x,y+3.8,z+dz,2.45,.11,.52);
        const dead=random()<.19;
        if(dz===0){
          const pair=new T.Group();
          pair.position.set(X+x,y+3.73,z);
          for(const edge of [-.13,.13]){
            const tube=new T.Mesh(cube,tubes);
            tube.position.z=edge;
            tube.scale.set(2.28,.05,.09);
            pair.add(tube);
          }
          panels.set('fixture:'+lamps.length,pair);
          scene.add(pair);
        }else for(const edge of [-.13,.13])piece(dead?0x393e39:ice,x,y+3.73,z+dz+edge,2.28,.05,.09,tubes);
      }
      const light=new T.PointLight(ice,11,11,1.65);
      light.position.set(X+x,y+3.32,z);lamps.push(light);scene.add(light);
    }
    for(const s of [-1,1]){
      piece(0x237e89,s*1.29,y+.009,z,.13,.01,16);
      piece(steel,s*16,y+3.72,z,.16,.17,16);
      // Suspended curtain track, torn hem and hooks. Keep the aisle open.
      piece(steel,s*11.38,y+3.52,z-2.79,2.52,.07,.09);
      for(let j=0;j<12;j++){
        const x=s*(12.46-j*.13),height=2.84-wear()*.22;
        piece(black,x,y+3.39,z-2.8,.022,.26,.04);
        piece(j%2?0x769b93:0xaeccc0,x,y+3.28-height/2,z-2.8,.168,height,.085,cloth,cube,0,0,j%2?.46:-.46);
      }
      for(const k of [-1,1]){
        if(i===0){
          for(let j=0;j<3;j++){
            const x=s*(6.8+j*1.21);
            piece(0x386066,x,.46,z+k*2.65,1.11,.2,.72,paint,round);
            piece(0x386066,x,.85,z+k*2.95,1.1,.82,.14,paint,round);
            piece(steel,x,.21,z+k*2.65,.12,.42,.12);
          }
          props.push({x:X+s*8,z:z+k*2.65,hx:1.8,hz:.38,top:1.24,rot:0});
        }else bed(s*8,y,z+k*1.71,i===2||s===k);
      }
      if(i===2){
        for(let j=0;j<4;j++)for(let k=0;k<3;k++){
          if(s===-1&&(j===1||j===2))continue;
          const x=s*(19.52+j*1.67);
          piece(steel,x,y+.64+k*.91,z+.2,1.59,.84,.12);
          piece(black,x,y+.62+k*.91,z+.28,.55,.09,.08);
          piece(porcelain,x+.46,y+.78+k*.91,z+.27,.27,.13,.04);
        }
        piece(steel,s*8,y+3.25,z,.1,1.32,.1);
        piece(enamel,s*8,y+2.64,z,1.42,.27,1.42,paint,drum);
        for(let k=0;k<6;k++)piece(0xffe69d,s*8+.47*Math.sin(k*1.047),y+2.49,z+.47*Math.cos(k*1.047),.3,.06,.3,lit,drum);
      }
    }
    for(let j=0;j<47;j++){
      const a=random()*6.28,r=random()*1.02;
      piece(0x5c2a27,3+r*Math.sin(a),y+.014,z+2+r*Math.cos(a),.05+random()*.25,.004,.08+random()*.21,paint,drum);
    }
    if(i!==0)sign(levels[i],0,y+3.16,z+1,4);
    sign(levels[i],0,y+3.16,i===0?30.66:z-1,4,true);
    for(const x of [-19.5,0,19.5]){
      const flight=rises[i];
      const stair=x!==0;
      const width=stair?5:6;
      const incline=Math.atan(.5);
      piece(0x656c68,x,y+1.92,flight,width,.14,Math.sqrt(80),paint,cube,incline);
      if(stair)for(let j=0;j<24;j++){
        piece(steel,x,y+j/6,flight+4-(j+.5)/3,width,.164,.334);
        piece(amber,x,y+j/6+.085,flight+4-j/3-.045,width,.01,.082,lit);
      }
      for(const side of [-1,1]){
        piece(stair?steel:ice,x+side*(width/2-.22),y+3,flight,.065,.075,8.9,stair?paint:lit,cube,incline);
        for(const dz of [-3,0,3])piece(steel,x+side*(width/2-.22),y+.5+2-dz*.5,flight+dz,.05,1,.05);
      }
      piece(0x394643,x,y+6,flight,width,.21,Math.sqrt(80),paint,cube,incline);
      sign('↑ '+levels[i+1],x,y+3.17,flight+4.18,4);
      sign('↓ '+levels[i],x,y+7.12,flight-4.16,4,true);
    }
  }
  // Intake portico. The hands are stopped at the same minute as the calls.
  const dial=new T.MeshBasicMaterial({map:surface(256,256,c=>{
    c.fillStyle='#d9ca99';c.beginPath();c.arc(128,128,127,0,Math.PI*2);c.fill();
    c.textAlign='center';c.font='bold 27px serif';c.fillStyle='#221f1c';
    for(let i=0;i<60;i++){
      const a=i*Math.PI/30;
      if(i%5===0)c.fillText(String(i/5||12),128+90*Math.sin(a),137-90*Math.cos(a));
      c.save();c.translate(128,128);c.rotate(a);c.fillRect(-2,-120,4,i%5?6:14);c.restore();
    }
    for(const [a,len] of [[3.283*Math.PI/6,67],[17*Math.PI/30,98]]){
      c.save();c.translate(128,128);c.rotate(a);c.fillRect(-4,-len,8,len+14);c.restore();
    }
    c.fillStyle='#763b25';c.fillRect(121,121,14,14);
  }),transparent:true,alphaTest:.5});
  piece(0x253b39,0,3.47,31,11.42,.79,.62);
  for(const y of [3.1,3.76])piece(0xcaa769,0,y,31.34,11.49,.045,.08);
  piece(black,0,3.03,31.39,1.54,.28,1.54,paint,drum,Math.PI/2);
  piece(0xae8855,0,3.03,31.54,1.64,1.64,1,paint,torus);
  piece(0xffecc1,0,3.03,31.58,1.35,1.35,1,dial,plane);
  sign('SAINT   MERCY',-3,3.43,31.36,4.18);
  sign('EMERGENCY   +',3,3.43,31.36,4.18);
  for(const s of [-1,1]){
    const u=s*5.25;
    props.push({x:X+u,z:31,hx:.44,hz:.44,top:3.85,rot:0});
    piece(0xb1a88a,u,1.67,31,.8,3.34,.8,plaster,drum);
    for(const h of [.21,1.07,3.04])piece(enamel,u,h,31,.91,h===.21?.42:.13,.91,paint,drum);
    for(let k=-3;k<=3;k++)
      piece(0x6e705f,u+.4*Math.sin(k*.38),2.04,31+.4*Math.cos(k*.38),.04,1.84,.04);
    shade(u,0,31,3,3);
    // Green glass transoms in the stairwell wall, with a few panes blacked out.
    for(let j=0;j<7;j++){
      const x=s*(6.5+j*1.45);
      piece(black,x,2.17,24.04,1.45,2.87,.105);
      for(let k=0;k<3;k++)piece((j+k)%5===0?0x223739:0x547771,x,.98+k*.94+.25,24.103,1.33,.83,.031,lit);
    }
    piece(steel,s*10.85,.68,24.19,10.2,.09,.32);
  }
  // Overhead rails carry the triage line into a broken nurses' station.
  for(const [i,z] of landings.slice(0,3).entries()){
    const y=i*4;
    for(const side of [-1,1]){
      for(const edge of [-1,1]){
        const x=side*8,dz=z+edge*(i?1.71:2.65);
        shade(x,y,dz,i?2.48:4.9,i?3.28:1.87);
        // The same colored stripe runs from each stair landing to its ward.
        piece([0xcdb47a,0x569993,0xa95343][i],side*11.02,y+.008,z+edge*5.73,19.28,.008,.13);
      }
      if(i===2){
        // Counterweighted operating lights, nested rims and sterile handles.
        const x=side*8;
        piece(steel,x+.62,y+3.16,z,1.42,.13,.19);
        piece(steel,x+1.3,y+3.46,z,.18,.77,.18,paint,drum);
        piece(black,x,y+2.56,z,1.97,1.97,.77,paint,torus,Math.PI/2);
        piece(porcelain,x,y+2.44,z,.12,.33,.12,paint,drum);
        shade(x,y,z,5.46,5.61,0xffdb95);
        for(let k=0;k<3;k++)piece(0xb7f5ff,side*(6.88+k*1.09),y+2.11,z+2.97,1.02,1.34,1,film,plane,0,0,Math.PI);
      }
    }
    // Ribbed returns above the trolley ramp. Leave the aiming line open.
    for(const k of [-1,1]){
      const x=2.73*k;
      for(let j=0;j<5;j++){
        const v=3-j*.23;
        piece(steel,x,y+v,rises[i]+4.08,.34,.16,.12);
        piece(j===4?red:ice,x,y+v,rises[i]+4.154,.29,.054,.03,lit);
      }
    }
    for(const dx of [-22,-11,0,11,22])shade(dx,y,z,6,6.5,0x95b7ac);
  }
  const deskX=-3.8;
  props.push({x:X+deskX,z:8,hx:1.64,hz:.76,top:1.2,rot:0});
  shade(deskX,4,8,5,3.1);
  piece(enamel,deskX,4.58,8,3.16,1.16,1.37,paint,round);
  piece(porcelain,deskX,5.17,8,3.38,.12,1.58,paint,round);
  for(let j=0;j<19;j++)piece(steel,deskX-1.4+j*.155,4.63,8.689,.053,.84,.035);
  for(const s of [-1,1]){
    piece(steel,deskX+s*1.47,6.55,8,.06,2.68,.06);
    piece(black,deskX+s*.67,5.52,8,.84,.59,.68,paint,round);
    piece(s>0?0xffffff:0x488788,deskX+s*.67,5.53,8.35,.68,.44,.02,pulse);
    for(let j=0;j<5;j++)piece(j===4?rust:porcelain,deskX+s*1.21,5.31+j*.013,8.42,.31,.012,.48,paint,cube,0,0,wear()*.49);
  }
  sign('NIGHT NURSE  /  C',deskX,6.98,8.06,3.16);
  // Wing fixtures share the breakable lighting circuit. Append them to keep
  // existing fixture IDs valid when continuing a pre-expansion checkpoint.
  for(const [i,w] of wings.entries()){
    const y=w.level*4;
    const fixture=new T.Group();
    fixture.position.set(w.x,y+3.73,w.z);
    const bulb=new T.Mesh(cube,tubes);
    bulb.scale.set(2.25,.07,.29);fixture.add(bulb);
    piece(black,w.x-X,y+3.81,w.z,2.51,.08,.5);
    panels.set('fixture:'+lamps.length,fixture);
    const light=new T.PointLight(colors[i],11,10,1.65);
    light.userData.wardColor=colors[i];
    light.position.set(w.x,y+3.27,w.z);
    lamps.push(light);scene.add(light,fixture);
  }
  // Reception switchboard, unclaimed keys and an off-hook handset.
  props.push({x:X+3.7,z:29,hx:2.02,hz:.68,top:1.22,rot:0});
  piece(enamel,3.7,.56,29,4,1.12,1.3);
  piece(porcelain,3.7,1.15,29,4.2,.12,1.41);
  piece(black,2.3,1.32,29,.49,.23,.37,paint,round);
  piece(black,2,1.25,29.42,.54,.12,.12,paint,round,0,0,.37);
  for(let i=0;i<9;i++)piece(i===5?red:amber,2.18+i%3*.12,1.44,28.91+Math.floor(i/3)*.08,.065,.01,.05,lit);
  sign('ST MERCY   +   03:17',3.7,2.56,29,4.1);
  const generator=buildGenerator(scene,mercyPower,true);
  // The standby unit still occupies the original equipment pad.
  props.push({x:mercyPower.x,z:mercyPower.z+1.52,hx:1.22,hz:.5,top:2,rot:0});
  {
    const x=mercyMed.x-X,y=floorAt(mercyMed.x,mercyMed.z),z=mercyMed.z+1.52;
    props.push({x:mercyMed.x,z,hx:1.22,hz:.5,top:2,rot:0});
    piece(steel,x,y+1,z,2.44,2,1);
    piece(0xffffff,x,y+1.55,z-.52,1.83,.14,.05,status);
    for(const s of [-1,1])piece(red,x,y+1,z-.53,s>0?.24:1.08,s>0?1.08:.24,.04,lit);
    sign('TRIAGE  +',x,y+2.54,z,3.2,true);
  }
  // Evacuation paperwork, shortwave set, fallen handset and records rack.
  for(let j=0;j<11;j++){
    const h=.27+wear()*.14;
    piece([0x664f36,0x474f42,0x967248][j%3],4.37+j*.098,1.21+h/2,28.64,.082,h,.31);
    piece(porcelain,4.37+j*.098,1.32,28.802,.066,.095,.018);
  }
  piece(black,3.56,1.47,28.86,.86,.53,.47,paint,round);
  piece(steel,3.56,1.48,29.102,.79,.41,.03);
  piece(black,3.4,1.53,29.124,.39,.17,.02);
  for(let j=0;j<9;j++)piece(j===6?red:amber,3.24+j*.04,1.53,29.14,.012,j%3?.045:.09,.012,lit);
  for(const x of [3.76,3.87])piece(black,x,1.41,29.156,.092,.07,.092,paint,drum,Math.PI/2);
  piece(steel,3.88,2.04,28.7,.015,.72,.015,paint,cube,0,-.14);
  for(let j=0;j<7;j++)piece(j%2?porcelain:0x978771,4.54,1.214+j*.01,29.29,.39,.009,.25,paint,cube,0,0,wear()*.78);
  for(let j=0;j<13;j++){
    const t=j/12;
    piece(black,2.12+t*.59,1.24-.69*Math.sin(t*Math.PI),29.74,.055,.19,.026,paint,cube,0,-.4*Math.cos(t*Math.PI));
  }
  // A physical console for each remote interaction. Keep the approach side free.
  for(const [i,t] of mercyTasks.entries()){
    if(i===0||i===2)continue;
    const x=t.x-X||1.77,y=floorAt(t.x,t.z),z=t.z-1.2;
    props.push({x:X+x,z,hx:.55,hz:.31,top:1.51,rot:0});
    piece(steel,x,y+.61,z,1.08,1.22,.6);
    piece(black,x,y+1.38,z,.77,.49,.52,paint,round);
    piece(ice,x,y+1.39,z+.267,.58,.35,.015,pulse);
    piece(i===11?red:amber,x+.39,y+1.15,z+.32,.17,.08,.04,lit);
    for(let k=0;k<3;k++)piece(enamel,x,y+.21+k*.31,z+.3,.92,.27,.05);
    sign(t.label.slice(5).toUpperCase(),x,y+2.09,z,2.65);
  }

  // Steel service frames, enamel shutters and the charred linen trolley.
  for(const gate of serviceGates){
    const x=gate.x-X,z=gate.z,y=floorAt(gate.x,z);
    const fire=gate.id==='ward_fire',lock=gate.id==='ward_lock';
    const panel=new T.Group();
    panel.position.set(gate.x,y,z);
    panels.set(gate.id,panel);
    scene.add(panel);
    for(const s of [-1,1]){
      piece(steel,x+1.56*s,y+1.6,z,.16,3.2,.52);
      piece(black,x+1.56*s,y+.29,z,.22,.58,.55);
    }
    piece(steel,x,y+3.5,z,3.28,1,.48);
    const label=fire?'FIRE / VALVE 03':lock?'CCTV / ACCESS':'WEAK PARTITION';
    for(const side of [-1,1])sign(label,x,y+3.47,z+side*.26,2.86,side<0);
    const plate=new T.Mesh(cube,new T.MeshPhongMaterial({color:fire?0x2e211d:lock?enamel:0x776651}));
    plate.scale.set(3,fire?1.13:3,.27);plate.position.y=plate.scale.y/2;
    panel.add(plate);
    const strips=new T.InstancedMesh(cube,new T.MeshLambertMaterial({color:fire?rust:lock?steel:0x423b31}),8);
    for(let j=0;j<8;j++){
      part.position.set(0,(j+.5)*plate.scale.y/8,0);
      part.scale.set(2.96,.06,.31);
      part.rotation.set(0,0,lock||fire?0:Math.sin(j)*.1);part.updateMatrix();
      strips.setMatrixAt(j,part.matrix);
    }
    panel.add(strips);
    if(fire){
      const flame=new T.InstancedMesh(new T.ConeGeometry(.26,1,5),new T.MeshBasicMaterial(),23);
      for(let i=0;i<23;i++){
        const h=.45+random()*1.15;
        part.position.set((random()-.5)*2.65,.98+h*.45,(random()-.5)*.42);
        part.scale.set(.86,h,.9);part.rotation.set(0,i,.36*Math.sin(i));part.updateMatrix();
        flame.setMatrixAt(i,part.matrix);
        flame.setColorAt(i,new T.Color(i%3?0xff6022:0xffce72));
      }
      flame.name='flames';panel.add(flame);
      const glow=new T.PointLight(0xff5318,22,7,1.7);
      glow.position.y=1.95;panel.add(glow);
    }
  }
  for(let i=0;i<6;i++){
    const x=19.2+i*1.08;
    piece(enamel,x,5.35,10.34,.98,1.56,.28);
    piece(black,x,5.64,10.19,.84,.57,.04);
    for(let k=0;k<4;k++){
      piece(k===1?amber:porcelain,x-.3+k*.2,5.5,10.15,.12,.27,.1,paint,drum);
      piece(red,x-.3+k*.2,5.64,10.15,.11,.04,.09);
    }
  }
  sign('CONTROLLED / RX',22,6.7,10.26,3.56,true);
  for(const p of [purge,sprinkler]){
    const x=p.x-X,y=floorAt(p.x,p.z);
    piece(steel,x+.18,y+1.41,p.z,.48,.98,1.04);
    for(let j=0;j<7;j++)piece(black,x-.08,y+1.18+j*.09,p.z,.06,.048,.75);
    piece(p===purge?ice:red,x-.12,y+1.07,p.z,.1,.12,.48,lit);
    sign(p===purge?'03 / PURGE AIR':'02 / FIRE VALVE',x-1,y+2.36,p.z,2.8);
  }
  for(const [i,p] of lifts.entries()){
    const x=p.x-X,y=floorAt(p.x,p.z),side=i===3?1:-1;
    piece(steel,x,y+.018,p.z,2.62,.035,1.88);
    for(let j=-3;j<=3;j++)piece(j%2?black:amber,x+j*.36,y+.045,p.z-side*.83,.32,.026,.18);
    for(const s of [-1,1])piece(steel,x+s*1.19,y+1.53,p.z+side*.87,.14,3.06,.17);
    piece(black,x,y+2.89,p.z+side*.87,2.56,.56,.24);
    sign('LIFT  /  '+(i===3?'↓ 01':'↑ '+['02','03','RF'][i]),x,y+2.9,p.z+side*.73,2.4,i===3);
  }
  // A recessed landing target, scuffed paint and concentric drainage slots.
  const landing=new T.MeshPhongMaterial({map:surface(512,512,c=>{
    c.fillStyle='#333b3c';c.fillRect(0,0,512,512);
    for(let i=0;i<9;i++){
      c.fillStyle='#192323';c.fillRect(i*64,0,2,512);c.fillRect(0,i*64,512,2);
    }
    for(const r of [229,189]){
      c.strokeStyle=r===229?'#d4aa52':'#d6d7b7';c.lineWidth=r===229?6:14;
      c.beginPath();c.arc(256,256,r,0,Math.PI*2);c.stroke();
    }
    c.fillStyle='#b33826';c.fillRect(200,90,112,332);c.fillRect(90,200,332,112);
    c.fillStyle='#e6e3c4';c.fillRect(181,156,36,200);c.fillRect(295,156,36,200);c.fillRect(181,239,150,34);
    for(let i=0;i<16500;i++){
      c.fillStyle=i%4?'#11192045':'#e4dccb26';
      c.fillRect(wear()*512,wear()*512,wear()*5,wear()*3);
    }
  }),shininess:45,specular:0x535f69});
  piece(0xffffff,0,12.009,-42,10.5,10.5,1,landing,plane,-Math.PI/2);
  for(const s of [-1,1]){
    for(let j=0;j<16;j++){
      const z=-50+j*1.1;
      piece(black,s*17.2,12.012,z,.65,.021,1.07);
      for(let k=-2;k<=2;k++)piece(steel,s*17.2,12.024,z+k*.2,.62,.022,.073);
    }
    for(let j=0;j<8;j++){
      const x=s*(2+j*3);
      piece(steel,x,13.85,-51.96,.065,1.14,.065);
      piece(red,x,14.46,-51.96,.13,.17,.13,lit,drum);
    }
    for(let j=0;j<3;j++)piece(steel,s*12.5,13.58+j*.39,-51.96,25,.04,.04);
    // Strapped medical freight over the pad's existing two cover blocks.
    for(const [u,z,w,d,h] of [[6,-48,4.2,1.8,1.8],[8,-36,3,2,1.5]]){
      const x=s*u;
      shade(x,12,z,w+2,d+2);
      piece(0x475c56,x,12+h+.031,z,w+.05,.06,d+.05);
      for(const side of [-1,1]){
        piece(0x403729,x+side*w*.34,12+h/2,z,.14,h+.16,d+.085);
        for(const end of [-1,1])
          piece(0xc6b67d,x+side*w*.34,12.66,z+end*(d/2+.06),.22,.24,.06);
      }
      for(const end of [-1,1])for(const a of [.13,.68])
        piece(porcelain,x,12+h*.55,z+end*(d/2+.04),a,.81-a,.035);
    }
  }
  // Landing lights, aviation mast and a ring of rain-dark apartment towers.
  const beacon=new T.PointLight(red,0,17);
  beacon.position.set(mercyPad.x,14,mercyPad.z);scene.add(beacon);
  for(let i=0;i<32;i++){
    const a=i*Math.PI/16,x=Math.sin(a)*5,z=-42+Math.cos(a)*5;
    piece(i%4?porcelain:amber,x,12.025,z,.88,.035,.26,lit,cube,0,0,a);
    if(i%4===0)piece(red,x,12.11,z,.21,.19,.21,lit,drum);
  }
  for(const side of [-1,1]){
    for(let j=0;j<10;j++)piece(amber,side*25,12.015,-33-j*2,.24,.02,1.16,lit);
    for(let j=0;j<6;j++)piece(steel,side*23,12.92+j*1.5,-49,.22,1.5,.22,j%2?lit:paint,drum);
    piece(red,side*23,21.98,-49,.28,.41,.28,lit,drum);
  }
  // The last ambulance never made it. Its windsock still points out over the city.
  piece(steel,-23,14.75,-49,.09,5.5,.09,paint,drum);
  for(let i=0;i<7;i++){
    const diameter=.72-i*.067;
    piece(i%2?porcelain:red,-23+.42*i,17.42-i*.115,-49,diameter,.44,diameter,lit,drum,0,1.305);
  }
  for(const s of [-1,1]){
    piece(black,13*s,14.54,-42,3.1,.12,4.4);
    for(const dz of [-1,1]){
      piece(steel,13*s,14.7,-42+dz,1.83,.31,1.83,paint,drum);
      for(let k=-4;k<=4;k++)piece(black,13*s+k*.175,14.87,-42+dz,.054,.04,1.66-Math.abs(k)*.17);
    }
    for(const width of [.48,2.08])
      piece(red,s*13,13.34,-39.46,width,2.56-width,.055,lit);
    piece(steel,s*13,15.74,-44,.115,2.6,.115,paint,drum);
    piece(black,s*13,17,-44,2.5,.69,.28);
    for(let i=-2;i<=2;i++)piece(ice,s*13+.45*i,16.97,-43.83,.38,.43,.08,lit,cube,-.34);
  }
  for(let i=0;i<44;i++){
    const a=i*Math.PI/22,d=38+random()*23,x=d*Math.sin(a),z=-42+d*Math.cos(a);
    if(z>-30&&Math.abs(x)<32)continue;
    const h=11+random()*22;
    piece(0x263139,x,h/2,z,7,h,7);
    for(let j=0;j<18;j++)piece(random()<.6?0x4b5853:0xd19852,x+(random()-.5)*6,h-1-Math.floor(j/3)*2,z+(z< -42?3.52:-3.52),.74,.88,.05,lit);
  }
  for(const [mat,geometries] of batch)for(const [geo,items] of geometries){
    const mesh=new T.InstancedMesh(geo,mat,items.length);
    items.forEach((item,i)=>{mesh.setMatrixAt(i,item.matrix);mesh.setColorAt(i,new T.Color(item.color));});
    mesh.receiveShadow=true;
    mesh.castShadow=geo===cube && mat===paint;
    if(mat===tubes){
      const fixtures=new T.Group();
      fixtures.add(mesh);panels.set('ward_tubes',fixtures);
      scene.add(fixtures);
    }else scene.add(mesh);
  }
  for(const s of mercy.stations){
    const group=buildStation(s);
    group.position.set(s.x,floorAt(s.x,s.z),s.z);
    group.rotation.y=s.rot;
    scene.add(group);stationGroups.set(s.id,group);
  }
  return {scene,generator,stationGroups,propColliders:props,panels,doorMeshes:new Map(),
    barricadeMeshes:buildBoards(scene,mercy,floorAt),roofs:[],flickerLights:[],expansion:{beacon,status,lamps}};
}

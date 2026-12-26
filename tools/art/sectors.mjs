import {build} from 'esbuild';
import {part,iron,black,white,gold,oxide} from './kit.mjs';
import {dress,floorStory} from './interiors.mjs';
import {outside} from './outside.mjs';
import {brutalRoom,thresholdStructure} from './brutal.mjs';

// Read the actual level, including the ramp layout and sector metadata,
// without a dev server. MapData is the single source for room identities.
async function level(){
  const bundle=await build({stdin:{contents:"export * from './src/world/MapData'; export * from './src/world/Elevation';",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
  return import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
}

export async function sectors(){
  const {OUTPOST_13:map,lanes,links,SECTORS}=await level();
  const openings=[...(map.thresholds??[]),...map.doors,...map.barricades];
  for(const sector of SECTORS){
    const {name,l,r,n,s,wall,trim,light,style,floor}=sector;
    const kit=part(name,[0,0,0],[0,0,0]);
    const {box,rod,panel,finish}=kit;
    const cx=(l+r)/2,cz=(n+s)/2,w=r-l,d=s-n;
    const medical=style==='infirmary'||style==='laboratory';
    const brick=style==='quarters'||style==='infirmary';
    const industrial=style==='bunker'||style==='generator';
    const inside=o=>o.x>=l&&o.x<=r&&o.z>=n&&o.z<=s;
    const props=map.props.filter(inside);
    const walls=map.walls.filter(o=>inside(o)&&!o.breach&&!o.y&&o.h>=3.5);
    // A continuous tiled floor with vertex-baked grime and contact shading.
    kit.deck(l,r,n,s,.014,medical?0xc9d3ca:style==='quarters'?0xa7937d:0x92958c,floor,(x,z)=>{
      let near=Math.min(x-l,r-x,z-n,s-z);
      for(const p of props){
        if(['barrel','crate','crate_stack','sandbags'].includes(p.type))continue;
        near=Math.min(near,Math.hypot((p.x-x)*(p.type==='bed'?.62:1),p.z-z)-.36);
      }
      return .35+.65*Math.min(1,Math.max(0,near)/1.18);
    });
    kit.deck(l,r,n,s,3.583,medical?0xa2b3ae:0x817f74,medical?'porcelain':'zinc',()=>.8,true);
    for(const o of walls){
      const along=o.w>o.d, len=Math.max(o.w,o.d);
      function layer(u,y,v,a,b,c,color,finish='enamel'){
        box(color,o.x+(along?u:v),y,o.z+(along?v:u),along?a:c,b,along?c:a,[],finish);
      }
      for(const side of [-1,1]){
        layer(0,1.79,side*.311,len,3.58,.018,wall,brick?'masonry':industrial?'zinc':'enamel');
        layer(0,.62,side*.327,len,1.23,.024,trim,medical?'porcelain':'zinc');
        layer(0,.114,side*.346,len,.22,.036,iron);
        layer(0,1.29,side*.346,len,.087,.043,medical?white:black);
        layer(0,3.36,side*.36,len,.18,.14,iron);
        for(let i=0;i<Math.ceil(len/4);i++){
          const u=-len/2+.13+i*4;
          layer(u,1.8,side*.369,.15,3.56,.124,industrial?iron:wall);
          layer(u,.39,side*.392,.21,.74,.132,black);
        }
      }
    }
    // Joists, cross braces, suspended twin tubes and segmented service conduits.
    const bays=Math.ceil(d/4.4);
    for(let j=0;j<=bays;j++){
      const z=n+.54+(d-1.08)*j/bays;
      box(iron,cx,3.44,z,w-.62,.26,.125);
      box(black,cx,3.31,z,w-.62,.048,.27);
      for(const side of [-1,1]){
        const x=cx+side*(w*.5-.44);
        rod(iron,[x,2.68,z],[x-side*.93,3.37,z],.073);
        if(j%2===0)continue;
        const u=cx+side*w*.245;
        box(black,u,3.19,z,2.34,.14,.44);
        for(const v of [-.117,.117])rod(j===3&&side<0?iron:light,[u-1.08,3.114,z+v],[u+1.08,3.114,z+v],.043,.043,'lamp',6);
      }
    }
    for(const off of [-.17,.17]){
      const x=l+1.96+off;
      rod(off>0?trim:iron,[x,3.14,n],[x,3.14,s],.114);
      for(let z=n+1;z<s;z+=3)rod(black,[x,3.14,z],[x,3.14,z+.09],.14);
    }
    // Roof lanterns with glazing, sloping sheet metal, flashing and stacks.
    const top=industrial?4.47:brick?5.46:4.96;
    box(wall,cx,(3.62+top)/2,cz,w,top-3.62,d,[],brick?'masonry':'zinc');
    const rise=brick?1.83:.94;
    for(const side of [-1,1]){
      const len=Math.hypot(d/2+.53,rise);
      box(iron,cx,top+rise/2,cz+side*(d/4+.265),w+1.16,.15,len,[side*Math.atan2(rise,d/2+.53),0,0],'zinc');
      panel(wall,[cx+side*w/2,top-.05,n-.53],[cx+side*w/2,top+rise,cz],[cx+side*w/2,top-.05,s+.53],null,brick?'masonry':'zinc');
      const z=cz+side*(d/2+.037);
      box(black,cx,top-.04,z,w+1,.17,.25);
      if(!industrial)for(let x=l+2;x<r-1;x+=3.4){
        box(black,x,top-.68,z,2.6,.94,.11);
        for(let i=-1;i<=1;i++)box(i===0&&x<cx?light:0x39484c,x+i*.8,top-.68,z+side*.076,.72,.77,.064,[],i===0&&x<cx?'lamp':'glass');
      }
    }
    for(const x of [l+2.3,l+3.53]){
      rod(oxide,[x,top,cz],[x,top+rise+1.53,cz],.34,.29,'zinc',10);
      rod(black,[x,top+rise+1.41,cz],[x,top+rise+1.6,cz],.41);
    }
    floorStory(name,kit,l,r,n,s,trim);
    dress(name,kit,props);
    brutalRoom(kit,sector,walls,openings);
    finish();
  }
  const structure=part('ConcreteStructure',[0,0,0],[0,0,0]);
  thresholdStructure(structure,map);
  structure.finish();
  for(const {x,n,s,id} of links){
    const {deck,box,rod,finish}=part(id,[0,0,0],[0,0,0]);
    const z=(n+s)/2, tint=x<0?gold:0x79efff;
    deck(x-1.5,x+1.5,n,s,.018,0x999e9c,'tread',(u)=>1-.25*Math.abs(u-x));
    for(const side of [-1,1]){
      box(tint,x+side*1.24,.023,z,.065,.009,s-n);
      rod(oxide,[x+side*1.13,3.18,n],[x+side*1.13,3.18,s],.116);
      for(const v of [n+.47,z,s-.47]){
        if(side<0){
        box(iron,x,3.38,v,3.6,.21,.19);
        box(black,x,3.22,v,1.5,.11,.28);
        box(tint,x,3.15,v,1.36,.055,.17,[],'lamp');
        }
        if(v!==z)box(iron,x+side*1.47,1.68,v,.13,3.36,.21);
      }
    }
    for(let i=0;i<9;i++)box(black,x-1.46,1.81,z-.4+i*.1,.084,3.22,.046);
    box(oxide,x-1.37,1.47,z,.22,.78,.59);
    for(let i=-2;i<=2;i++)box(black,x-1.247,1.69+i*.045,z,.04,.023,.41);
    finish();
  }
  outside(map,lanes);
}

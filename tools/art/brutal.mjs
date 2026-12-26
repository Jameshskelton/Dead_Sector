import {iron,black,gold,oxide} from './kit.mjs';

// Shared fortified-institution kit. Every piece is generated from the same
// room/door data the game uses, and detail stays on the wall side of playable
// clearance. New mass is authored around the opening, never inside it.
export const concrete=0x74766c, concretePale=0x969487, concreteDark=0x52564f;
export const shadow=0x30332e, hazard=0xc8943d;
const heavyStyles=new Set(['blast','bulkhead']);
const clear=(x,z,openings,extra=0)=>openings.some(o=>{
  const half=(o.w??o.width??3)/2, deep=(o.d??.6)/2;
  return Math.abs(x-o.x)<half+extra+.38&&Math.abs(z-o.z)<deep+extra+.38;
});

function put(kit,axis,x,z,u,y,v,w,h,d,color,finish='masonry',rot=[]){
  if(axis==='x')kit.box(color,x+u,y,z+v,w,h,d,rot,finish);
  else kit.box(color,x+v,y,z+u,d,h,w,rot,finish);
}

export function portal(kit,{x,z,width,height,axis='x',style='standard',color=concrete}){
  const heavy=heavyStyles.has(style), shutter=style==='shutter';
  const jamb=heavy?.46:.34, depth=heavy?1.22:1.0;
  const edge=axis==='x'?'x':'z';
  const pale=heavy?concretePale:0x89887b;
  const signal=style==='blast'?0xff4b2a:style==='bulkhead'?0xe6b35d:gold;
  for(const side of [-1,1]){
    // Outboard plinth, main jamb and a darker inner reveal.
    put(kit,edge,x,z,side*(width/2+jamb*.62),.23,0,jamb+.2,.46,depth+.16,concreteDark);
    put(kit,edge,x,z,side*(width/2+jamb/2),height/2+.25,0,jamb,height+.5,depth,color);
    put(kit,edge,x,z,side*(width/2+jamb*.13),height/2+.25,.012,.075,height+.42,.035,shadow,'zinc');
    if(heavy){
      put(kit,edge,x,z,side*(width/2+jamb/2),.74,depth/2+.025,jamb-.06,.105,.035,iron,'zinc');
      put(kit,edge,x,z,side*(width/2+jamb/2),1.46,depth/2+.025,jamb-.06,.105,.035,iron,'zinc');
    }
  }
  // Lintel, a second bearing course and a projecting cap.
  put(kit,edge,x,z,0,height+.28,0,width+jamb*2+.14,.56,depth+.06,color);
  put(kit,edge,x,z,0,height+.59,0,width+jamb*2+.36,.16,depth+.22,pale);
  if(heavy)put(kit,edge,x,z,0,height+.77,0,width+jamb*2+.58,.2,depth+.38,concreteDark);
  if(shutter){
    put(kit,edge,x,z,0,height+.53,0,width+jamb*2+.74,.11,.25,iron,'zinc');
    for(const side of [-1,1])
      put(kit,edge,x,z,side*(width/2+jamb+.19),height*.52,.03,.13,height-.18,.07,oxide,'zinc');
  }
  // Twin threshold signal bars read from either side without flooding the room.
  for(const face of [-1,1]){
    put(kit,edge,x,z,0,height+.485,face*(depth/2+.035),Math.min(1.18,width*.38),.046,.035,signal,'lamp');
    if(heavy)
      for(let i=-1;i<=1;i++)
        put(kit,edge,x,z,i*.26,height+.68,face*(depth/2+.055),.1,.05,.02,signal,'lamp');
  }
  // A steel threshold plate grounds the opening and catches a little light.
  put(kit,edge,x,z,0,.021,0,width, .025,.56,iron,'tread');
  if(style==='blast'){
    put(kit,edge,x,z,0,.42,0,width+.05,.06,.66,black,'zinc');
    for(const side of [-1,1])
      for(let i=0;i<4;i++)
        put(kit,edge,x,z,side*(width/2+jamb*.72),.29+i*.31,depth/2+.13,.2,.11,.035,i%2?black:hazard,'zinc');
  }
}

function wallPier(kit,x,z,height,axis,side,color){
  const a=axis==='x'?.25:.2, d=axis==='x'?.2:.25;
  if(axis==='x'){
    kit.box(concreteDark,x,.19,z+side*.15,.47,.38,.3);
    kit.box(color,x,1.67,z+side*.1,a,2.96,d);
    kit.box(concretePale,x,3.08,z+side*.13,.4,.16,.25);
    kit.box(shadow,x+side*.09,1.68,z+side*.205,.035,2.7,.018,[],'zinc');
  }else{
    kit.box(concreteDark,x+side*.15,.19,z,.3,.38,.47);
    kit.box(color,x+side*.1,1.67,z,d,2.96,a);
    kit.box(concretePale,x+side*.13,3.08,z,.25,.16,.4);
    kit.box(shadow,x+side*.205,1.68,z+side*.09,.018,2.7,.035,[],'zinc');
  }
}

function breachFrame(kit,b,color=concrete){
  const edge=b.axis;
  const w=b.width;
  for(const side of [-1,1]){
    put(kit,edge,b.x,b.z,side*(w/2+.28),1.55,0,.3,3.05,.55,color);
    put(kit,edge,b.x,b.z,side*(w/2+.28),.34,0,.46,.55,.72,concreteDark);
  }
  put(kit,edge,b.x,b.z,0,2.79,0,w+.86,.32,.7,color);
  put(kit,edge,b.x,b.z,0,3.01,0,w+1.05,.13,.82,concretePale);
  put(kit,edge,b.x,b.z,0,.37,0,w,.16,.62,concreteDark);
  put(kit,edge,b.x,b.z,0,2.36,0,w,.045,.06,shadow,'zinc');
}

function ceilingFrame(kit,cx,n,s,w,hero,color){
  const bays=Math.ceil((s-n)/4.4);
  for(let i=0;i<bays;i++){
    const z=n+.54+(s-n-1.08)*(i+.5)/bays;
    kit.box(color,cx,3.405,z,w-1.15,.3,.28);
    kit.box(shadow,cx,3.242,z,w-1.15,.035,.16,[],'zinc');
    if(hero)kit.box(concretePale,cx,3.555,z,w-1.15,.035,.06);
  }
  kit.box(color,cx,3.405,n+.28,w-.8,.29,.26);
  kit.box(color,cx,3.405,s-.28,w-.8,.29,.26);
  kit.box(color,cx-(w/2-.4),3.405,(n+s)/2,.26,.29,s-n-.8);
  kit.box(color,cx+(w/2-.4),3.405,(n+s)/2,.26,.29,s-n-.8);
  if(hero){
    kit.box(color,cx,3.36,(n+s)/2,.4,.36,s-n-1.3);
    kit.box(shadow,cx,3.166,(n+s)/2,.18,.035,s-n-1.5,[],'zinc');
  }
}

function wallPiers(kit,walls,room,openings,structural,hero){
  const {l,r,n,s}=room, height=hero?3.08:3.02;
  for(const o of walls){
    if(o.y||o.h<3.4)continue;
    const along=o.w>o.d, len=Math.max(o.w,o.d);
    if(len<1.15)continue;
    const north=Math.abs(o.z-n)<.75, south=Math.abs(o.z-s)<.75;
    const west=Math.abs(o.x-l)<.75, east=Math.abs(o.x-r)<.75;
    if(!north&&!south&&!west&&!east)continue;
    const count=Math.max(2,Math.ceil(len/4.3)+1);
    for(let i=0;i<count;i++){
      const u=-len/2+.44+(len-.88)*i/(count-1);
      if(along){
        const x=o.x+u, z=o.z;
        if(clear(x,z,openings,1.1))continue;
        wallPier(kit,x,z,height,'x',north?1:-1,structural);
      }else{
        const x=o.x, z=o.z+u;
        if(clear(x,z,openings,1.1))continue;
        wallPier(kit,x,z,height,'z',west?1:-1,structural);
      }
    }
  }
}

function serviceDetails(kit,room,style,structural){
  const {l,r,n,s}=room, cx=(l+r)/2, cz=(n+s)/2;
  if(style==='quarters'){
    // Suspended bunk numbers and an exposed hot water return in the dormitory.
    for(const side of [-1,1]){
      const x=cx+side*7;
      for(const dx of [-.22,.22])
        kit.rod(dx<0?oxide:iron,[x+dx,3.05,n+.5],[x+dx,3.05,s-.5],.076,.076,'zinc');
      for(const z of [n+2,n+6,s-6,s-2]){
        kit.box(shadow,x,2.97,z,.8,.08,.16,[],'zinc');
        kit.box(iron,x,2.8,z,.65,.27,.075);
        kit.box(0xe8ba77,x,2.8,z,.51,.084,.085,[],'lamp');
      }
    }
  }else if(style==='infirmary'){
    // Paired operating lights, each hung from an articulated ceiling carrier.
    for(const x of [cx-4,cx+4]){
      kit.box(iron,x,3.23,cz,.23,.16,s-n-2,[],'zinc');
      for(const z of [cz-4,cz+4]){
        kit.rod(iron,[x,3.19,z],[x,2.82,z],.054);
        kit.rod(0x416462,[x,2.84,z],[x,2.67,z],.37,.52,'enamel',12);
        for(let k=0;k<5;k++){
          const a=k*2*Math.PI/5,u=x+.28*Math.sin(a),v=z+.28*Math.cos(a);
          kit.rod(0xc6d8c9,[u,2.69,v],[u,2.648,v],.102,.102,'lamp',8);
        }
      }
    }
  }else if(style==='armory'){
    // A low bridge crane gives the ordnance hall an unmistakable working scale.
    const railY=3.04, railZ=Math.min(3.15,(s-n)*.27);
    for(const side of [-1,1])
      kit.box(iron,cx,railY,cz+side*railZ,r-l-2.4,.12,.15,[],'zinc');
    kit.box(iron,cx+1.8,railY+.17,cz,.17,.21,railZ*2+.35,[],'zinc');
    kit.box(black,cx+1.8,railY+.34,cz,.34,.22,.45,[],'zinc');
    kit.rod(black,[cx+1.8,railY+.28,cz],[cx+1.8,railY-.9,cz],.018);
    kit.box(oxide,cx+1.8,railY-1.02,cz,.18,.22,.1,[],'zinc');
    for(const x of [l+2.2,r-2.2]){
      kit.box(iron,x,3.12,cz,.16,.18,s-n-1.7,[],'zinc');
    }
  }else if(style==='laboratory'){
    // Airlock ribs and a suspended technical spine divide the open lab.
    for(const x of [17.85,19.35]){
      for(const side of [-1,1]){
        kit.box(iron,x,1.52,side*1.63,.18,3.04,.22,[],'zinc');
        kit.solid(x,1.52,side*1.63,.18,3.04,.22);
      }
      kit.box(iron,x,3.06,0,.2,.18,3.52,[],'zinc');
      kit.box(black,x,2.93,0,.08,.08,3.2,[],'zinc');
    }
    for(const z of [-4.9,-2.55,2.55,4.9])
      kit.box(iron,cx+.55,3.19,z,r-l-3.4,.1,.22,[],'zinc');
    for(const x of [22.5,28.5,34.5]){
      kit.rod(oxide,[x,3.12,n+.9],[x,3.12,s-.9],.065);
      kit.rod(black,[x,3.05,n+.9],[x,3.05,s-.9],.038);
    }
    kit.box(concreteDark,32,2.72,7.73,4.8,.32,.18);
    kit.box(gold,32,2.55,7.86,4.36,.045,.03,[],'lamp');
  }else if(style==='bunker'){
    // Heavy counterweight housing and rails above the blast threshold.
    kit.box(iron,0,3.28,13.2,5.2,.32,.95,[],'zinc');
    kit.box(concreteDark,0,3.52,13.2,5.65,.18,1.2);
    for(const side of [-1,1]){
      kit.box(iron,side*2.12,1.64,12.92,.18,3.02,.24,[],'zinc');
      kit.solid(side*2.12,1.64,12.92,.18,3.02,.24);
      for(let i=0;i<5;i++)kit.box(i%2?black:hazard,side*2.14,.42+i*.41,13.06,.08,.15,.04,[],'zinc');
    }
    kit.rod(black,[-2.05,3.02,13.48],[2.05,3.02,13.48],.038);
    for(const z of [15.1,17.25,23.4,26.2]){
      kit.box(concretePale,cx,3.47,z,r-l-1.9,.12,.36);
      kit.box(shadow,cx,3.395,z,r-l-2.1,.03,.16,[],'zinc');
    }
  }else if(style==='generator'){
    for(const side of [-1,1]){
      const z=cz+side*2.1;
      kit.rod(oxide,[l+.55,2.88,z],[r-.55,2.88,z],.18,.18,'zinc',12);
      for(let x=l+1.5;x<r-.6;x+=2.6){
        kit.rod(iron,[x-.06,2.88,z],[x+.06,2.88,z],.244,.244,'zinc',12);
        kit.box(hazard,x,3.18,z,.08,.42,.09);
      }
    }
    kit.box(iron,cx,3.14,cz,r-l-2.7,.15,.17,[],'zinc');
    kit.box(black,cx-1.4,2.98,cz,.36,.28,.42,[],'zinc');
    kit.rod(oxide,[cx-1.4,2.88,cz],[cx-1.4,2.2,cz],.018);
  }
  // Sparse, flush wall vents keep the concrete reading as a machine enclosure.
  if(style==='armory'||style==='bunker'){
    const x=l+3.05, z=n+.83;
    kit.box(black,x,2.48,z,1.75,1.0,.06,[],'zinc');
    for(let i=0;i<7;i++)kit.box(iron,x,2.11+i*.125,z+.035,1.62,.048,.025,[],'zinc');
  }
}

/**
 * Add a room's structural shell. `walls` are the level-data wall segments,
 * `openings` are doors/thresholds used only to keep piers outside clearance.
 */
export function brutalRoom(kit,sector,walls,openings){
  const {l,r,n,s,style,structural,hero}=sector;
  wallPiers(kit,walls,sector,openings,structural,!!hero);
  ceilingFrame(kit,(l+r)/2,n,s,r-l,!!hero,structural);
  if(hero){
    // A deeper inner bearing course gives hero rooms a heavier silhouette.
    for(const [x,z,w,d] of [
      [(l+r)/2,n+.3,r-l-.8,.3],[(l+r)/2,s-.3,r-l-.8,.3],
      [l+.3,(n+s)/2,.3,s-n-.8],[r-.3,(n+s)/2,.3,s-n-.8],
    ])kit.box(concreteDark,x,3.14,z,w,.22,d);
  }
  serviceDetails(kit,{l,r,n,s},style,structural);
}

/** Generate all portal surrounds and breach embayments from level metadata. */
export function thresholdStructure(kit,map){
  for(const t of map.thresholds??[])
    portal(kit,{x:t.x,z:t.z,width:t.width,height:t.height,axis:t.axis,style:t.style??'standard'});
  for(const d of map.doors??[]){
    if(!d.style||d.style==='standard')continue;
    portal(kit,{
      x:d.x,z:d.z,width:Math.max(d.w,d.d),height:d.h,
      axis:d.w>d.d?'x':'z',style:d.style,
    });
  }
  for(const b of map.barricades??[])breachFrame(kit,b);
}

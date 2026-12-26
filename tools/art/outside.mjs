import {part,iron,black,white,gold,oxide} from './kit.mjs';
const sides=[-1,1],mint=0x84ffda,red=0xff4b26;
const tau=Math.PI*2;
function laneArt(l){
  const tunnel=l.height<0,east=l.left>0;
  const {box,rod,deck,finish}=part(tunnel?east?'Isolation':'Relay':east?'Extraction':'Garage',[0,l.height,0],[0,0,0]);
  const x=(l.right+l.left)/2,z=(l.south+l.north)/2;
  const len=l.right-l.left-14;
  deck(x-len/2,x+len/2,l.north,l.south,.012,0x898d89,'tread',(_,v)=>Math.min(1,.3+Math.min(l.south-v,v-l.north)));
  // Emergency spill strips at the edge of the service channels and roof decks.
  for(const side of sides){
    const v=z+side*1.44;
    for(let j=-3;j<=3;j++){
      box(black,x+j, .034,v,.94,.034,.148,[],'zinc');
      box(tunnel?mint:gold,x+j,.056,v,.59,.01,.048,[],'lamp');
    }
    if(tunnel&&side===1)for(const u of [x-3,x,x+3]){
      box(iron,u,2.94,z,.19,.23,3.21,[],'zinc');
      box(black,u,2.8,z,.26,.09,1.28,[],'zinc');
      box(mint,u,2.745,z,.18,.025,1.15,[],'lamp');
    }
  }
  if(!tunnel){
    const markerZ=east?25.1:-31.56;
    box(iron,x,1.08,markerZ-.18,.095,2.16,.095,[],'zinc');
    box(black,x,2.14,markerZ-.14,.56,.38,.12,[],'zinc');
    box(iron,x,.08,markerZ-.18,.37,.16,.34,[],'zinc');
  }
  if(tunnel){
    for(const side of sides){
      const v=z+side*1.664;
      box(east?0x94aaa6:0x786758,x,1.63,v,len,3.34,.066,[],east?'porcelain':'zinc');
      box(iron,x,.26,v-side*.065,len,.46,.094);
      rod(east?iron:oxide,[x-len/2,2.92,z+side*1.22],[x+len/2,2.92,z+side*1.22],.133);
      for(let i=-3;i<=3;i++){
        const u=x+i*2.94;
        box(iron,u,1.31,v-side*.068,.183,2.62,.17);
        rod(black,[u,2.18,v-side*.09],[u,3.26,z+side*.79],.124);
        box(east?mint:gold,u,.36,v-side*.155,.117,.36,.04,[],'lamp');
        if(side<0){
          box(iron,u,3.19,z,.29,.18,1.85);
          box(i%2?iron:east?mint:red,u,3.08,z,.16,.06,1.37,[],'lamp');
        }
      }
    }
    if(east){
      for(const u of [14,19,24]){
        box(black,u,1.62,33.45,2.68,2.71,.133);
        box(0x304e51,u,1.52,33.53,2.33,2.18,.054,[],'glass');
        for(const a of sides){
          box(iron,u+a*1.135,1.53,33.6,.16,2.17,.104);
          box(u===24?red:mint,u+a*.96,1.55,33.59,.057,1.97,.079,[],'lamp');
        }
        for(let i=0;i<5;i++){
          if(u===24)rod(0x8ca6a4,[24.21,1.53,33.59],[24.21+.68*Math.cos(i*3),1.53+.81*Math.sin(i*3),33.59],.012);
          else box(iron,u-.68+.34*i,1.53,33.58,.046,2.07,.077);
        }
      }
    }else{
      for(const u of [-25,-19,-13]){
        box(iron,u,1.55,33.46,2.45,2.21,.154);
        for(let i=-2;i<=2;i++){
          const q=u+i*.442;
          box(black,q,1.44,33.553,.337,1.42,.063);
          rod(oxide,[q,.87,33.631],[q,1.84,33.631],.078);
          box(i===1?red:gold,q,2.35,33.551,.228,.084,.039,[],'lamp');
        }
      }
    }
  }else{
    for(const side of sides){
      const v=z+side*3.5;
      for(let j=-3;j<=3;j++){
        const u=x+j*3,base=-Math.max(0,Math.abs(j*3)-len/2)*.5;
        rod(iron,[u,1.31+base,v],[u,1.78+base,v],.066);
        rod(j%2===0?mint:red,[u,1.78+base,v],[u,1.94+base,v],.094,.082,'lamp');
        if(j>=-1&&j<=1){
          box(0x6f7b74,u,-1.77,v+side*.366,2.83,3.19,.073,[],'zinc');
          for(let i=0;i<8;i++)box(iron,u,-3.22+i*.401,v+side*.415,2.8,.033,.051);
          box(gold,u,-.112,v+side*.415,2.91,.098,.051);
        }
      }
    }
    // Bolt-on crash rails frame the approach without rising above existing cover.
    for(const a of sides){
      const v=z+a*3.14;
      box(0x747867,x,.72,v,8,1.36,.083,[],'zinc');
      for(let j=-3;j<=3;j++){
        const u=x+j*1.18;
        box(iron,u,.73,v-a*.081,.114,1.37,.135);
        box(j%2?gold:black,u,1.21,v-a*.142,1.16,.173,.089);
        box(east?mint:gold,u,.26,v-a*.166,.312,.065,.074,[],'lamp');
      }
      for(const y of [.57,.83])rod(iron,[x-4,y,v-a*.112],[x+4,y,v-a*.112],.041);
    }
    if(east){
      for(let i=0;i<48;i++){
        const a=i*tau/48;
        box(i%6===0?gold:white,x+2.49*Math.cos(a),.029,z+2.49*Math.sin(a),.179,.019,.331,[0,-a,0]);
      }
      for(const a of sides)box(white,x+a*.831,.032,z,.33,.028,3.03);
      box(white,x,.03,z,1.67,.025,.29);
      rod(iron,[32,1.1,26.92],[32,4.23,26.92],.041);
      for(let i=0;i<5;i++){
        rod(i%2?white:oxide,[32+.263*i,4.11-.031*i*i,26.92],[32+.263*(i+1),4.11-.031*(i+1)**2,26.92],.217-i*.031,.186-i*.031,'fabric');
      }
    }else{
      for(const a of sides){
        for(let i=-3;i<=3;i++)box(gold,x+i,.029,z+a*1.97,.41,.015,.098,[0,a*.48,0]);
      }
    }
  }
  finish();
}
function motorPool(map){
  const {box,rod,panel,deck,finish}=part('MotorPool',[0,0,0],[0,0,0]);
  deck(-39,-18,-24,-13,.002,0x7a7770,'tread',(x,z)=>.74+.22*Math.sin(x+z*.26));
  // Open-front maintenance shed. End piers sit inside existing solid walls.
  for(const x of [-38.92,-18.08]){
    for(const z of [-23.8,x< -30?-20.26:-18.75]){
      box(iron,x,2.32,z,.28,4.64,.27);
      for(let j=0;j<6;j++)box(j%2?black:gold,x,.22+j*.23,z,.32,.219,.3);
    }
  }
  for(const z of [-23.72,-20.25,-15.35]){
    box(iron,-28.5,3.97,z,21.12,.19,.18);
    for(let j=0;j<14;j++){
      const x=-39+j*1.5;
      rod(oxide,[x,4+j%2*.76,z],[x+1.5,4+(1-j%2)*.76,z],.065);
    }
    box(black,-28.5,4.76,z,21.37,.15,.21);
    for(const x of [-35,-29,-23])box(gold,x,3.84,z,1.89,.091,.165,[],'lamp');
  }
  for(const side of sides){
    box(0x707a73,-28.5,5.29,-19.55+side*2.5,22.18,.165,5.24,[side*.193,0,0],'zinc');
    panel(oxide,[-28.5+side*10.77,4.8,-24.54],[-28.5+side*10.77,5.79,-19.55],[-28.5+side*10.77,4.8,-14.55],null,'zinc');
  }
  // Cantilever supports to the open edge of the canopy.
  for(const x of [-38.92,-18.08])rod(iron,[x,2.76,x< -30?-20.26:-18.75],[x,4.72,-15.24],.117);
  for(const [u,len] of [[-35.5,7],[-22.5,9]]){
    box(0x908877,u,1.78,-12.672,len,3.56,.036,[],'zinc');
    box(black,u,3.57,-12.6,len,.17,.24);
    for(let j=-1;j<=1;j++){
      box(iron,u+j*2.14,1.72,-12.574,.136,3.44,.178);
      box(black,u+j*2.14,.52,-12.48,.23,1.04,.123);
      for(let i=0;i<3;i++)box(gold,u+j*2.14,.21+i*.33,-12.41,.25,.123,.044,[0,0,.24]);
    }
  }
  finish();
  for(const p of map.props.filter(p=>p.z< -12&&['truck','jeep'].includes(p.type))){
    const {box,rod,panel,finish}=part('Transport_'+Math.abs(p.x),[p.x,0,p.z],[0,p.rot||0,0]);
    const truck=p.type==='truck',nose=truck?3:1.705;
    const paint=truck?0x697059:0x808068, glass=0x2e4445;
    // Chamfered hood, swept split windshield and extra canvas hoops.
    const front=truck?2.99:1.7, back=truck?1.26:.23,hw=truck?.995:.824;
    const low=truck?1.53:1.22,high=truck?2.42:1.91;
    const top=front-(truck?.31:.47);
    panel(paint,[-hw,low,front],[-hw,low-.26,front+.035],[hw,low-.26,front+.035],[hw,low,front]);
    box(paint,0,high+.061,(top+back)/2,hw*2+.09,.115,top-back+.13);
    rod(iron,[0,low,front],[0,high,top],.038);
    for(const a of sides){
      const x=a*hw;
      panel(glass,[0,low,front],[0,high,top],[x,high,top],[x,low,front],'glass');
      panel(glass,[x,low,front],[x,high,top],[x,high,back],[x,low,back],'glass');
      rod(iron,[x,low,front],[x,high,top],.053);
      rod(iron,[x,low,back],[x,high,back],.052);
      rod(iron,[x,low,front],[x,low,back],.039);
      rod(black,[x*.77,low,front+.027],[x*.27,low+.27,front-(front-top)*.27/(high-low)+.026],.018);
      box(paint,x,low-.39,(front+back)/2,.079,.697,front-back);
      box(black,x*1.054,low-.17,back+.27,.064,.061,.208);
      box(white,x*1.055,low-.37,(front+back)/2,.045,.21,.21,[Math.PI/4,0,0]);
      if(truck){
        panel(0x656751,[a*1.067,2.26,-2.78],[a*.788,2.67,-2.78],[0,2.67,-2.78],[0,2.26,-2.78],'fabric');
        panel(0x656751,[a*1.067,2.26,-2.78],[a*.788,2.67,-2.78],[a*.788,2.67,.43],[a*1.067,2.26,.43],'fabric');
        panel(0x656751,[a*1.067,2.26,.43],[a*.788,2.67,.43],[0,2.67,.43],[0,2.26,.43],'fabric');
        if(a===1)box(0x62664e,0,2.661,-1.19,1.59,.046,3.23,[],'fabric');
        for(let j=0;j<5;j++){
          const v=-2.69+j*.728;
          rod(leather,[a*1.083,2.25,v],[a*.789,2.69,v],.029);
          rod(leather,[a*.789,2.69,v],[0,2.69,v],.029);
        }
      }else{
        rod(iron,[a*.78,1.04,-1.24],[a*.78,1.86,.33],.058);
        box(paint,a*.74,1.16,-.52,.14,.13,1.84);
        box(leather,a*.48,1.31,-.71,.58,.37,.18,[.15,0,0]);
      }
      for(const v of truck?[1.8,-1.6]:[1.2,-1.2]){
        const u=a*(truck?1.25:1.04);
        box(paint,u*.88,1.015,v,.41,.097,.746);
        for(const b of sides)box(paint,u*.88,.881,v+b*.486,.407,.084,.385,[b*.77,0,0]);
        rod(iron,[u,.45,v],[u+a*.05,.45,v],.269);
        rod(black,[u+a*.051,.45,v],[u+a*.09,.45,v],.117);
      }
      rod(white,[a*.67,1.02,nose],[a*.67,1.02,nose+.061],.134,.114,'lamp');
      if(truck){
        rod(iron,[a*.97,1.61,2.73],[a*1.301,1.984,2.71],.033);
        box(black,a*1.3,2.04,2.71,.15,.236,.065);
        for(let j=0;j<5;j++)box(leather,a*1.061,2.02,-2.7+j*.71,.06,1.173,.065);
      }
    }
    box(black,0,.84,nose,.99,.409,.077);
    for(let i=-3;i<=3;i++)box(iron,i*.124,.84,nose+.05,.064,.371,.033);
    box(iron,0,.56,nose,1.923,.17,.19);
    finish();
  }
}
function landmarks(){
  const {rod,box,finish}=part('Transmitter',[40,0,-32],[0,0,0]);
  for(let i=0;i<7;i++){
    const y=i*2.05,w=.81-.091*i,v=w-.091;
    for(const a of sides){
      rod(i%2?white:oxide,[a*w,y,w],[a*v,y+2.05,v],.082);
      rod(iron,[a*w,y,w],[-a*v,y+2.05,v],.042);
      rod(iron,[a*w,y,w],[0,y+2.05,-v],.043);
      rod(iron,[a*w,y,w],[0,y,-w],.048);
    }
    rod(i%2?white:oxide,[0,y,-w],[0,y+2.05,-v],.087);
  }
  for(const y of [7,11.3]){
    rod(white,[0,y,0],[.68,y+.26,.64],.234,1.154,'enamel',14);
    rod(iron,[.68,y+.26,.64],[1.38,y+.57,1.37],.068);
  }
  box(iron,0,14.88,0,.125,.98,.125);
  finish();
  const tank=part('Waterworks',[-40,0,32],[0,0,0]);
  for(let i=0;i<4;i++){
    const pt=(j,y)=>[2.2*Math.cos(j*Math.PI/2),y,2.2*Math.sin(j*Math.PI/2)];
    tank.rod(oxide,pt(i,.25),pt(i+1,4.8),.079);
    tank.rod(iron,pt(i,4.8),pt(i+1,.25),.079);
  }
  tank.rod(iron,[0,7.29,0],[0,8.46,0],3.25,.16,'zinc',16);
  for(const y of [4.81,5.27,6.86,7.17])tank.rod(oxide,[0,y,0],[0,y+.105,0],3.065,3.065,'enamel',16);
  for(const a of sides)tank.rod(iron,[a*.28,0,3.11],[a*.28,7.55,3.11],.053);
  for(let i=1;i<24;i++)tank.rod(iron,[-.28,i*.322,3.11],[.28,i*.322,3.11],.036);
  tank.finish();
}
const leather=0x453f2d;
export function outside(map,lanes){
  for(const l of lanes)laneArt(l);
  motorPool(map);
  landmarks();
  services();
  // One merged set of utility ceilings, ribbed drip pans and route paint.
  const kit=part('ServiceSpine',[0,0,0],[0,0,0]);
  for(const {bounds:[l,n,r,s],cold} of map.passages){
    const x=(l+r)/2,z=(n+s)/2,along=r-l>s-n;
    const length=Math.max(r-l,s-n),half=Math.min(r-l,s-n)/2;
    const accent=cold?mint:gold;
    const point=(u,y,v)=>along?[x+u,y,z+v]:[x+v,y,z+u];
    kit.deck(l,r,n,s,.016,0x757e7c,'tread',(u,v)=>.56+.35*Math.min(1,u-l,r-u,v-n,s-v));
    for(const side of sides){
      const edge=side*(half-.46);
      kit.rod(side>0?oxide:iron,point(-length/2,3.31,edge),point(length/2,3.31,edge),.115,.115,'zinc');
      kit.box(accent,...point(0,.031,edge),along?length:.09,.013,along?.09:length);
    }
    const bays=Math.ceil(length/3.6);
    for(let j=0;j<bays;j++){
      const u=length*((j+.5)/bays-.5);
      kit.box(black,...point(u,3.48,0),along?.23:half*2,.17,along?half*2:.23,[],'zinc');
      kit.box(iron,...point(u,3.31,0),along?.48:1.61,.17,along?1.61:.48);
      for(const d of [-.12,.12])kit.box(accent,...point(u+d,3.21,0),along?.08:1.46,.049,along?1.46:.08,[],'lamp');
      for(const side of sides)for(let k=-1;k<=1;k++)
        kit.box(accent,...point(u+k*.28,.034,side*(half-.7)),.14,.012,.32,[0,along?.47:1.1,0]);
    }
  }
  // Cabling from the aerial to the receiver, pump risers into the west hall.
  for(const h of [2.92,3.14]){
    kit.rod(oxide,[-40,h,32],[-37,h,32],.095);
    kit.rod(iron,[40,h,-32],[37,h,-32],.062);
  }
  for(let i=0;i<6;i++){
    kit.box(iron,38.22+i*.42,1.5,-33.58,.4,2.94,.24,[],'zinc');
    for(let j=0;j<5;j++)kit.box(j===i%5?mint:black,38.22+i*.42,1.1+j*.22,-33.44,.27,.088,.05,[],'lamp');
  }
  kit.finish();
  for(const [i,o] of map.walls.filter(o=>o.h===4.5).entries()){
    const len=Math.max(o.w,o.d);
    const {box,rod,finish}=part('Fence_'+i,[o.x,0,o.z],[0,o.w>o.d?0:Math.PI/2,0]);
    box(iron,0,4.56,0,len,.17,.73);
    for(let j=0;j<=Math.ceil(len/5);j++){
      const u=(len-.51)*(j/Math.ceil(len/5)-.5);
      box(0x736e60,u,2.29,0,.39,4.58,.866,[],'masonry');
      rod(iron,[u,4.5,0],[u,5.57,.29],.051);
      if(j%3===0)box(red,u,5.58,.29,.145,.165,.145,[],'lamp');
    }
    for(let j=0;j<3;j++)rod(black,[-len/2,4.81+j*.28,.085+j*.078],[len/2,4.81+j*.28,.085+j*.078],.021,.021,'enamel',5);
    finish();
  }
}

// Continuous visual connections between buildings. Suspended pipe bridges
// sit above head height and their feet lie inside the existing wall slabs.
function services(){
  for(const [key,x,z,yaw,len] of [
    ['AnnexLink',-17,18,0,6],['WardLink',27,-10.5,Math.PI/2,5],
    ['EastLink',14.25,0,0,3.5],['WestLink',-14.25,0,0,3.5],
    ['FuelLink',-27,11,Math.PI/2,6],['CoolingLink',34,14,Math.PI/2,12]
  ]){
    const {box,rod,finish}=part(key,[x,key==='CoolingLink'?2:0,z],[0,yaw,0]);
    const wide=key==='WardLink'?1.96:1.36;
    for(const side of sides){
      const v=side*wide;
      box(iron,0,3.52,v,len+.5,.19,.157);
      rod(side===1?oxide:iron,[-len/2-.2,3.79,v],[len/2+.2,3.79,v],.144);
      for(let j=0;j<=len;j+=1.5){
        const u=j-len/2;
        rod(black,[u,3.79,v],[u+.084,3.79,v],.194);
      }
      for(const end of sides){
        const u=end*len/2;
        const base=key==='CoolingLink'&&end===-1?1.78:2.64;
        if(key==='CoolingLink')box(iron,u,(base+3.49)/2,v,.18,3.49-base,.17);
        rod(iron,[u,base,v],[u-end*.75,3.49,v],.079);
      }
    }
    for(let j=0;j<=len;j+=1.5)box(iron,j-len/2,3.47,0,.138,.098,wide*2+.29);
    box(0x596258,0,4.07,0,len+.4,.107,2*wide+.62,[],'zinc');
    for(let i=0;i<len;i+=3)box(key==='WardLink'?mint:gold,i-len/2+.68,3.372,0,.146,.082,1.68,[],'lamp');
    finish();
  }
  // Loading bay stencils and drainage strips around the perimeter ring road.
  for(const [key,x,z,yaw,len] of [
    ['EastRoad',43,0,Math.PI/2,73],['WestRoad',-43,0,Math.PI/2,73],
    ['NorthRoad',0,-36.93,0,85],['SouthRoad',0,31.64,0,69],
    ['DepotYard',28,14,0,21],['FuelYard',-27,26,0,22]
  ]){
    const {box,finish}=part(key,[x,0,z],[0,yaw,0]);
    for(let j=0;j<len-2;j+=3.3){
      const u=j-len/2+1.2;
      box(0xd7bb74,u,.002,0,1.73,.011,.103);
      for(const a of sides){
        box(0xbcb5a2,u,.003,1.78*a,3.21,.014,.06);
        if(key.endsWith('Yard'))box(gold,u,.005,2.87*a,.07,.011,2.11);
      }
      if(j%2<.5){
        box(black,u,.012,-1.47,1.13,.013,.34);
        for(let k=-4;k<=4;k++)box(iron,u+k*.116,.022,-1.47,.052,.014,.32);
      }
    }
    finish();
  }
}

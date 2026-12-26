import {part,iron,black,white,gold,oxide} from './kit.mjs';
import {concrete,concretePale,concreteDark,shadow} from './brutal.mjs';

export function facades(){
  const half=Math.PI/2;
  const wings=[
    ['Barracks',0,-9.7,0,12.2,6.85,0xae7962],
    ['Triage',12.2,0,-half,9.7,7.8,0x91b2a7],
    ['Generator',0,9.7,Math.PI,12.2,4.85,0x908672],
    ['Armory',-12.2,0,half,9.7,5.65,0x98977b]
  ];
  for(const [name,x,z,yaw,width,h,color] of wings){
    const {box,rod,panel,solid,finish}=part(name,[x,0,z],[0,yaw,0]);
    const hospital=name==='Triage', north=name==='Barracks', plant=name==='Generator';
    const accent=hospital?0x62c7bb:plant?gold:oxide;
    function pane(u,y,w,height,lit){
      const f=.195;
      box(black,u,y,f,w+.16,height+.16,.15);
      for(const s of [-1,1]){
        // Separate dirty lights, blackout inserts and uneven blinds.
        const glow=hospital?[0x809897,0x9aa9a2,0x636f6a]:[0xc18c54,0xcdad78,0x806248];
        for(let j=0;j<3;j++){
          const row=y+height*(j-1)/3;
          const index=Math.floor(Math.abs(u*11+j*5+s*4));
          const on=lit&&index%9!==1;
          box(on?glow[index%3]:0x354349,u+s*w*.25,row,.274,w*.48,height*.328,.023,[],on?'lamp':'glass');
          box(iron,u+s*w*.25,row-height/6,.305,w*.5,.028,.055);
          if(index%7===0)for(let t=0;t<3;t++)
            box(black,u+s*(.19+t*.04)*w,row+.036*t,.303,.022,height*.29,.016,[0,0,.34-t*.44]);
        }
        box(iron,u+s*w*.5,y,.31,.063,height+.08,.13);
        box(iron,u,y+s*height*.5,.31,w+.18,.075,.13);
      }
      box(iron,u,y,.32,.054,height,.1);
      box(iron,u,y+.18,.32,w,.045,.1);
      box(0x79766a,u,y-height*.5-.09,.3,w+.36,.105,.38);
      // Deep in-situ frames turn the repeated openings into punched concrete,
      // not applied windows. The reveal stays outside the glazed opening.
      box(concrete,u,y+height*.5+.22,.34,w+.66,.2,.5);
      box(concretePale,u,y+height*.5+.335,.36,w+.44,.055,.56);
      for(const s of [-1,1]){
        box(concrete,u+s*(w/2+.2),y,.34,.31,height+.22,.48);
        box(concreteDark,u+s*(w/2+.355),y-height*.06,.365,.07,height*.72,.51);
      }
      box(concretePale,u,y-height*.5-.19,.37,w+.58,.16,.5);
      box(concreteDark,u,y-height*.5-.29,.345,w+.32,.07,.42);
      if(lit)for(let k=0;k<4;k++)box(iron,u,y+height*.43-k*.094,.36,w+.06,.035,.04,[.25,0,.024]);
      else if(u<0)for(const s of [-1,1])box(0x79543a,u,y+s*.15,.43,w+.17,.16,.055,[0,0,s*.24]);
    }
    // Lower leaves follow the physical walls including both destructible sections.
    for(const s of [-1,1]){
      const gaps=hospital&&s===1?[[1.4,3],[6,width]]:name==='Armory'&&s===-1?[[1.4,4],[7,width]]:[[1.4,width]];
      for(const [lo,hi] of gaps){
        const u=s*(lo+hi)*.5;
        box(color,u,1.78,.067,hi-lo,3.56,.13,[],'masonry');
        box(iron,u,.34,.12,hi-lo,.68,.14,[],'zinc');
        box(accent,u,.77,.145,hi-lo,.105,.043);
        box(0xa29e8e,s*(lo+.14),1.8,.146,.28,3.6,.23);
        solid(u,1.8,.07,hi-lo,3.6,.14);
        if(hi-lo>5){
          pane(s*7.35,1.93,2.21,1.39,hospital||s===1);
          box(iron,s*3.85,1.44,.2,2.41,1.07,.17,[],'zinc');
          for(let i=0;i<6;i++)box(black,s*3.85,1.08+i*.14,.31,2.25,.065,.094,[.35,0,0]);
        }
      }
      const drain=s*(width-.65);
      rod(iron,[drain,.13,.26],[drain,h,.26],.093);
      for(let j=1;j<h;j+=1.55)rod(oxide,[drain,j,.26],[drain,j+.078,.26],.125);
      rod(iron,[s*1.64,2.45,.23],[s*1.64,3.11,1.35],.056);
      for(let i=0;i<5;i++)box(i%2?black:gold,s*1.56,.28+i*.27,.28,.23,.24,.044,[0,0,-.19*s]);
    }
    box(iron,0,3.45,.03,width*2,.29,.62);
    box(black,0,3.15,.72,4.36,.18,1.95,[-.085,0,0],'zinc');
    box(accent,0,3.07,1.68,4.36,.14,.09);
    box(hospital?0xaaffee:0xffca77,0,3.02,.94,1.56,.07,.122,[],'lamp');
    solid(0,3.14,.72,4.36,.23,1.95);
    // Deep returns and roof slopes keep the skyline readable at grazing angles.
    const height=h-3.56;
    box(color,0,3.56+height/2,-1.96,2*width,height,4.16,[],plant?'zinc':'masonry');
    solid(0,3.56+height/2,-1.96,2*width,height,4.16);
    for(const s of [-1,1])box(iron,0,h+.35,-1.96+s*1.39,width*2+.53,.18,3.04,[s*.29,0,0],'zinc');
    box(iron,0,h+.81,-1.96,width*2+.57,.19,.27);
    box(black,0,h-.08,.65,width*2+.45,.2,.21);
    for(let i=-3;i<=3;i++){
      const u=i*width/3.65;
      if(north&&i===0)continue;
      if(height>1.95)pane(u,3.56+height*.51,1.69,height*.54,((i+8)%3===0||hospital&&i===0));
      else box(iron,u,4.21,.2,1.75,.68,.22,[],'zinc');
      box(iron,u-1.13,h-.28,.27,.12,.88,.16,[-.7,0,0]);
    }
    // Low perimeter parapet, cable trays, porcelain insulators and conduit drops.
    for(const s of [-1,1]){
      const u=s*(width-1.19);
      for(let j=0;j<3;j++){
        const y=2.64+j*.115;
        rod(j===2?oxide:iron,[s*2.25,y,.26],[u,y,.26],.038);
        rod(iron,[u-s*j*.15,y,.27],[u-s*j*.15,.29,.27],.046);
        for(let i=0;i<4;i++)box(black,u-s*j*.15,.32+i*.62,.265,.121,.046,.14);
      }
      for(let j=0;j<6;j++)box(black,s*(2.55+j*.96),2.78,.31,.062,.42,.085);
      const x=s*2.21;
      box(black,x,1.84,.24,.55,.93,.22);
      box(0x697469,x,1.84,.36,.49,.87,.064);
      for(let k=0;k<5;k++)box(iron,x,1.52+k*.06,.404,.36,.028,.031);
      for(let k=0;k<3;k++)box(k===1?oxide:gold,x-.13+k*.13,2.09,.402,.067,.057,.035);
      for(let k=0;k<3;k++){
        const a=s*(width-2.75);
        if(k===0)box(iron,a,h+1.08,-.44,.074,1.15,.085);
        rod(white,[a,h+1.12+k*.17,-.44],[a,h+1.21+k*.17,-.44],.08);
        const span=t=>[a*(1-2*t),h+1.18+k*.17-2.35*t*(1-t),-.44];
        if(s>0)for(let j=0;j<10;j++)rod(black,span(j/10),span((j+1)/10),.015,.015,'enamel',5);
      }
    }
    if(plant||!hospital&&!north){
      for(const u of [-7,-5.6]){
        rod(oxide,[u,h,-1.94],[u,h+3,-1.94],.49,.35,'zinc',12);
        for(let i=0;i<3;i++)rod(iron,[u,h+1+i*.85,-1.94],[u,h+1.15+i*.85,-1.94],.49);
      }
    }else{
      const u=north?-6:5;
      rod(iron,[u,h,-1.6],[u,h+4.2,-1.6],.09,.036);
      for(let i=0;i<3;i++)box(iron,u,h+3.8-i*.37,-1.6,1.25+i*.53,.05,.052);
      box(0xff3012,u,h+4.21,-1.6,.13,.17,.13,[],'lamp');
      for(const side of [-1,1])rod(black,[u,h+2.9,-1.6],[u+side*2,h+.66,-1.6],.016);
    }
    if(north){
      // The clock froze when Outpost 13 lost power at 18:42. Its block is now a
      // flat-capped communications mass rather than a domestic pitched tower.
      box(0x988974,0,6.42,-.78,4.17,5.66,2.88,[],'masonry');
      solid(0,6.42,-.78,4.17,5.66,2.88);
      for(const s of [-1,1]){
        box(0xb9b298,s*1.92,6.38,.72,.32,5.54,.41);
        box(concreteDark,s*2.12,6.27,.34,.27,5.32,1.0,[],'masonry');
        box(concrete,s*2.28,4.12,.42,.24,1.04,.86,[],'masonry');
        for(const y of [4.72,8.31])box(black,s*2.27,y,.9,.08,.1,.32,[],'zinc');
      }
      box(concrete,0,9.35,-.78,4.87,.18,3.4,[],'masonry');
      box(concretePale,0,9.48,-.78,5.38,.12,3.78,[],'masonry');
      box(concreteDark,0,9.22,.75,4.75,.11,.72,[],'masonry');
      box(black,0,9.08,.89,4.32,.08,.18,[],'zinc');
      box(iron,0,9.73,-1.25,1.72,.4,1.3,[],'zinc');
      for(const x of [-.55,.55]){
        box(black,x,9.91,-1.25,.27,.1,.72,[],'zinc');
        rod(black,[x,9.96,-1.25],[x,11.18,-1.25],.018);
      }
      for(const x of [-1.26,0,1.26]){
        box(concretePale,x,4.12,.72,.22,1.05,.32,[],'masonry');
      }
      for(const x of [-1.08,0,1.08]){
        box(black,x,4.82,.68,.77,1.81,.14);
        for(let i=0;i<10;i++)box(iron,x,4.1+i*.16,.81,.75,.071,.146,[.26,0,0]);
        box(concreteDark,x,3.62,.64,.94,.22,.3,[],'masonry');
      }
      rod(black,[0,7.34,.64],[0,7.34,.91],1.36,1.36,'enamel',32);
      rod(0x9a937d,[0,7.34,.92],[0,7.34,.96],1.21,1.21,'lamp',32);
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;
        box(black,1.05*Math.sin(a),7.34+1.05*Math.cos(a),.98,.067,i%3?.17:.26,.04,[0,0,-a]);
      }
      for(let i=0;i<60;i++){
        const a=i*Math.PI/30;
        box(iron,1.155*Math.sin(a),7.34+1.155*Math.cos(a),.99,.018,.07,.017,[0,0,-a]);
      }
      for(const [t,len] of [[6.7/12,.58],[42/60,.92]]){
        const a=t*2*Math.PI;
        rod(black,[0,7.34,1],[len*Math.sin(a),7.34+len*Math.cos(a),1],.066,.038);
      }
    }
    if(hospital){
      box(white,0,5.64,.53,2.45,2.45,.14);
      for(const a of [0,half])box(0xee311a,0,5.64,.63,1.91,.62,.09,[0,0,a],'lamp');
    }
    if(north||plant){
      const cable=t=>[t*width,4.1+1.8*t*t,.85+1.2*(1-t*t)];
      for(let i=-10;i<10;i++){
        rod(black,cable(i/10),cable((i+1)/10),.028);
        if(i%3===0){
          const [u,y,v]=cable(i/10);
          rod(black,[u,y,v],[u,y-.27,v],.024);
          rod(i%2?gold:iron,[u,y-.27,v],[u,y-.43,v],.105,.053,i%2?'lamp':'enamel');
        }
      }
    }
    finish();
  }

  // Courtyard massing. The four inner elevations share one continuous grammar:
  // stepped base, deep verticals, a heavy bearing band and shadowed floor channel.
  const mass=part('CourtyardMass',[0,0,0],[0,0,0]);
  const {box}=mass;
  const ns=[[-12.15,-1.9],[1.9,12.15]];
  const ew=[[-9.2,-1.9],[1.9,9.2]];
  for(const side of [-1,1]){
    const z=side*9.46;
    for(const [a,b] of ns){
      const u=(a+b)/2,w=b-a;
      box(concrete,u,.28,z,w,.56,.22,[],'masonry');
      box(concreteDark,u,.61,z,w,.11,.3,[],'masonry');
      box(concretePale,u,3.38,z,w,.2,.28,[],'masonry');
      box(shadow,u,3.2,z,w,.045,.06,[],'zinc');
      box(black,u,.026,side*9.16,w,.035,.17,[],'zinc');
    }
    for(const x of [-11.8,-4.85,4.85,11.8]){
      box(concrete,x,1.6,z,.32,3.12,.28,[],'masonry');
      box(concretePale,x,3.19,z,.44,.16,.36,[],'masonry');
      box(concreteDark,x- .11,1.6,z+side*.15,.06,2.87,.045,[],'zinc');
    }
    const x=side*11.97;
    for(const [a,b] of ew){
      const v=(a+b)/2,w=b-a;
      box(concrete,x,.28,v,.22,.56,w,[],'masonry');
      box(concreteDark,x,.61,v,.3,.11,w,[],'masonry');
      box(concretePale,x,3.38,v,.28,.2,w,[],'masonry');
      box(shadow,x,3.2,v,.06,.045,w,[],'zinc');
      box(black,side*11.66,.026,v,.17,.035,w,[],'zinc');
    }
    for(const zz of [-8.65,-4.05,4.05,8.65]){
      box(concrete,x,1.6,zz,.28,3.12,.32,[],'masonry');
      box(concretePale,x,3.19,zz,.36,.16,.44,[],'masonry');
      box(concreteDark,x+side*.15,1.6,zz-.11,.045,2.87,.06,[],'zinc');
    }
  }
  for(const x of [-11.7,11.7])for(const z of [-9.2,9.2]){
    box(concreteDark,x,.26,z,.72,.52,.72,[],'masonry');
    box(concrete,x,1.7,z,.56,3.34,.56,[],'masonry');
    box(concretePale,x,3.48,z,.7,.18,.7,[],'masonry');
    mass.solid(x,1.7,z,.56,3.34,.56);
  }
  // Shallow roof lantern frames at the two inner corners keep the eye low.
  for(const x of [-11.45,11.45])for(const z of [-8.85,8.85]){
    box(iron,x,3.72,z,.26,.4,2.1,[],'zinc');
    box(black,x,3.94,z,.08,.08,2.2,[],'zinc');
  }
  mass.finish();
}

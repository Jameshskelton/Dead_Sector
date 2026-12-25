import {part,iron,black,white,gold,oxide} from './kit.mjs';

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
        box(lit?(hospital?0x73cbbd:0xfcb266):0x36484c,u+s*w*.25,y,.274,w*.48,height,.023,[],lit?'lamp':'glass');
        box(iron,u+s*w*.5,y,.31,.063,height+.08,.13);
        box(iron,u,y+s*height*.5,.31,w+.18,.075,.13);
      }
      box(iron,u,y,.32,.054,height,.1);
      box(iron,u,y+.18,.32,w,.045,.1);
      box(0x79766a,u,y-height*.5-.09,.3,w+.36,.105,.38);
      if(lit)for(let k=0;k<4;k++)box(iron,u,y+height*.43-k*.094,.328,w,.035,.04,[.25,0,.024]);
      else if(u<0)for(const s of [-1,1])box(0x79543a,u,y+s*.15,.4,w+.13,.16,.055,[0,0,s*.24]);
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
      // The clock froze when Outpost 13 lost power at 18:42.
      box(0x988974,0,6.42,-.78,4.17,5.66,2.88,[],'masonry');
      solid(0,6.42,-.78,4.17,5.66,2.88);
      for(const s of [-1,1]){
        box(0xb9b298,s*1.92,6.38,.72,.32,5.54,.41);
        box(iron,s*1.19,9.76,-.79,2.73,.19,3.6,[0,0,-s*.41],'zinc');
        panel(0x816759,[0,10.24,1],[0,9.12,1],[s*2.36,9.12,1],null,'masonry');
      }
      box(iron,0,9.13,.68,4.71,.22,.74);
      for(const x of [-1.08,0,1.08]){
        box(black,x,4.82,.68,.77,1.81,.14);
        for(let i=0;i<10;i++)box(iron,x,4.1+i*.16,.81,.75,.071,.146,[.26,0,0]);
      }
      rod(black,[0,7.34,.64],[0,7.34,.91],1.36,1.36,'enamel',32);
      rod(0xbbab82,[0,7.34,.92],[0,7.34,.96],1.21,1.21,'lamp',32);
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;
        box(black,1.05*Math.sin(a),7.34+1.05*Math.cos(a),.98,.067,i%3?.17:.26,.04,[0,0,-a]);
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
}

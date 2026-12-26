import {iron,black,white,gold,oxide} from './kit.mjs';

const mint=0x92ffe0, red=0xd23724, linen=0xcfc9ad, leather=0x67503c;
const sides=[-1,1];
export function dress(name,kit,props){
  const {box,rod}=kit;
  const ward=name==='Infirmary';
  // These fixtures fit the existing physical props. Thin hangers and leads
  // are dressing so a raised IV bag never stops a bullet.
  for(const {x,z,type} of props){
    if(type==='bed'){
      for(const a of sides){
        for(const b of sides){
          const u=x+a*.92,v=z+b*.39;
          rod(iron,[u,.075,v],[u,.74,v],.037);
          if(ward)rod(black,[u-.044,.105,v],[u+.044,.105,v],.084);
        }
        rod(iron,[x+a*.92,.74,z-.39],[x+a*.92,.74,z+.39],.04);
      }
      const cloth=ward?0xb6cec4:x<0?0x676847:0x756855;
      box(cloth,x+.27,.56,z,1.19,.063,.84,[0,.033,0],'fabric');
      for(const a of sides)box(cloth,x+.28,.429,z+a*.414,1.17,.31,.04,[0,0,.043],'fabric');
      box(ward?white:0xa29b7d,x+.65,.606,z,.132,.03,.84);
      if(ward){
        rod(iron,[x-.81,.33,z-.4],[x-.81,2.11,z-.4],.026);
        rod(iron,[x-.96,2.1,z-.4],[x-.53,2.1,z-.4],.023);
        box(white,x-.61,1.87,z-.4,.16,.34,.08);
        box(x===30?red:0x427f76,x-.61,1.8,z-.4,.169,.146,.086);
        rod(white,[x-.61,1.72,z-.4],[x-.29,.62,z],.008);
        if(x===30){
          for(let j=0;j<12;j++)box(0x6a201b,x-.31+j*.048,.602,z+.14*Math.cos(j),.103,.01,.116,[0,j,0]);
        }
      }else{
        box(leather,x-.15,.131,z,.95,.218,.61,[0,x*.011,0]);
        for(const a of sides)box(black,x-.15+a*.31,.14,z,.061,.23,.63);
        if(z===-17&&x===-6){
          for(const a of sides){
            const u=x+a*.16;
            box(leather,u,.115,z+.69,.19,.2,.37,[0,a*.13,0]);
            rod(leather,[u,.16,z+.64],[u,.39,z+.64],.108);
          }
        }
      }
    }
    if(type==='locker'){
      for(const a of sides){
        for(let i=0;i<4;i++)box(black,x+a*.129,1.81-i*.064,z+.263,.182,.033,.02);
        box(linen,x+a*.13,1.44,z+.263,.145,.08,.02);
      }
      box(gold,x+.072,.96,z+.29,.05,.17,.059);
    }
    if(type==='terminal'){
      box(iron,x,1.17,z-.017,.797,.52,.284);
      box(black,x,1.17,z+.135,.685,.407,.036);
      for(let j=0;j<13;j++){
        const h=.042+Math.abs(Math.cos(j*4.5)*.206);
        box(j===7?red:mint,x-.273+j*.044,1.08+h/2,z+.158,.024,h,.009,[],'lamp');
      }
      box(iron,x,.95,z+.233,.57,.041,.19,[.16,0,0]);
      for(let j=0;j<4;j++)box(black,x,.58+j*.069,z+.205,.48,.036,.023);
    }
    if(type==='table'){
      box(iron,x+.28,.95,z+.19,.82,.09,.29);
      for(let i=0;i<6;i++){
        const u=x+.01+i*.115;
        rod(i===3?red:0x54948a,[u,.98,z+.2],[u,1.16,z+.2],.036);
        rod(white,[u,1.16,z+.2],[u,1.22,z+.2],.04);
      }
      box(linen,x-.24,.902,z-.2,.32,.016,.37,[0,-.2,0]);
      for(let i=0;i<5;i++)box(black,x-.24,.912,z-.3+i*.044,.22,.005,.009,[0,-.2,0]);
    }
    if(type==='tank'){
      for(const y of [.34,.61,2.06,2.24]){
        rod(iron,[x,y-.047,z],[x,y+.047,z],.588,.588,'enamel',14);
      }
      for(const a of sides){
        rod(black,[x+a*.56,.32,z],[x+a*.56,2.28,z],.061);
        rod(mint,[x+a*.45,.37,z-.26],[x+a*.45,2.21,z-.26],.047,.047,'lamp');
        rod(oxide,[x+a*.31,2.4,z],[x+a*.31,3.49,z+a*.34],.114);
        // Limbs drawn up against the glass.
        const joint=[x+a*.21,.96,z+.3];
        rod(0x967d64,[x+a*.12,1.04,z],joint,.12,.094);
        rod(0x968470,joint,[x+a*.18,.56,z+.09],.093,.049);
        rod(0xa48b74,[x+a*.24,1.36,z],[x+a*.32,1.12,z+.19],.082,.069);
        rod(0x988772,[x+a*.32,1.12,z+.19],[x+a*.075,1.42,z+.21],.069,.051);
      }
      rod(0x9a8065,[x,1.38,z],[x,1.65,z+.083],.109,.175);
      rod(0x9a8065,[x,1.65,z+.083],[x,1.73,z+.083],.175,.096);
      box(black,x,1.53,z+.215,.235,.102,.083);
      rod(black,[x,1.51,z+.23],[x+.22,1.88,z+.31],.033);
      rod(black,[x+.22,1.88,z+.31],[x,2.26,z],.032);
    }
  }
  if(ward){
    // Surgical reflectors on articulated ceiling arms.
    for(const [x,z] of [[30,-17],[26,-27],[20,-31]]){
      rod(iron,[x-1,3.56,z],[x-1,2.98,z],.11);
      rod(white,[x-1,3,z],[x+.38,2.87,z+.32],.079);
      rod(iron,[x+.38,2.87,z+.32],[x,2.49,z],.064);
      rod(white,[x,2.38,z],[x,2.59,z],.56,.21,'enamel',12);
      rod(iron,[x,2.33,z],[x,2.38,z],.514,.53,'enamel',12);
      for(let i=0;i<7;i++){
        const u=x+.341*Math.cos(i*.898),v=z+.341*Math.sin(i*.898);
        rod(x===30?0xff7960:mint,[u,2.316,v],[u,2.337,v],.103,.11,'lamp');
      }
    }
    // Drawn-back pleated curtains above the ward partitions.
    for(const x of [20,30]){
      rod(iron,[x-1.43,3.09,-22],[x+1.43,3.09,-22],.044);
      for(let i=0;i<14;i++){
        const y=.33+.18*Math.sin(i*.6);
        box(i%2?0x63998f:0x92b4a7,x-1.26+i*.091,(3.04+y)/2,-21.55,.128,3.04-y,.072,[0,i%2?.59:-.59,0],'fabric');
      }
    }
    // Missing chart on a board of numbered patient records.
    box(leather,32.1,1.9,-13.398,3.73,1.24,.07);
    for(let i=0;i<16;i++){
      if(i===6)continue;
      const x=30.66+i%8*.41,y=1.65+Math.floor(i/8)*.53;
      box(linen,x,y,-13.447,.32,.43,.016,[0,0,.063*Math.cos(i)]);
      box(i===7?red:iron,x,y+.11,-13.46,.21,.042,.02);
    }
  }
  if(name==='Quarters'){
    // Letters and pinned photos above a row of footlockers.
    for(const x of [-9,-4,4,9]){
      box(leather,x,1.91,-20.578,2.85,1.19,.083);
      for(let i=0;i<9;i++){
        const u=x-1.09+.27*i,v=1.9+.25*Math.cos(i*7+x);
        box(linen,u,v,-20.52+i*.003,.27,.34,.015,[0,0,.23*Math.sin(i)]);
        box(i%3?iron:oxide,u,v+.04,-20.482+i*.003,.184,i%3?.179:.048,.01);
      }
    }
  }
  if(name==='Ordnance'){
    // Mostly empty inventory outlines and the last few rifles.
    for(const [x,z,side] of [[-34,-7.56,1],[-20,-7.56,1],[-18.73,7.56,-1]]){
      box(black,x,1.69,z,3.3,2.18,.069,[],'tread');
      for(const y of [.76,1.61,2.57])box(iron,x,y,z+.063*side,3.3,.089,.146);
      for(let i=-3;i<=3;i++){
        const u=x+.41*i,v=z+.137*side,empty=(i+Math.round(x))%3!==0;
        box(gold,u,.91,v,.25,.097,.04);
        box(empty?0x3e4740:leather,u,1.32,v,.151,.59,.11,[0,0,-.114]);
        box(empty?iron:0x272d2b,u+.042,1.83,v,.112,.63,.104);
        rod(empty?iron:black,[u+.04,2.1,v],[u+.04,2.48,v],.029);
        if(!empty)box(iron,u-.105,1.67,v,.25,.127,.089,[0,0,-.21]);
      }
    }
  }
  if(name==='Virology'||name==='Shelter'){
    const lab=name==='Virology';
    const z=lab?7.54:29.53,cx=lab?19:0;
    for(const a of sides){
      const u=cx+a*(lab?1.25:4.9);
      box(black,u,1.68,z,1.9,3.12,.09);
      for(let i=0;i<11;i++){
        box(iron,u,.42+i*.25,z-.07,1.79,.19,.08,[],'zinc');
        for(let j=0;j<3;j++)box((j+i)%5?mint:red,u-.71+j*.128,.41+i*.25,z-.12,.071,.051,.022,[],'lamp');
      }
    }
    if(!lab){
      // Move the situation board west of the new B1 gate.
      const board=(color,x,...args)=>box(color,x-9.5,...args);
      board(iron,0,1.98,z,6.9,2.39,.14);
      board(0x88876a,0,1.98,z-.09,6.62,2.18,.053,[],'fabric');
      for(let i=-6;i<=6;i++)board(black,i*.47,1.98,z-.128,.021,2.14,.013);
      for(let i=-2;i<=2;i++)board(black,0,1.98+i*.42,z-.128,6.62,.017,.013);
      for(const [x,y,w,d] of [[0,2,1.39,.54],[-1.56,2,1.06,.44],[1.56,2,1.06,.44],[0,2.64,1.43,.46],[0,1.36,1.43,.46],[1.64,2.7,.91,.49]]){
        board(0x394740,x,y,z-.145,w,d,.023);
        board(x===0?gold:red,x,y,z-.17,.089,.089,.042,[],'lamp');
      }
    }
  }
  if(name==='Dynamo'){
    // Generator flywheels, pressure gauges and fuel feeds on the switch wall.
    for(const x of [-28.8,-22.1]){
      rod(iron,[x,1.84,14.32],[x,1.84,14.46],1.02,1.02,'enamel',16);
      rod(black,[x,1.84,14.46],[x,1.84,14.5],.875,.875,'enamel',16);
      for(let j=0;j<6;j++){
        const a=j*Math.PI/3;
        box(0x85876e,x+.45*Math.cos(a),1.84+.45*Math.sin(a),14.53,.68,.21,.063,[0,.3,a]);
      }
      rod(oxide,[x,1.84,14.5],[x,1.84,14.68],.217);
    }
    for(let i=0;i<4;i++){
      const x=-25.4+i*.6;
      rod(linen,[x,1.71,15.12],[x,1.71,15.23],.19,.19,'enamel',12);
      box(red,x,1.71,15.24,.035,.29,.023,[0,0,i*.61]);
      rod(oxide,[x,2.19,14.89],[x,3.33,14.89],.102);
    }
  }
}

// Painted lanes terminate at the physical thresholds. Scuff patterns, drains
// and cables are flush with the floor so that movement and sight lines stay clear.
export function floorStory(name,kit,l,r,n,s,trim){
  const {box,rod}=kit, cx=(l+r)/2,cz=(n+s)/2;
  const across=['Ordnance','Virology','Dynamo'].includes(name);
  const width=across?r-l:s-n;
  const color=name==='Infirmary'?0x358879:name==='Virology'?0x508e91:gold;
  const path=(u,y,v,w,h,d,c,a=0)=>box(c,across?cx+u:cx+v,y,across?cz+v:cz+u,w,h,d,[0,across?a:Math.PI/2-a,0]);
  for(const side of sides){
    for(let j=1;j<width-1;j++){
      if((j+Math.floor(cx))%9===0)continue;
      path(j-width/2,.021,side*1.14,.88,.009,.067,color);
    }
    for(let j=-1;j<=1;j++)path(j*3.57,.023,.213*side,.594,.01,.093,color,side*.7);
    const x=cx+side*(r-l)*.352,z=cz+side*(s-n)*.33;
    box(black,x,.024,z,1.66,.017,.4);
    for(let i=-7;i<=7;i++)box(iron,x+i*.107,.037,z,.064,.015,.384);
  }
  if(name==='Dynamo'||name==='Shelter'||name==='Virology'){
    const x=name==='Dynamo'?-24.5:name==='Shelter'?3:31;
    const z=name==='Dynamo'?15.21:name==='Shelter'?29.36:7.36;
    for(const side of sides){
      const pt=i=>[x+side*.17+Math.sin(i*.48)*.56+i*.166,.046,z+(name==='Dynamo'?1:-1)*i*.192];
      for(let i=0;i<16;i++)rod(side===1?black:oxide,pt(i),pt(i+1),.028,.028,'enamel',5);
    }
  }
  const seed=Math.abs(l+n);
  for(let i=0;i<20;i++){
    const x=cx+Math.cos(seed+i*13.1)*(r-l)*.32,z=cz+Math.sin(i*3.39)*(s-n)*.38;
    box(i%4===0?trim:linen,x,.038+i*.0006,z,.154+.071*Math.cos(i),.004,.293,[0,i*1.77,0],'fabric');
    if(i%3===0)box(black,x,.042+i*.0006,z,.119,.005,.035,[0,i*1.77,0]);
  }
  // Wheel marks and a blood transfer lead out of triage.
  if(name==='Infirmary'||name==='Quarters'){
    for(let j=0;j<43;j++){
      const x=(name==='Infirmary'?29.43:-5.73)+.147*Math.sin(j*1.81)-.063*j;
      const z=-16.55+.084*j;
      box(j%3?0x57261e:0x702d1c,x,.026+.0002*j,z,.07+.11*Math.abs(Math.cos(j)),.005,.19,[0,.79,0]);
    }
  }
}

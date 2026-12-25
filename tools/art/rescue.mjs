import {part,iron,black,white,gold,oxide} from './kit.mjs';

export function rescue(){
  const {box,rod,panel,solid,finish}=part('Rescue_13',[4.9,-.025,-5.35],[-.215,.25,.105]);
  const olive=0x7c805f, glass=0x273e49;
  // Stations along the spine. A flattened octagonal section gives the doors vertical sides.
  const profile=[[-.6,1],[-1,.57],[-1,-.5],[-.65,-1],[.65,-1],[1,-.5],[1,.57],[.6,1]];
  const stations=[[-3.12,1,.16,.32],[-2.78,1.11,.47,.77],[-2.08,1.29,.82,.99],
    [-1.48,1.37,.99,1.07],[.96,1.37,.99,1.07],[1.84,1.52,.68,.76],[2.39,1.65,.38,.46],
    [4.35,1.82,.235,.25],[5.95,2.02,.155,.16]];
  const rings=stations.map(([x,y,h,w])=>profile.map(([a,b])=>[x,y+b*h,a*w]));
  for(let i=1;i<rings.length;i++){
    const a=rings[i-1],b=rings[i];
    for(let k=0;k<8;k++){
      const j=(k+1)%8;
      const wind=i<=3&&i>1&&[0,6,7].includes(k);
      panel(wind?glass:k===3?iron:i===7?olive:i===8?gold:olive,a[k],b[k],b[j],a[j],wind?'glass':'enamel');
      if(wind)rod(black,a[k],b[k],.036);
    }
    if(i<4)for(const k of [0,6,7])rod(iron,b[k],b[(k+1)%8],.035);
  }
  rod(iron,[-3.13,1,0],[-3.08,1,0],.25);
  rod(black,[-2.68,1.6,0],[-1.47,2.4,0],.045);
  for(const s of [-1,1]){
    const z=s*1.08;
    box(iron,-1.06,1.39,z,.85,1.57,.04);
    box(glass,-1.06,1.69,z*1.024,.73,.69,.045,[],'glass');
    box(gold,-1.06,1.14,z*1.03,.79,.12,.03);
    box(black,-.83,1.26,z*1.05,.17,.046,.04);
    for(let i=0;i<5;i++)rod(0x9ca59b,[-1.17,1.76,z*1.055],[-1.19+.24*Math.cos(i*4),1.76+.23*Math.sin(i*4),z*1.055],.007);
    // Blown-out rescue door, exposed rails, webbing and stretcher.
    box(black,.13,1.32,z,1.43,1.74,.06);
    for(const y of [.48,2.19])box(iron,.25,y,z*1.065,1.84,.068,.14);
    for(const x of [-.51,.8])box(iron,x,1.34,z*1.055,.055,1.63,.095);
    for(const x of [-.3,.51])rod(0x88714b,[x,2.18,z*1.06],[x-.14,1.26,z*1.08],.022);
    box(0xa4997e,.11,.75,z*1.11,1.21,.16,.3,[0,0,-.085]);
    box(oxide,.41,.74,z*1.14,.34,.2,.31);
    box(olive,1.37,1.44,z*.96,1.01,1.42,.09,[0,s*.19,0]);
    box(white,1.32,1.53,z*1.025,.79,.79,.04);
    for(const a of [0,Math.PI/2])box(0xc13019,1.32,1.53,z*1.054,.61,.19,.03,[0,0,a]);
    rod(iron,[-2.3,.34,z*.87],[1.89,.16,z*.9],.073);
    rod(iron,[-2.3,.34,z*.87],[-2.67,.61,z*.87],.07);
    for(const x of [-1.34,1.17])rod(iron,[x,.69,z*.56],[x-.15,.26,z*.89],.069);
    rod(iron,[-.85,2.36,.43*s],[1.1,2.38,.43*s],.31,.355,'zinc',12);
    rod(black,[-.9,2.36,.43*s],[-.85,2.36,.43*s],.23);
    rod(iron,[1,2.38,.43*s],[1.56,2.49,.54*s],.26,.195);
    rod(black,[1.56,2.49,.54*s],[1.58,2.49,.54*s],.16);
    for(let i=0;i<5;i++)box(black,-.68+i*.11,2.47,s*.732,.054,.22,.02,[0,0,-.25]);
  }
  rod(iron,[0,2.32,0],[-.22,3.17,0],.15,.09);
  rod(black,[-.22,3.09,0],[-.22,3.22,0],.32);
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2+.33, len=[4.25,2.85,4.8,3.08][i];
    const pt=(l,y,b)=>[-.22+l*Math.cos(a)-b*Math.sin(a),y,l*Math.sin(a)+b*Math.cos(a)];
    rod(iron,pt(0,3.15,0),pt(.85,3.16,0),.069);
    const blade=(l,r,y,h,c)=>panel(c,pt(l,y,-.14),pt(l,y,.14),pt(r,h,.1),pt(r,h,-.13));
    const droop=i===1?1.18:2.66;
    blade(.72,len*.77,3.16,2.98,black);
    blade(len*.77,len,2.98,droop,iron);
    blade(len,len+.22,droop,droop-.1,gold);
  }
  box(olive,5.84,2.51,0,.55,1.74,.16,[0,0,-.32]);
  box(gold,6.08,3.24,0,.57,.19,.18,[0,0,-.32]);
  box(olive,5.22,2.02,0,.46,.1,2.17);
  rod(iron,[5.95,2.61,0],[5.95,2.61,.46],.11);
  for(const a of [.57,2.14]){
    box(black,5.95,2.61,.42,1.85,.13,.054,[0,0,a]);
    for(const s of [-1,1])box(white,5.95+s*.84*Math.cos(a),2.61+s*.84*Math.sin(a),.42,.16,.14,.06,[0,0,a]);
  }
  solid(-2.59,1.13,0,.94,.98,1.48);
  solid(-1.66,1.28,0,.99,1.78,1.99);
  solid(.12,1.31,0,2.64,1.97,2.2);
  solid(1.87,1.52,0,.86,1.35,1.55);
  solid(0,2.44,0,1.91,.46,1.38);
  solid(3.31,1.73,0,2.08,.59,.64);
  solid(5.15,1.91,0,1.6,.38,.4);
  solid(5.84,2.57,0,.57,1.65,.22);
  finish();
  scatter();
}

// The emergency kit burst open on impact. Keep fragments below boot height.
function scatter(){
  const {box,rod,panel,finish}=part('Impact',[0,0,0],[0,0,0]);
  box(iron,2.68,.114,-3.36,.76,.22,.39,[0,-.29,0]);
  box(0xa65331,2.68,.23,-3.36,.7,.03,.33,[0,-.29,0]);
  for(const a of [0,Math.PI/2])box(white,2.68,.25,-3.36,.23,.012,.074,[0,a-.29,0]);
  for(let i=0;i<4;i++){
    const x=2.21-.31*i,z=-3.49+.28*Math.sin(i*4);
    rod(white,[x,.054,z],[x+.15,.054,z+.18],.044);
    rod(oxide,[x,.054,z],[x+.03,.054,z+.036],.046);
  }
  for(let i=0;i<62;i++){
    const x=1.9+Math.sin(37*i)*(.43+i*.025),z=-4.28+Math.sin(i*6.8)*1.29;
    const r=.04+.14*(.5+.5*Math.cos(i*17)),y=.014+i*.00026;
    panel([iron,0x739899,black,0x718373][i%4],[x,y,z],[x+r,y,z+.04],
      [x+r*.42,y+r*.24,z-r*.58],[x-.015,y,z-.05]);
  }
  box(iron,6.73,.059,-3.38,1.32,.084,.78,[0,.48,0]);
  box(black,6.73,.105,-3.38,1.15,.035,.64,[0,.48,0]);
  box(gold,6.88,.131,-3.14,1.24,.024,.083,[0,.48,0]);
  finish();
}

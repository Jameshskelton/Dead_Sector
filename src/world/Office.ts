import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {randomStream} from '../core/SeededRandom';
import {buildStation,type BuiltMap} from './MapBuilder';
import {office,suites} from './OfficeData';
import {OfficeEffects} from './OfficeEffects';

const ivory=0xffefd1, cream=0xe6d1ac, tangerine=0xff5006, orange=0xff7414,
  coffee=0x432f29, ink=0x292626, chrome=0xbeb5a2, amber=0xf6ac3d;

function texture(w:number,h:number,paint:(c:CanvasRenderingContext2D)=>void){
  const sheet=document.createElement('canvas');
  sheet.width=w;sheet.height=h;
  paint(sheet.getContext('2d')!);
  const map=new T.CanvasTexture(sheet);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

export function buildOffice(scene:T.Scene,effects:OfficeEffects):BuiltMap{
  const rng=randomStream(1966);
  const panels=new Map<string,T.Group>(),stationGroups=new Map<string,T.Group>();
  const props:BuiltMap['propColliders']=[];
  const cube=new T.BoxGeometry(),round=new RoundedBoxGeometry(1,1,1,2,.16);
  const cyl=new T.CylinderGeometry(.5,.5,1,16),ball=new T.SphereGeometry(.5,12,8);
  const hoop=new T.TorusGeometry(.46,.04,6,36),plane=new T.PlaneGeometry();
  const plastic=new T.MeshPhongMaterial({shininess:47,specular:0x594635});
  // Separate enamel and brushed aluminium so highlights move across curved trim.
  const brushed=new T.MeshPhongMaterial({shininess:93,specular:0xe4ded0});
  const lit=new T.MeshBasicMaterial();
  const batches=new Map<T.BufferGeometry,Map<T.Material,{matrix:T.Matrix4;color:number}[]>>();
  // Local workstations are assembled in their own coordinates, then batched by finish.
  const transform=new T.Object3D(),local=new T.Matrix4();
  function piece(color:number,x:number,y:number,z:number,w:number,h:number,d:number,
    geometry:T.BufferGeometry=cube,material:T.Material=plastic,yaw=0,roll=0,pitch=0){
    if(color===chrome&&material===plastic)material=brushed;
    transform.position.set(x,y,z);
    transform.rotation.set(pitch,yaw,roll,'YXZ');
    transform.scale.set(w,h,d);
    transform.updateMatrix();
    let byFinish=batches.get(geometry);
    if(!byFinish)batches.set(geometry,byFinish=new Map());
    let parts=byFinish.get(material);
    if(!parts)byFinish.set(material,parts=[]);
    parts.push({matrix:transform.matrix.clone().premultiply(local),color});
  }
  function solid(x:number,z:number,hx:number,hz:number,top:number,rot=0){
    props.push({x,z,hx,hz,rot,top});
  }
  function sign(text:string,x:number,y:number,z:number,w:number,height:number,yaw=0){
    const map=texture(768,128,c=>{
      c.fillStyle='#ff5005';c.fillRect(0,0,768,128);
      c.fillStyle='#fff3cb';c.font='bold 78px sans-serif';c.textAlign='center';
      c.fillText(text,384,92,716);
    });
    piece(0xffffff,x,y,z,w,height,1,plane,new T.MeshBasicMaterial({map}),yaw);
  }
  const shadow=new T.MeshBasicMaterial({transparent:true,depthWrite:false,map:texture(64,64,c=>{
    for(let i=0;i<24;i++){
      c.fillStyle='rgba(48,25,12,.024)';c.fillRect(i,i,64-i*2,64-i*2);
    }
  })});
  const paper=new T.MeshLambertMaterial({map:texture(128,160,c=>{
    c.fillStyle='#fff9e2';c.fillRect(0,0,128,160);
    c.fillStyle='#ee4700';c.fillRect(10,11,29,11);
    c.fillStyle='#42372d';c.fillRect(46,11,65,4);
    for(let row=0;row<19;row++)c.fillRect(11,33+row*6,35+rng()*70,2);
    c.strokeStyle='#c13707';c.strokeRect(68,108,47,18);
  })});
  function documentAt(x:number,y:number,z:number,yaw:number){
    piece(0xffffff,x,y,z,.245,.32,1,plane,paper,yaw,0,-Math.PI/2);
  }
  const carpet=texture(256,256,c=>{
    c.fillStyle='#c1a27b';c.fillRect(0,0,256,256);
    for(let i=0;i<15500;i++){
      c.fillStyle=i%2?'#fff5de29':'#4c2d151f';c.fillRect(rng()*256,rng()*256,1,4);
    }
    c.fillStyle='#55372942';c.fillRect(0,0,256,1);c.fillRect(0,0,1,256);
  });
  carpet.wrapS=carpet.wrapT=T.RepeatWrapping;carpet.repeat.set(40,24);
  piece(0xffffff,0,0,0,60,36,1,plane,new T.MeshLambertMaterial({map:carpet}),0,0,-Math.PI/2);
  piece(ivory,0,.004,0,60,.006,8);
  for(const s of [-1,1]){
    for(const [off,width,col] of [[3.46,.29,tangerine],[3.72,.09,orange],[3.89,.06,coffee]])
      piece(col,0,.009,off*s,60,.003,width);
    for(let i=-7;i<=7;i++)piece(cream,i*4,.008,0,.014,.002,8);
  }
  for(let i=0;i<330;i++){
    const x=rng()*58-29,z=rng()*34-17;
    const count=i%8?1:6;
    for(let j=0;j<count;j++)documentAt(x+rng()*.6,.014+rng()*.005,z+rng()*.6,rng()*6.28);
  }
  // Bake a soft pool per panel into a single instanced floor pass.
  const pool=new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    map:texture(64,64,c=>{
      for(let i=0;i<30;i++){
        c.fillStyle='rgba(255,227,172,.006)';
        c.beginPath();c.arc(32,32,31-i*.81,0,Math.PI*2);c.fill();
      }
    })});
  // Luminous dropped ceiling and aluminium T-grid.
  piece(cream,0,4.2,0,60,36,1,plane,plastic,0,0,Math.PI/2);
  for(let x=-30;x<=30;x+=2)piece(chrome,x,4.19,0,.025,.028,36);
  for(let z=-18;z<=18;z+=2)piece(chrome,0,4.19,z,60,.028,.025);
  for(let x=-27;x<30;x+=6)for(let z=-15;z<18;z+=6){
    piece(0xffffff,x,.012,z,5.98,5.2,1,plane,pool,0,0,-Math.PI/2);
    piece(chrome,x,4.14,z,3.66,.11,1.31,round);
    piece(0xfffbee,x,4.077,z,3.5,.028,1.16,round,lit);
    for(const side of [-1,1])piece(cream,x,4.059,z+side*.23,3.5,.01,.021);
  }
  // One tiled enamel plate for the suite dividers, with worn lower edges.
  const enamel = new T.MeshPhongMaterial({shininess:12, map:texture(128,128,c=>{
    const wear=randomStream(514);
    c.fillStyle='#fffdf5';
    c.fillRect(0,0,128,128);
    for(let row=0;row<43;row++){
      c.fillStyle='rgba(82,53,22,'+(.36*row/42)+')';
      c.fillRect(0,85+row,128,1);
    }
    for(let i=0;i<190;i++){
      const x=wear()*128, y=128-89*wear()**3;
      c.fillStyle=i%4 ? '#bcaa91' : '#826950';
      c.fillRect(x,y,1+wear()*3,1);
      c.fillStyle='#fff9db';
      c.fillRect(x,y+1,2,1);
    }
  })});
  for(const w of office.walls){
    if(w.breach)continue;
    const y=w.y??0;
    piece(ivory,w.x,y+w.h/2,w.z,w.w,w.h,w.d,cube,enamel);
    // Recessed outlets and cable raceways below the orange dado.
    if(!y && Math.max(w.w,w.d)>3){
      const longX=w.w>w.d;
      for(const side of [-1,1]){
        const x=w.x+(longX?0:side*(w.w/2+.015));
        const z=w.z+(longX?side*(w.d/2+.015):0);
        piece(cream,x,.47,z,longX?.31:.04,.18,longX?.04:.31);
        for(const offset of [-.068,.068])
          piece(coffee,x+(longX?offset:side*.022),.47,z+(longX?side*.022:offset),
            longX?.066:.012,.081,longX?.012:.066);
      }
    }
    if(y)continue;
    for(const [level,h,c] of [[.09,.18,coffee],[1.03,.08,orange],[1.2,.2,tangerine],[1.37,.04,amber],[3.92,.14,cream]])
      piece(c,w.x,level,w.z,w.w+.013,h,w.d+.013);
    const along=w.w>w.d;
    for(let i=1;i<Math.max(w.w,w.d);i+=1.25)
      piece(cream,w.x+(along?i-w.w/2:0),2.62,w.z+(along?0:i-w.d/2),along?.018:w.w+.02,2.42,along?w.d+.02:.018);
  }
  // The pneumatic mail loop and the striped transoms share the six suite bays.
  // Everything below the transom rests on the existing solid wall, clear of glass.
  const service=new T.MeshPhongMaterial({shininess:22,specular:0x69574a});
  for(const [i,name] of suites.entries()){
    const x=(i%3-1)*20,s=i<3?-1:1,z=s*5;
    piece(coffee,x,3.47,z,12.94,1.03,.47);
    piece(cream,x,3.49,z,12.82,.91,.53);
    piece(tangerine,x,3.08,z,12.79,.09,.55);
    for(const side of [-1,1]){
      for(let k=0;k<9;k++)piece(coffee,x+side*(2.84+k*.38),3.55,z,.12,.49,.56);
      const u=x+side*5.95;
      piece(orange,u,1.48,z,.6,2.94,.44,round);
      piece(coffee,u,1.41,z-s*.232,.42,.76,.066,round);
      for(let k=0;k<3;k++)piece(k===i%3?0xb9fbd8:amber,u,1.23+k*.18,z-s*.28,.22,.065,.048,cube,lit);
    }
    sign('0'+(i+1)+'   /   '+name.toUpperCase(),x,3.55,z-s*.282,5.16,.71,s<0?0:Math.PI);
    for(const offset of [0,.24]){
      const mailZ=s*(4.13+offset);
      piece(offset?chrome:orange,x,3.73,mailZ,.15,20,.15,cyl,service,0,Math.PI/2);
      for(let j=-8;j<10;j+=4)piece(coffee,x+j,3.73,mailZ,.21,.135,.21,cyl,service,0,Math.PI/2);
    }
  }
  const pane=new T.MeshPhongMaterial({color:0xb0ded8,transparent:true,opacity:.21,depthWrite:false,shininess:96});
  const handle=new T.MeshPhongMaterial({color:coffee});
  const trim=new T.MeshBasicMaterial({color:orange});
  const frost=new T.MeshBasicMaterial({color:0xfffbea,transparent:true,opacity:.55,depthWrite:false});
  for(const w of office.walls.filter(w=>w.breach)){
    const group=new T.Group();
    group.name=w.breach!;group.position.set(w.x,0,w.z);scene.add(group);
    panels.set(w.breach!,group);
    function detail(mat:T.Material,x:number,y:number,z:number,width:number,h:number,d:number){
      const m=new T.Mesh(cube,mat);m.position.set(x,y,z);m.scale.set(width,h,d);group.add(m);return m;
    }
    detail(pane,0,1.41,0,3,2.82,.074);
    detail(frost,0,1.41,0,.018,2.8,.086);
    for(const side of [-1,1]){
      piece(coffee,w.x+side*1.49,1.42,w.z,.065,2.84,.19);
      detail(handle,side*.112,1.2,0,.047,.58,.19);
      detail(frost,side*.79,2.1,0,.047,.85,.081).rotation.z=-.49;
    }
    detail(trim,0,1.2,0,3,.066,.084);
    detail(frost,0,1.075,0,3,.09,.081);
    piece(ink,w.x,2.82,w.z,3.08,.095,.2);
    const index=(w.z>0?3:0)+(w.x/20+1);
    sign('0'+(index+1)+'   /   '+suites[index].toUpperCase(),w.x,3.4,w.z-Math.sign(w.z)*.15,4.15,.69,w.z>0?Math.PI:0);
  }
  // Backlit windows with adjustable blind slats on the short walls.
  for(const s of [-1,1])for(const z of [-12,-6,6,12]){
    piece(0xfff7db,s*29.76,2.47,z,.07,2.64,5.8,cube,lit);
    for(let i=0;i<13;i++)piece(cream,s*29.66,1.24+i*.205,z,.23,.037,5.84,cube,plastic,0,s*.29);
    piece(ink,s*29.6,2.45,z,.13,2.66,.081);
  }
  // Reception feature wall with the Orbit corporate seal.
  piece(tangerine,0,2.12,-17.71,10.7,4.15,.1);
  for(let i=-22;i<=22;i++)piece(orange,i*.23,2.09,-17.64,.043,4.15,.08);
  for(const r of [-.8,.8])piece(ivory,0,2.88,-17.53,2.3,.95,1,hoop,lit,0,r);
  piece(ivory,0,2.88,-17.51,.48,.48,.18,ball,lit);
  sign('ORBIT    SYSTEMS',0,1.57,-17.5,5.9,.98);
  piece(cream,0,.58,-11.4,7,1.16,1.17,round);
  piece(tangerine,0,.6,-10.82,6.48,.71,.12,round);
  piece(ivory,0,1.18,-11.4,7.12,.12,1.24,round);
  solid(0,-11.4,3.56,.62,1.25);
  for(let j=0;j<16;j++)documentAt(rng()*5-2.5,1.244+j*.0007,-11.26+rng()*.3,rng());
  const ember=new T.MeshBasicMaterial({color:0xff5711});
  const crt=new T.MeshBasicMaterial({map:texture(128,96,c=>{
    c.fillStyle='#163431';c.fillRect(0,0,128,96);
    c.fillStyle='#76ebbc';c.font='10px monospace';c.fillText('ORBIT / 360',12,20);
    for(let i=0;i<7;i++)c.fillRect(12,30+7*i,15+rng()*85,2);
    c.fillStyle='#07131070';for(let i=0;i<96;i+=3)c.fillRect(0,i,128,1);
  })});
  function chair(x:number,z:number,broken:boolean){
    if(broken){
      piece(tangerine,x,.3,z,.71,.2,.68,round,plastic,.4,1.03);
      piece(orange,x+.37,.27,z+.21,.68,.16,.6,round,plastic,.32,.63);
      piece(chrome,x-.3,.21,z,.085,.67,.085,cyl,plastic,0,1.14);
      for(let i=0;i<4;i++)piece(ink,x-.53,.13,z,.041,.053,.61,round,plastic,i*.88);
      return;
    }
    piece(chrome,x,.27,z,.086,.44,.086,cyl);
    for(let i=0;i<3;i++)piece(ink,x,.078,z,.053,.052,.65,round,plastic,i*Math.PI/3);
    piece(tangerine,x,.49,z,.68,.17,.62,round);
    piece(orange,x,.79,z+.28,.68,.62,.17,round,plastic,0,0,.19);
    piece(cream,x,.8,z+.409,.36,.055,.028,round);
    for(const s of [-1,1]){
      piece(chrome,x+s*.34,.57,z,.041,.35,.041,cyl);
      piece(ink,x+s*.34,.75,z,.069,.058,.44,round);
    }
  }
  function workstation(x:number,z:number,yaw:number,i:number){
    const broken=i%5===2;
    local.makeRotationY(yaw).setPosition(x,0,z);
    piece(0xffffff,0,.01,.25,4.6,3.2,1,plane,shadow,0,0,-Math.PI/2);
    const tilt=broken?-.29:0;
    piece(cream,-.91,.37,0,.51,.74,.89,round);
    for(let j=0;j<3;j++){
      piece(ivory,-.91,.15+j*.22,.445,.48,.206,.043,round);
      piece(ink,-.91,.199+j*.22,.47,.19,.026,.03,round);
    }
    if(!broken)piece(ivory,1,.38,0,.12,.75,.85,round);
    else piece(cream,1.15,.093,-.22,.12,.69,.8,round,plastic,.22,1.5);
    const top=broken?.51:.77;
    piece(coffee,0,top-.045,0,2.52,.09,1.04,round,plastic,0,tilt);
    piece(ivory,0,top+.033,0,2.55,.098,1.06,round,plastic,0,tilt);
    if(broken){
      piece(cream,.43,.46,.89,.65,.56,.57,round,plastic,.22,.8);
      piece(ink,.43,.46,1.18,.51,.39,.046,round,plastic,.22,.8);
      for(let k=0;k<6;k++)piece(cream,.1+rng(),.035,rng()-.5,.48,.034,.08,cube,plastic,rng()*3);
    }else{
      // Moulded terminal housing, glass phosphor screen, vents and a key bank.
      piece(i%3?orange:ivory,-.32,1.18,-.12,.81,.64,.63,round);
      piece(coffee,-.34,1.2,.194,.68,.49,.049,round);
      piece(0xffffff,-.34,1.21,.222,.56,.38,1,plane,i%4?crt:plastic);
      for(let k=0;k<8;k++)piece(ink,-.6+k*.078,1.21,-.436,.027,.29,.012);
      piece(cream,-.314,.891,.373,.73,.067,.24,round);
      for(let k=0;k<3;k++)piece(k===2?coffee:ink,-.31,.93,.315+k*.062,.62,.023,.041);
      // The night shift kept a stack of magnetic cartridges beside the terminal.
      if(i%3===1){
        for(let n=0;n<3;n++){
          piece(n===1?coffee:ink,.249,.881+n*.053,-.313,.31,.048,.219);
          piece(cream,.249,.881+n*.053,-.201,.24,.031,.009);
          piece(orange,.168,.881+n*.053,-.195,.038,.022,.006);
        }
      }else{
        piece(coffee,.293,.969,-.322,.178,.223,.178,cyl);
        piece(cream,.293,1.082,-.322,.18,.013,.18,cyl);
        piece(ink,.293,1.091,-.322,.154,.008,.154,cyl);
        for(let k=0;k<3;k++)
          piece(k===1?orange:ivory,.255+k*.037,1.162,-.322,.017,.274,.017,cube,plastic,0,(k-1)*.16);
      }
      // Bakelite desk phone.
      piece(tangerine,.81,.93,-.14,.37,.16,.31,round);
      piece(ink,.81,1.016,-.085,.17,.022,.17,cyl);
      piece(coffee,.81,1.065,-.215,.44,.085,.122,round);
      for(const s of [-1,1])piece(coffee,.81+s*.165,1.035,-.215,.13,.107,.14,round);
      documentAt(-.95,.856,.16,.23);
      documentAt(.3,.857,.07,-.41);
      piece(amber,.87,.875,.297,.25,.052,.25,cyl);
      piece(ink,.87,.903,.297,.195,.009,.195,cyl);
      piece(ivory,.9,.927,.32,.166,.019,.019,round);
      piece(orange,.97,.928,.32,.055,.02,.02);
      const coal=new T.Mesh(ball,ember);
      coal.scale.setScalar(.029);
      coal.position.set(.816,.928,.32).applyMatrix4(local);
      effects.add(coal);
      effects.register(coal);
    }
    solid(x,z,1.26,.51,broken?.79:.855,yaw);
    if(!broken)solid(x-.32*Math.cos(yaw)-.12*Math.sin(yaw),z+.32*Math.sin(yaw)-.12*Math.cos(yaw),.4,.32,1.5,yaw);
    const cx=broken?-.49:-.31,cz=1.03;
    chair(cx,cz,i%4===1||broken);
    solid(x+Math.cos(yaw)*cx+Math.sin(yaw)*cz,z+Math.cos(yaw)*cz-Math.sin(yaw)*cx,.34,.32,broken?.48:.92,yaw);
    local.identity();
  }
  let id=0;
  for(const sx of [-1,1])for(const sz of [-1,1]){
    for(const dx of [-5,0,5])for(const dz of [9,14])
      workstation(20*sx+dx,sz*dz,dz===14?0:Math.PI,id++);
  }
  workstation(3.8,-1.46,-.24,30);
  for(const s of [-1,1]){
    workstation(s*6.25,-10.8,-s*Math.PI/2,id++);
    workstation(s*12.4,0,s*Math.PI/2,id++);
    // Storage banks and open drawers.
    for(let j=0;j<5;j++){
      const x=s*(3.4+j*.86);
      piece(cream,x,1.02,17.23,.84,2.04,.88,round);
      for(let k=0;k<5;k++){
        const pull=rng()<.24?.22:0;
        piece(k===3?orange:ivory,x,.23+k*.39,16.8-pull/2,.8,.368,.09+pull,round);
        piece(coffee,x,.24+k*.39,16.742-pull,.27,.068,.035);
      }
    }
    solid(5.1*s,17.15,2.16,.59,2.04);
  }
  // Oval board table, splayed legs and scattered seats.
  piece(tangerine,0,.84,11,8,.14,2.62,cyl);
  piece(ivory,0,.917,11,7.94,.036,2.56,cyl);
  solid(0,11,3.69,1.21,.94);
  for(const s of [-1,1]){
    piece(cream,s*2,.39,11,.79,.82,.79,cyl);
    for(const x of [-2.4,-.8,.8,2.4]){
      local.makeRotationY(s>0?0:Math.PI).setPosition(x,0,11+s*1.65);
      chair(0,0,s*x>1);
      solid(x,11+s*1.65,.33,.33,.89);
      local.identity();
      documentAt(x,.94,11+s*.5,rng()*2);
    }
    for(const z of [-3.6,3.6]){
      const x=8*s;
      piece(orange,x,.42,z,.98,.84,.98,cyl);
      piece(coffee,x,.86,z,.9,.03,.9,cyl);
      for(let k=0;k<13;k++){
        const a=k*2.4;
        piece(k%2?0x65703d:0x394b2b,x+.27*Math.sin(a),1.38+rng()*.4,z+.27*Math.cos(a),.23,1.2,.078,ball,plastic,a,0,.3+rng()*.64);
      }
      solid(x,z,.44,.44,1.1);
    }
  }
  // World-time clocks, each with a separate pair of hands. The middle one
  // stopped at 18:42, the time on the outpost's flight recorder.
  for(let i=0;i<3;i++){
    const x=-5.3+i*1.38;
    piece(coffee,x,2.59,-4.805,1.06,.109,1.06,cyl,plastic,0,0,Math.PI/2);
    piece(ivory,x,2.59,-4.747,.95,.038,.95,cyl,plastic,0,0,Math.PI/2);
    for(let j=0;j<12;j++){
      const a=j*Math.PI/6;
      piece(ink,x+Math.sin(a)*.39,2.59+Math.cos(a)*.39,-4.72,.024,.081,.019,cube,plastic,0,-a);
    }
    for(const [a,len,color] of [[(3.7+i*3)*Math.PI/6,.244,ink],[1.4*Math.PI,.368,tangerine]])
      piece(color,x+Math.sin(a)*len/2,2.59+Math.cos(a)*len/2,-4.699,.043,len,.032,cube,plastic,0,-a);
    sign(['LONDON','ORBIT','TOKYO'][i],x,1.89,-4.806,1.08,.2);
  }
  const poster=texture(256,384,c=>{
    c.fillStyle='#2a2322';c.fillRect(0,0,256,384);
    c.fillStyle='#ffe9c3';c.font='bold 34px sans-serif';c.fillText('TOMORROW',16,45,224);
    c.fillStyle='#ff5400';c.font='bold 29px sans-serif';c.fillText('IS ON LINE.',16,80);
    for(let i=0;i<9;i++){
      c.strokeStyle=i%3?'#fd5906':'#ffeccc';c.lineWidth=6;
      c.beginPath();c.ellipse(128,207,105,14+i*5,i*.37,0,Math.PI*2);c.stroke();
    }
    c.fillStyle='#ffefdb';c.font='bold 20px monospace';c.fillText('ORBIT  /  1966',16,361);
  });
  const print=new T.MeshBasicMaterial({map:poster});
  for(const x of [2.72,5.33,-17,16.5,24]){
    piece(coffee,x,2.47,-4.805,1.34,1.98,.065);
    piece(0xffffff,x,2.47,-4.766,1.27,1.91,1,plane,print);
  }
  // Visitor seating with a toppled end chair and a spill of personnel forms.
  for(const x of [-5.61,-4.64,-3.67]){
    local.makeRotationY(Math.PI).setPosition(x,0,-4.14);
    chair(0,0,false);
    solid(x,-4.14,.34,.32,1);
  }
  local.identity();
  chair(-2.66,-2.89,true);
  solid(-2.66,-2.89,.55,.36,.6);
  for(let j=0;j<42;j++){
    const t=rng();
    documentAt(-3+5*t+rng()-.5,.017+rng()*.007,-3.43+5*t+rng()*1.5,rng()*4);
  }
  // Reel-to-reel cabinets in Computing, across from the punched-card desks.
  for(const x of [14.9,16.6,23.4,25.1]){
    piece(cream,x,1.34,-17.19,1.65,2.68,.99,round);
    piece(coffee,x,1.65,-16.69,1.46,1.77,.06,round);
    for(const s of [-1,1]){
      piece(chrome,x+s*.343,2,-16.65,.64,.64,.07,ball);
      piece(ink,x+s*.343,2,-16.593,.26,.26,.05,ball);
      for(let j=0;j<3;j++){
        const a=j*2.094+s*x;
        piece(coffee,x+s*.343+.215*Math.sin(a),2+.215*Math.cos(a),-16.584,.096,.096,.023,ball);
      }
    }
    for(let j=0;j<10;j++)piece(j%3?orange:ivory,x-.56+.124*j,1.12,-16.64,.072,.041,.016,cube,lit);
    piece(chrome,x,.5,-16.69,1.4,.18,.08);
    solid(x,-17.2,.82,.55,2.68);
  }
  // Pendant lamps over the central lounge.
  for(let i=-2;i<=2;i++){
    const x=i*3.28;
    piece(coffee,x,3.76,0,.023,.85,.023,cyl);
    piece(tangerine,x,3.21,0,1.14,.49,1.14,ball);
    piece(0xfffbea,x,3.007,0,.94,.101,.94,cyl,lit);
  }
  for(const [geometry,finishes] of batches)for(const [material,items] of finishes){
    const batch=new T.InstancedMesh(geometry,material,items.length);
    items.forEach(({matrix,color},i)=>{batch.setMatrixAt(i,matrix);batch.setColorAt(i,new T.Color(color));});
    if(material===pool||material===lit)items.forEach(({matrix,color},index)=>{
      const [x,y,z]=matrix.elements.slice(12,15);
      if(material===pool||Math.abs(y-4.077)<.001)effects.registerFixture(batch,index,x,z,color);
    });
    batch.receiveShadow=true;
    batch.castShadow=(material===plastic||material===brushed||material===enamel)&&geometry!==plane;
    scene.add(batch);
  }
  for(const s of office.stations){
    const group=buildStation(s,scene);
    group.position.set(s.x,0,s.z);group.rotation.y=s.rot;
    scene.add(group);stationGroups.set(s.id,group);
    if(s.type!=='ammo'&&s.type!=='wallbuy'&&s.type!=='crate')solid(s.x,s.z,.56,.44,1.65,s.rot);
  }
  scene.add(effects);
  effects.reset(1966);
  return {scene,stationGroups,panels,propColliders:props,roofs:[[-30,-18,30,18]],
    flickerLights:[],doorMeshes:new Map(),barricadeMeshes:new Map(),
    expansion:{beacon:new T.PointLight(),status:new T.MeshBasicMaterial(),lamps:[]}};
}

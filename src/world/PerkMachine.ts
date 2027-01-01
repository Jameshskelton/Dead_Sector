import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {PERKS} from '../entities/Perks';
import type {StationDef} from './MapData';

interface Brand {
  enamel:string;
  ink:string;
  paper:string;
  drink:string;
  benefit:string;
  serial:string;
  radius:number;
}

const brands:Record<string,Brand>={
  iron_blood:{enamel:'#154f44',ink:'#962f29',paper:'#f3e6c0',drink:'FORTIFIED ROOT BEER',benefit:'+50 HEALTH',serial:'IB · 47',radius:.11},
  rapid_hands:{enamel:'#1557a1',ink:'#174486',paper:'#bfeeee',drink:'EXPRESS SODA',benefit:'FASTER RELOAD',serial:'RH · 55',radius:.155},
  overdrive:{enamel:'#cc470e',ink:'#242123',paper:'#ffbc4a',drink:'HIGH OCTANE ORANGE',benefit:'+25% FIRE RATE',serial:'OD · 68',radius:.045},
  marathon:{enamel:'#55347c',ink:'#422367',paper:'#ffdc99',drink:'GRAPE FIZZ',benefit:'+15% SPEED',serial:'MA · 39',radius:.125},
  last_stand:{enamel:'#b32928',ink:'#861f21',paper:'#f4efdb',drink:'EMERGENCY TONIC',benefit:'ONE REVIVE',serial:'LS · 52',radius:.038},
  deadeye:{enamel:'#3a241e',ink:'#392018',paper:'#f6ba4e',drink:'SARSAPARILLA',benefit:'+20% DAMAGE',serial:'DE · 31',radius:.077},
};

type Brush=CanvasRenderingContext2D;
function emblem(c:Brush,id:string,brand:Brand){
  const {ink,paper,enamel}=brand;
  function disk(radius:number,color:string){
    c.fillStyle=color;c.beginPath();c.arc(0,0,radius,0,Math.PI*2);c.fill();
  }
  function shape(color:string,...points:number[]){
    c.fillStyle=color;c.beginPath();c.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
    c.closePath();c.fill();
  }
  c.save();
  switch(id){
    case 'iron_blood':
      shape(enamel,-100,-91,0,-122,100,-91,92,34,62,80,0,121,-62,80,-92,34);
      shape(ink,-87,-82,0,-108,87,-82,80,30,52,70,0,107,-52,70,-80,30);
      c.fillStyle=paper;
      c.beginPath();c.moveTo(0,-77);
      c.bezierCurveTo(-16,-40,-56,-10,-56,20);
      c.bezierCurveTo(-56,92,56,92,56,20);
      c.bezierCurveTo(56,-10,16,-40,0,-77);c.fill();
      shape(ink,-55,10,-15,10,-2,-22,13,26,21,10,56,10,56,20,26,20,11,50,-3,9,-8,20,-55,20);
      break;
    case 'rapid_hands':
      c.rotate(-.18);
      for(let i=0;i<4;i++){
        c.fillStyle=ink;c.fillRect(-142+i*12,-53+i*27,101,15);
      }
      c.fillStyle=ink;
      for(let j=0;j<4;j++){
        c.beginPath();c.arc(-32+j*31,-84+Math.abs(1-j)*13,13,Math.PI,2*Math.PI);
        c.lineTo(-19+j*31,42);c.lineTo(-45+j*31,42);c.fill();
      }
      shape(ink,-45,-15,75,-15,119,-56,136,-36,75,64,47,82,47,105,-41,105,-41,60);
      shape(paper,16,-26,-22,19,3,19,-9,59,40,3,12,3);
      break;
    case 'overdrive':
      disk(118,ink);disk(111,enamel);disk(101,ink);
      for(let i=0;i<15;i++){
        c.save();c.rotate((i-7)*.296);c.fillStyle=i>11?'#fa4b21':paper;
        c.fillRect(-3,-94,6,i%2?13:23);c.restore();
      }
      shape(paper,-16,-61,40,-61,5,-8,51,-8,-39,86,-10,19,-51,19);
      break;
    case 'marathon':
      for(let i=0;i<3;i++)shape(ink,-40,23+i*15,-145+i*23,-93+i*44,-51, -49+i*30,2,14+i*12);
      shape(enamel,-84,20,-30,-2,-2,-53,29,-22,39,9,123,40,136,64,114,78,-84,78);
      shape(ink,-84,68,136,58,123,83,-84,92);
      for(let i=0;i<3;i++)shape(paper,-19+i*23,9+i*5,-3+i*23,-8+i*5,7+i*23,-3+i*5,-9+i*23,14+i*5);
      break;
    case 'last_stand':
      disk(117,ink);disk(108,paper);
      c.fillStyle=enamel;c.fillRect(-32,-90,64,180);c.fillRect(-90,-32,180,64);
      shape(paper,-90,-4,-32,-4,-18,-27,3,22,22,-53,43,-4,90,-4,90,7,36,7,25,-21,4,54,-19,-5,-26,7,-90,7);
      break;
    case 'deadeye':
      for(let i=0;i<6;i++){
        shape(ink,-37,-61,0,-144,37,-61);c.rotate(Math.PI/3);
      }
      for(const r of [99,89,74,57,39,21])disk(r,[99,74,39].includes(r)?ink:paper);
      c.fillStyle=ink;
      for(let i=0;i<4;i++){c.fillRect(-4,-112,8,78);c.rotate(Math.PI/2);}
      break;
  }
  c.restore();
}

// One painted door per machine. All labels are part of the enamel, so a
// distant cabinet has no extra geometry for typography or printed wear.
function doorArt(id:string,price:number){
  const brand=brands[id];
  const {enamel,ink,paper}=brand;
  const sheet=document.createElement('canvas');
  sheet.width=512;sheet.height=896;
  const c=sheet.getContext('2d')!;
  const title=PERKS[id].name;
  function type(text:string,x:number,y:number,font:string,color:string,max:number){
    c.font=font;c.fillStyle=color;c.textAlign='center';c.fillText(text,x,y,max);
  }
  c.fillStyle=paper;c.fillRect(0,0,512,896);
  c.fillStyle=enamel;c.fillRect(0,0,512,161);c.fillRect(0,570,512,326);
  c.fillStyle=ink;c.fillRect(0,169,512,6);c.fillRect(0,554,512,8);
  const serif=id==='deadeye'||id==='iron_blood'||id==='marathon';
  const font=(id==='rapid_hands'||id==='overdrive'?'italic ':'')+'900 79px '+(serif?'Georgia,serif':'Arial,sans-serif');
  type(title,257,94,font,'#16140ee0',470);
  type(title,254,90,font,paper,470);
  type(brand.drink,256,134,'bold 24px monospace',paper,453);
  c.save();c.translate(195,332);
  emblem(c,id,brand);
  c.restore();
  type(brand.benefit,194,523,'bold 32px monospace',ink,331);
  // Printed price window just above the working coin mechanism.
  c.fillStyle=ink;c.fillRect(380,212,115,66);
  type(String(price),437,256,'bold 35px monospace','#fff4cc',106);
  type('CREDITS',437,307,'bold 21px monospace',ink,114);
  type('PULL',437,523,'bold 24px monospace',ink,104);
  for(let i=0;i<3;i++){
    c.fillStyle=paper;c.fillRect(17,613+i*13,81-i*14,6);
    c.fillRect(414+i*14,613+i*13,81-i*14,6);
  }
  type('ICE COLD',256,642,'bold 32px Georgia,serif',paper,262);
  type(brand.serial,256,849,'bold 17px monospace',paper,148);
  // Deterministic flecks of rust collect along the door seal and kick plate.
  for(let i=1;i<=1500;i++){
    const edge=i%2 ? 1 : -1;
    const x=256+edge*(255-((i*137)%263/263)**4*115);
    const y=i*181%893;
    c.fillStyle=i%3?'#3717065c':'#fff6d44a';
    c.fillRect(x,y,i%6+1,i%3+1);
  }
  const tex=new T.CanvasTexture(sheet);
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}

// Local +Z is the purchase side. Bake the individual physical components
// into two colored meshes; only the printed door needs its own light control.
export function buildPerkMachine(st:StationDef){
  const id=st.perk!,brand=brands[id],perk=PERKS[id];
  if(!brand || !perk)throw new Error('Missing vending design for '+id);
  const root=new T.Group();
  root.name='vending-'+id;
  const metal:T.BufferGeometry[]=[],paint:T.BufferGeometry[]=[];
  const body=new T.Color(brand.enamel),cream=new T.Color(brand.paper);
  const steel=new T.Color(0xabaea5),black=new T.Color(0x171817),coin=new T.Color(0xe8c681);
  const box=new T.BoxGeometry(),barrel=new T.CylinderGeometry(1,1,1,12);
  const shell=new RoundedBoxGeometry(1,1,1,2,brand.radius);
  const trim=new RoundedBoxGeometry(1,1,1,1,.14);
  function piece(tint:T.Color,x:number,y:number,z:number,w:number,h:number,d:number,
    shape:T.BufferGeometry=box,roll=0,pitch=0){
    const geo=shape.clone().scale(w,h,d).rotateZ(roll).rotateX(pitch).translate(x,y,z);
    const rgb=new Float32Array(geo.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3)tint.toArray(rgb,i);
    geo.setAttribute('color',new T.BufferAttribute(rgb,3));
    (tint===body||tint===cream?paint:metal).push(geo.index?geo.toNonIndexed():geo);
    if(geo.index)geo.dispose();
  }
  function dial(tint:T.Color,x:number,y:number,z:number,r:number,depth:number){
    piece(tint,x,y,z,r,depth,r,barrel,0,Math.PI/2);
  }
  piece(black,0,.075,-.04,1.04,.15,.81);
  piece(body,0,1.04,-.055,1.16,1.95,.9,shell);
  piece(steel,0,1.047,.379,1.102,1.864,.106,trim);
  piece(body,0,1.047,.412,1.064,1.829,.067,trim);
  const map=doorArt(id,st.cost??perk.cost);
  const door=new T.Mesh(new T.PlaneGeometry(1.022,1.783),new T.MeshStandardMaterial({
    map,emissiveMap:map,emissive:0xfff4dc,emissiveIntensity:.085,roughness:.47,metalness:.09
  }));
  door.name='perk-glow';
  door.position.set(0,1.047,.448);
  root.add(door);

  // Crown profiles and side trim recall six different mechanical dispensers.
  switch(id){
    case 'iron_blood':
      piece(cream,0,2.004,-.018,.82,.138,.789,trim);
      piece(body,0,2.08,0,.61,.065,.59,trim);
      for(const side of [-1,1])piece(steel,side*.582,1.18,-.04,.016,1.3,.115);
      break;
    case 'rapid_hands':
      for(let i=0;i<3;i++)piece(i===1?steel:cream,0,1.974+i*.054,0,1.19-i*.14,.052,.8-i*.091,trim);
      for(const side of [-1,1])for(let i=0;i<3;i++)
        piece(cream,side*.58,1.47-i*.09,-.02,.018,.045,.67-i*.085);
      break;
    case 'overdrive':
      piece(black,0,2.015,0,1.22,.12,1.01);
      for(const side of [-1,1]){
        piece(cream,side*.21,2.081,0,.13,.015,.98);
        piece(black,side*.581,1.25,0,.022,.23,.844);
        for(let i=0;i<7;i++)piece(cream,side*.598,1.25,(i-3)*.112,.012,.11,.109,box,0,i%2 ? .01 : 0);
      }
      break;
    case 'marathon':
      for(let i=0;i<4;i++)piece(i%2?cream:body,0,1.971+i*.058,0,1.14-i*.207,.066,.82-i*.104);
      for(const side of [-1,1])for(let i=0;i<3;i++)
        piece(cream,side*(.52+i*.021),1.28,.456,.014,1.02+i*.1,.033);
      break;
    case 'last_stand':
      piece(cream,0,2.008,0,1.219,.136,.966,trim);
      piece(body,0,2.101,0,.4,.11,.58,trim);
      for(const side of [-1,1]){
        piece(cream,side*.575,1.24,0,.03,.47,.887);
        piece(body,side*.596,1.24,0,.021,.305,.107);
        piece(body,side*.596,1.24,0,.021,.107,.305);
      }
      break;
    case 'deadeye':
      piece(coin,0,2.025,0,1.215,.072,.946);
      piece(body,0,2.087,0,.988,.093,.81);
      for(const side of [-1,1]){
        piece(coin,side*.556,1.155,.403,.051,1.617,.068);
        for(const y of [.46,1.79])dial(coin,side*.549,y,.441,.05,.034);
      }
      break;
  }

  // Cast coin tower, slot, return lever and the pull knob.
  piece(steel,.36,1.125,.466,.211,.436,.091,trim);
  piece(black,.36,1.226,.515,.042,.135,.018);
  piece(coin,.36,1.214,.527,.017,.087,.014);
  dial(black,.36,1.063,.515,.073,.027);
  dial(steel,.36,1.063,.536,.056,.034);
  piece(black,.36,1.063,.556,.083,.017,.008,box,.34);
  dial(steel,.36,.81,.478,.061,.057);
  dial(body,.36,.81,.53,.046,.046);

  // A glass bottle lies in the sprung collection flap above the compressor.
  piece(steel,0,.467,.467,.854,.227,.096,trim);
  piece(black,0,.467,.518,.795,.182,.015);
  piece(steel,0,.368,.534,.861,.033,.049);
  piece(new T.Color(0x1e4933),-.054,.47,.529,.061,.436,.061,barrel,Math.PI/2);
  piece(cream,-.066,.47,.529,.064,.184,.064,barrel,Math.PI/2);
  piece(body,-.066,.47,.529,.065,.071,.065,barrel,Math.PI/2);
  piece(new T.Color(0x2c5436),.221,.47,.529,.031,.135,.031,barrel,Math.PI/2);
  piece(coin,.287,.47,.529,.037,.028,.037,barrel,Math.PI/2);
  for(const side of [-1,1]){
    for(let i=0;i<5;i++)piece(black,side*.305,.202+i*.026,.452,.291,.014,.012);
    for(let i=0;i<7;i++)piece(black,side*.581,.31+i*.045,-.088,.012,.022,.487);
    for(const y of [.197,1.887])dial(steel,side*.489,y,.45,.014,.019);
  }
  for(const [parts,material] of [
    [paint,new T.MeshStandardMaterial({vertexColors:true,metalness:.22,roughness:.39,emissive:body,emissiveIntensity:.105})],
    [metal,new T.MeshPhongMaterial({vertexColors:true,specular:0x939087,shininess:36})]
  ] as const){
    const mesh=new T.Mesh(mergeGeometries(parts),material);
    mesh.castShadow=mesh.receiveShadow=true;
    root.add(mesh);
    for(const part of parts)part.dispose();
  }
  for(const shape of [box,barrel,shell,trim])shape.dispose();
  return root;
}

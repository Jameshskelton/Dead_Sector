import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {patina} from '../render/Patina';

// A single baked plate for the pegboard, enamel placard and cast-in scales.
// Its distress pattern stays fixed whichever run seed placed the bench.
function toolBoard(){
  const sheet=document.createElement('canvas');
  sheet.width=1024;sheet.height=512;
  const c=sheet.getContext('2d')!;
  c.fillStyle='#735030';c.fillRect(0,0,1024,512);
  for(let y=152;y<512;y+=24)for(let x=12;x<1024;x+=24){
    c.fillStyle='#c28c5599';c.fillRect(x,y+2,7,7);
    c.fillStyle='#211913';c.fillRect(x,y,7,7);
  }
  c.fillStyle='#142929';c.fillRect(0,0,1024,139);
  c.fillStyle='#edb551';c.fillRect(12,10,1000,118);
  c.fillStyle='#1b3733';c.fillRect(16,14,992,110);
  c.fillStyle='#f9db9f';c.textAlign='center';
  c.font='900 97px Georgia,serif';c.fillText('REFORGE',514,102,602);
  c.font='bold 20px monospace';
  c.fillText('ARMORY',111,60);c.fillText('SERVICE',111,88);
  c.fillText('NO.  13',912,60);c.fillText('EST. 1947',912,88);
  for(const x of [215,805])for(let i=0;i<3;i++)
    c.fillRect(x-21+i*4,52+i*14,42-i*8,7);
  for(let i=0;i<820;i++){
    const x=i*179%1021,y=i*157%509;
    c.fillStyle=i%4?'#150e0a42':'#f9d58855';
    c.fillRect(x,y,i%8+1,1+i%2);
  }
  const tex=new T.CanvasTexture(sheet);
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}

// Origin is the middle of the footprint. The player stands on local +Z.
export function buildWorkbench(){
  const root=new T.Group();
  root.name='reforge-workbench';
  const wood:T.BufferGeometry[]=[],metal:T.BufferGeometry[]=[];
  const cube=new T.BoxGeometry(),cylinder=new T.CylinderGeometry(1,1,1,12);
  const forest=0x33554a,deep=0x183832,woodRed=0x9a4924,black=0x191d19;
  const brass=0xd5a053,steel=0x92958a,iron=0x474b44,chrome=0xcbd2c7,red=0xb43b24;
  function add(part:T.BufferGeometry,tint:number,parts=metal){
    const color=new T.Color(tint);
    const rgb=new Float32Array(part.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3)color.toArray(rgb,i);
    part.setAttribute('color',new T.BufferAttribute(rgb,3));
    parts.push(part);
  }
  function block(color:number,x:number,y:number,z:number,w:number,h:number,d:number,roll=0,parts=metal){
    add(cube.clone().scale(w,h,d).rotateZ(roll).translate(x,y,z),color,parts);
  }
  function rod(color:number,x:number,y:number,z:number,r:number,len:number,axis:'x'|'y'|'z'='y'){
    const geo=cylinder.clone().scale(r,len,r);
    if(axis==='z')geo.rotateX(Math.PI/2);
    if(axis==='x')geo.rotateZ(Math.PI/2);
    add(geo.translate(x,y,z),color);
  }
  function plank(color:number,x:number,y:number,z:number,w:number,h:number,d:number){
    block(color,x,y,z,w,h,d,0,wood);
  }

  // Oiled butcher block, steel edge guards and four through-bolted oak legs.
  for(let i=0;i<5;i++)plank(i%2?0xb57b46:0xcc9158,0,.875,(i-2)*.212,2.24,.111,.209);
  for(const s of [-1,1]){
    block(iron,s*1.097,.873,0,.053,.119,1.068);
    plank(0x724d32,s*.996,.44,0,.09,.114,.866);
    for(const end of [-1,1]){
      plank(0xa66839,s*.974,.414,end*.415,.142,.819,.132);
      block(iron,s*.974,.053,end*.415,.153,.106,.142);
      block(forest,s*.978,.764,end*.466,.159,.144,.054);
      rod(steel,s*.978,.762,end*.496,.025,.021,'z');
    }
  }
  plank(0x825433,0,.732,0,1.915,.167,.956);
  plank(0x754621,0,.183,0,1.933,.069,.901);
  // Drawers, brass library pulls and a ribbed steel locker under the vise.
  block(deep,.436,.493,-.008,.91,.634,.903);
  for(let i=0;i<4;i++){
    const y=.287+i*.145;
    block(i%2?forest:0x416358,.436,y,.461,.879,.135,.041);
    block(brass,.436,y,.491,.26,.066,.02);
    block(black,.436,y,.502,.201,.04,.008);
    block(steel,.436,y+.023,.518,.21,.028,.048);
  }
  block(deep,-.459,.475,-.012,.813,.595,.847);
  block(forest,-.459,.475,.42,.761,.553,.046);
  for(let i=0;i<6;i++)block(black,-.461,.283+i*.041,.446,.54,.021,.015);
  block(brass,-.173,.649,.465,.042,.166,.05);
  for(let i=0;i<28;i++)block(i%3?0x613919:0x3d2617,(i*113%199-99)*.0104,.875+i%5*.008,.531,.013+i%6*.013,.008,.006);

  // Raised pegboard and its steel cap, set behind the working surface.
  plank(0x563c25,0,1.502,-.464,2.143,1.151,.089);
  for(const s of [-1,1]){
    block(forest,s*1.067,1.509,-.414,.087,1.17,.162);
    for(const y of [1.006,1.978])rod(brass,s*1.069,y,-.323,.021,.025,'z');
  }
  block(deep,0,2.093,-.437,2.214,.081,.201);
  const map=toolBoard();
  const panel=new T.Mesh(new T.PlaneGeometry(2.064,1.109),new T.MeshStandardMaterial({
    map,emissiveMap:map,emissive:0xffdb9e,emissiveIntensity:.12,roughness:.83
  }));
  panel.name='reforge-sign';
  panel.position.set(0,1.49,-.413);
  root.add(panel);

  // Hooked combination wrenches, a carpenter's hammer and a row of punches.
  for(let i=0;i<4;i++){
    const x=-.942+i*.122,y=1.663-i*.041,len=.373-i*.047;
    rod(black,x,y-.01,-.364,.017,.112,'z');
    add(new T.TorusGeometry(.036-i*.003,.013,5,10).translate(x,y,-.338),chrome);
    block(steel,x,y-len/2,-.34,.037,len-.044,.031);
    block(chrome,x,y-len,-.34,.091,.042,.041);
    for(const s of [-1,1])block(chrome,x+s*.038,y-len-.031,-.34,.023,.056,.039,-s*.22);
  }
  block(woodRed,-.343,1.429,-.328,.053,.483,.056,.18,wood);
  block(steel,-.381,1.643,-.326,.238,.075,.073,.18);
  rod(chrome,-.501,1.625,-.326,.057,.051,'x');
  for(let i=0;i<4;i++){
    const x=-.183+i*.082;
    rod(i%2?red:black,x,1.385,-.326,.031,.176);
    rod(steel,x,1.552,-.326,.009,.166);
    rod(brass,x,1.452,-.326,.032,.023);
  }
  block(iron,-.057,1.344,-.355,.364,.051,.1);
  // Two felt-lined hooks hold the rifle clear of the hand tools.
  for(const x of [.26,.752]){
    block(iron,x,1.477,-.396,.062,.179,.031);
    rod(brass,x,1.534,-.378,.015,.018,'z');
    block(steel,x,1.45,-.318,.042,.025,.171);
    block(black,x,1.48,-.239,.043,.079,.031);
  }
  // Oil cans and tins on the shelf.
  plank(0xad7946,-.076,1.011,-.308,.915,.052,.202);
  for(let i=0;i<4;i++){
    const x=-.423+i*.156,h=[.16,.212,.108,.16][i];
    rod([red,forest,brass,0x43433b][i],x,1.037+h/2,-.307,.068,h);
    rod(0xe9ce94,x,1.04+h*.54,-.307,.069,h*.41);
    rod(steel,x,1.045+h,-.307,.069,.014);
    if(i<2)rod(brass,x,1.077+h,-.307,.013,.061);
  }

  // A small bakelite test meter, brass bezel, needle and selector.
  block(deep,.776,1.053,-.207,.429,.247,.348);
  dial(.776,1.056,-.024);
  function dial(x:number,y:number,z:number){
    rod(brass,x,y,z,.098,.029,'z');
    rod(0xf0d091,x,y,z+.016,.084,.01,'z');
    block(black,x+.013,y+.007,z+.022,.009,.117,.006,-.41);
    for(const side of [-1,1])rod(black,x+side*.149,y-.051,z,.036,.064,'z');
  }
  // Cast vise with steel jaws, a threaded spindle and a sliding T-handle.
  const vx=-.752;
  rod(black,vx,.953,.189,.203,.046);
  rod(forest,vx,1.017,.189,.168,.093);
  block(forest,vx,1.103,.221,.214,.119,.468);
  for(const side of [-1,1]){
    block(forest,vx,1.186,.19+side*.107,.264,.146,.106);
    block(steel,vx,1.265,.19+side*.094,.286,.07,.064);
    for(const dx of [-.092,.092])rod(black,vx+dx,1.265,.19+side*.132,.015,.013,'z');
  }
  rod(steel,vx,1.099,.42,.041,.143,'z');
  rod(iron,vx,1.099,.479,.064,.058,'z');
  block(chrome,vx,1.1,.497,.021,.346,.021,.37);
  for(const s of [-1,1])rod(steel,vx-s*.062,1.1+s*.16,.497,.025,.034);

  // Leather service mat. The pistol frame, slide and magazine are separate
  // pieces from the same unheld model used on the weapon racks.
  block(0x203c34,.153,.938,.169,1.188,.013,.598);
  for(const s of [-1,1])block(0xd2aa66,.153,.946,.169+s*.271,1.14,.003,.005);
  for(let i=0;i<=40;i++)block(0xd2aa66,-.402+i*.027,.946,.424,.003,.003,i%5?.017:.034);
  // Recoil spring, two spare barrels, a boxed optic and loose brass on the mat.
  for(let i=0;i<18;i++)rod(chrome,.274+i*.013,.968,.098,.017,.006,'x');
  for(let i=0;i<2;i++){
    const z=.184+i*.072;
    rod(i?steel:iron,.41,.974,z,.025,.348,'x');
    rod(black,.41,.974,z,.021,.35,'x');
    block(iron,.265,.979,z,.092,.058,.06);
  }
  rod(black,.48,.991,.345,.045,.35,'x');
  for(const x of [.311,.643])rod(iron,x,.991,.345,.057,.066,'x');
  rod(steel,.48,1.049,.345,.033,.045);
  for(let j=0;j<2;j++)for(let i=0;i<5;i++){
    const x=.895+i*.037;
    rod(brass,x,.971,.34+j*.064,.016,.079);
    rod(0xb76634,x,1.021,.34+j*.064,.011,.028);
  }
  // Open parts tray and stained oil bottle.
  block(iron,.943,.955,.046,.285,.045,.286);
  for(const side of [-1,1]){
    block(steel,.943+side*.137,.986,.046,.014,.072,.29);
    block(steel,.943,.986,.046+side*.137,.282,.072,.014);
  }
  for(let i=0;i<5;i++)rod(i%2?steel:brass,.86+i*.042,.988,.042,.023,.083,'z');
  rod(0x702d14,-.927,1.083,-.206,.077,.306);
  rod(0xf1cf90,-.927,1.081,-.206,.078,.144);
  rod(black,-.927,1.252,-.206,.051,.05);
  rod(brass,-.927,1.339,-.206,.011,.135);

  // A jointed, green-enamel task lamp. The warm pool is limited to the
  // working surface and participates in the game's dynamic light budget.
  block(deep,1.067,1.46,-.286,.085,.24,.123);
  block(iron,1.026,1.567,-.098,.046,.045,.466);
  block(iron,.921,1.641,.124,.046,.251,.046,1.01);
  for(const [x,y] of [[1.026,1.567],[.815,1.708]])
    rod(brass,x,y,.124,.046,.089,'z');
  add(new T.CylinderGeometry(.075,.196,.143,16,1,true).translate(.815,1.628,.124),forest);
  rod(brass,.815,1.558,.124,.199,.015);
  rod(deep,.815,1.718,.124,.081,.063);
  const lamp=new T.Mesh(new T.CylinderGeometry(.158,.176,.029,16),new T.MeshStandardMaterial({
    color:0xe3c997,emissive:0xffdd9d,emissiveIntensity:0
  }));
  lamp.name='bench-lamp';
  lamp.position.set(.815,1.541,.124);
  root.add(lamp);
  const light=new T.PointLight(0xffc783,0,2.28,1.55);
  light.position.set(.17,1.48,.409);
  light.name='bench-light';
  root.add(light);
  for(const [parts,map,name] of [[wood,patina('walnut'),'oak-frame'],[metal,patina('gunmetal'),'bench-tools']] as const){
    const mesh=new T.Mesh(mergeGeometries(parts),new T.MeshPhongMaterial({
      vertexColors:true,map,specular:parts===metal?0x52514a:0x19150e,shininess:21
    }));
    mesh.name=name;
    mesh.castShadow=mesh.receiveShadow=true;
    root.add(mesh);
    for(const geometry of parts)geometry.dispose();
  }
  cube.dispose();cylinder.dispose();
  return root;
}

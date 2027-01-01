import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {patina} from '../render/Patina';
import {floorAt} from './Elevation';

// Painted enamel and screened scales. All fixed markings share a single atlas.
function faceplate(ward:boolean){
  const sheet=document.createElement('canvas');
  sheet.width=1024;sheet.height=1024;
  const g=sheet.getContext('2d')!;
  const indigo='#182627',ivory='#f5e3b5',ochre='#f9b939';
  function rect(color:string,x:number,y:number,w:number,h:number){
    g.fillStyle=color;g.fillRect(x,y,w,h);
  }
  function label(value:string,color:string,size:number,x:number,y:number,width:number,font='monospace'){
    g.fillStyle=color;g.font='bold '+size+'px '+font;
    g.textAlign='center';g.fillText(value,x,y,width);
  }
  function disk(color:string,x:number,y:number,r:number){
    g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
  }
  // Upper fascia: a hand-drawn orbital mark with an offset red nucleus.
  rect('#112f30',0,0,1024,206);
  for(const y of [9,193])rect(ochre,11,y,1002,4);
  g.save();g.translate(107,101);
  for(const turn of [-1.047,0,1.047]){
    g.save();g.rotate(turn);g.scale(1,.389);
    g.beginPath();g.arc(0,0,73,0,Math.PI*2);
    g.strokeStyle=ivory;g.lineWidth=7;g.stroke();g.restore();
  }
  disk('#ff6848',0,0,15);g.restore();
  label('ATOMIC POWER',ivory,94,568,109,733,'Arial,sans-serif');
  label(ward?'ST. MERCY    /    EMERGENCY GENERATOR':'ANNEX   04    /    MAIN GENERATOR',ochre,39,568,160,748);
  // Ivory analogue meters, redline sectors and numbered graduations.
  for(let i=0;i<3;i++){
    const x=162+i*333,y=386;
    disk(ivory,x,y,157);
    for(let j=0;j<=20;j++){
      g.save();g.translate(x,y+37);g.rotate((j-10)*.115);
      rect(j>16?'#b82d23':indigo,-2,-155,j%5?4:7,j%5?16:30);
      g.restore();
    }
    for(let j=0;j<=4;j++){
      const a=(j-2)*.575;
      label(String(j*[25,20,30][i]),indigo,25,x+Math.sin(a)*105,y+45-Math.cos(a)*105,58);
    }
    label(['MW','PSI','VOLTS'][i],indigo,34,x,y+96,163);
    label(['OUTPUT','COOLANT','BUS  A'][i],indigo,18,x,y+123,164);
  }
  // Caution plate on the cylindrical biological shield.
  rect(ochre,0,564,448,442);
  rect(indigo,9,573,430,424);
  rect(ochre,18,582,412,406);
  for(let i=0;i<3;i++){
    const a=-Math.PI/3+i*Math.PI*2/3;
    g.fillStyle='#201924';g.beginPath();g.moveTo(224,750);
    g.arc(224,750,145,a,a+Math.PI/3);g.fill();
  }
  disk(ochre,224,750,46);disk(indigo,224,750,32);
  label('CAUTION',indigo,49,224,932,359,'Arial,sans-serif');
  label('RADIATION AREA',indigo,33,224,974,384);
  // Three annunciator windows share an atlas. Only one is bright at a time.
  for(const [i,mode] of ['STANDBY','ON LINE','TRIPPED'].entries()){
    rect(['#ffb733','#83ffbf','#ff5136'][i],470,573+i*78,540,73);
    label(mode,indigo,54,740,628+i*78,458);
  }
  rect('#efe3c5',470,811,540,98);
  label('MAIN BREAKER',indigo,57,740,885,495);
  rect(indigo,470,921,540,91);
  label('TYPE  NR-4   •   1964',ivory,41,740,984,494);
  // Flaked paint and fine scores etched into the screen print.
  for(let i=0;i<1800;i++)rect(i%3?'#3925153d':'#fff7cc44',i*313%1021,i*187%1019,i%10+1,1+i%2);
  const tex=new T.CanvasTexture(sheet);
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}

type Mode='standby'|'online'|'tripped';

// Keep the switchboard on the same two fixed wall sections as the original
// controls. Local +Z points into the room, toward the existing Start prompt.
export function buildGenerator(scene:T.Scene,point:{x:number;z:number},ward:boolean){
  const root=new T.Group();
  root.name='nuclear-generator';
  root.rotation.y=ward?Math.PI:0;
  root.position.set(point.x,floorAt(point.x,point.z),point.z+(ward?1.52:-.45));
  scene.add(root);
  const shell:T.BufferGeometry[]=[],fittings:T.BufferGeometry[]=[],plates:T.BufferGeometry[]=[];
  const enamel=0x40756e,sea=0x4f7e75,cream=0xb5ab8d,deep=0x163733;
  const dark=0x172125,iron=0x445250,brass=0xd29951,copper=0xaf5329,steel=0x9caaa4,yellow=0xffb83d;
  const cube=new T.BoxGeometry(),round=new RoundedBoxGeometry(1,1,1,2,.1);
  const drum=new T.CylinderGeometry(1,1,1,20);
  function paint(geo:T.BufferGeometry,hex:number,parts=fittings){
    const rgb=new T.Color(hex);
    const colors=new Float32Array(geo.attributes.position.count*3);
    for(let i=0;i<colors.length;i+=3)rgb.toArray(colors,i);
    geo.setAttribute('color',new T.BufferAttribute(colors,3));
    parts.push(geo.index?geo.toNonIndexed():geo);
    if(geo.index)geo.dispose();
  }
  function block(hex:number,x:number,y:number,z:number,w:number,h:number,d:number,body=false,tilt=0){
    const shape=body?round:cube;
    paint(shape.clone().scale(w,h,d).rotateZ(tilt).translate(x,y,z),hex,body?shell:fittings);
  }
  function rod(hex:number,x:number,y:number,z:number,r:number,len:number,axis:'x'|'y'|'z'='y'){
    const geo=drum.clone().scale(r,len,r);
    if(axis==='x')geo.rotateZ(Math.PI/2);
    if(axis==='z')geo.rotateX(Math.PI/2);
    paint(geo.translate(x,y,z),hex);
  }
  function plaque(x:number,y:number,z:number,w:number,h:number,u:number,v:number,width:number,height:number){
    const plane=new T.PlaneGeometry(w,h);
    const uv=plane.attributes.uv;
    for(let i=0;i<uv.count;i++)
      uv.setXY(i,(u+width*uv.getX(i))/1024,1-(v+height*(1-uv.getY(i)))/1024);
    plates.push(plane.translate(x,y,z));
  }
  function rim(hex:number,x:number,y:number,z:number,radius:number,thickness:number){
    paint(new T.TorusGeometry(radius,thickness,7,26).translate(x,y,z),hex);
  }

  // Cast base and the riveted green switchgear enclosure.
  block(dark,0,.106,0,2.43,.21,.973,true);
  block(iron,0,.211,.004,2.415,.064,.962);
  block(enamel,.515,1.164,-.032,1.365,1.922,.903,true);
  block(deep,.512,1.321,.413,1.309,1.463,.05,true);
  block(cream,.512,1.329,.442,1.259,1.391,.054,true);
  for(const side of [-1,1]){
    block(brass,.512+side*.593,1.332,.473,.018,1.278,.011);
    for(const h of [.72,1.938])rod(iron,.512+side*.564,h,.479,.015,.016,'z');
    for(let i=0;i<10;i++)block(dark,1.194,.68+i*.076,side*.172,.016,.032,.281);
  }
  for(let j=0;j<6;j++){
    block(dark,.513,.279+j*.052,.418,1.041,.026,.049);
    block(sea,.513,.29+j*.052,.442,1.042,.013,.038);
  }
  // A spun pressure vessel with a domed head and two bolted inspection rings.
  const tank=-.69;
  rod(deep,tank,.343,0,.46,.202);
  rod(iron,tank,1.227,-.01,.431,1.64);
  for(const [center,height] of [[.703,.49],[1.254,.506],[1.793,.49]]){
    rod(enamel,tank,center,-.01,.445,height);
    rod(sea,tank,center+.207,-.01,.447,.023);
  }
  paint(new T.SphereGeometry(.426,24,10,0,Math.PI*2,0,Math.PI/2)
    .scale(1,.74,1).translate(tank,2.028,-.01),sea,shell);
  for(const height of [.421,.977,1.515,2.042]){
    rod(iron,tank,height,-.01,.484,.088);
    rod(brass,tank,height,-.01,.486,.024);
    for(let i=0;i<16;i++){
      const r=i*Math.PI/8;
      rod(steel,tank+.461*Math.cos(r),height+.048,.461*Math.sin(r)-.01,.019,.031);
    }
  }
  for(const h of [.533,1.91])rod(yellow,tank,h,-.01,.449,.071);
  block(dark,tank,1.249,.413,.448,.448,.078);
  plaque(tank,1.249,.455,.424,.424,0,564,448,442);
  // Radial inspection hatch with brass studs and a central wheel.
  rod(dark,tank,.754,.421,.18,.106,'z');
  rod(iron,tank,.754,.483,.15,.029,'z');
  rim(copper,tank,.754,.543,.121,.015);
  for(let j=0;j<3;j++)block(copper,tank,.754,.533,.24,.015,.017,false,j*Math.PI/3);
  rod(brass,tank,.754,.539,.036,.049,'z');
  for(let j=0;j<8;j++){
    const a=j*Math.PI/4;
    rod(steel,tank+Math.sin(a)*.164,.754+Math.cos(a)*.164,.486,.012,.024,'z');
  }

  // The old annex meters are baked into the wall. This removable guard
  // encloses their bezels without changing the wall, collider or use point.
  if(!ward){
    block(deep,-.612,1.714,.398,1.038,.437,.155);
    block(iron,-.612,1.714,.478,1.014,.411,.02);
    block(dark,-.612,1.714,.491,.935,.346,.018);
    for(let i=0;i<6;i++){
      const y=1.574+i*.055;
      block(i%2?enamel:sea,-.611,y,.512,.843,.029,.044);
    }
    for(const x of [-1.084,-.142])for(const y of [1.557,1.87])
      rod(brass,x,y,.503,.017,.032,'z');
  }

  // Ribbed copper feed lines, bent elbows and the service manifold above
  // the shield. Keep the top below the annex's overhead steam main.
  for(let i=0;i<2;i++){
    const x=tank+i*.214-.086,z=i?-.187:.154,y=i?2.366:2.442;
    const run=new T.CurvePath<T.Vector3>();
    const a=new T.Vector3(x,2.243,z),b=new T.Vector3(x,y-.099,z),c=new T.Vector3(x+.099,y,z);
    run.add(new T.LineCurve3(a,b));
    run.add(new T.QuadraticBezierCurve3(b,new T.Vector3(x,y,z),c));
    run.add(new T.LineCurve3(c,new T.Vector3(.66,y,z)));
    addPipe(run,copper,.054);
    rod(brass,x,2.303,z,.082,.053);
    for(const dx of [-.21,.287,.57])rod(brass,dx,y,z,.077,.054,'x');
  }
  function addPipe(path:T.Curve<T.Vector3>,color:number,radius:number){
    paint(new T.TubeGeometry(path,22,radius,10),color);
  }
  rod(iron,.661,2.269,-.041,.221,.341);
  rod(brass,.661,2.427,-.041,.235,.06);
  for(let i=0;i<4;i++)rod(steel,.661,2.095+i*.081,.22,.026,.202,'z');
  // A small longitudinal alternator fin pack projects above the console.
  for(let i=0;i<11;i++)block(i%2?sea:deep,-.019+i*.087,2.117,.037,.052,.162,.552);
  // Hang the enamel fascia ahead of the existing wall risers, with the
  // service lines passing behind it instead of over the lettering.
  block(iron,0,2.701,.482,2.414,.466,.179,true);
  block(brass,0,2.706,.577,2.354,.427,.034);
  plaque(0,2.706,.596,2.313,.394,0,0,1024,206);
  for(const side of [-1,1]){
    block(iron,side*1.05,2.389,.266,.071,.477,.104);
    block(iron,side*1.05,2.577,.331,.071,.113,.246);
    for(const y of [2.536,2.865])rod(steel,side*1.132,y,.605,.016,.023,'z');
  }

  // Coolant inspection glass with a bronze cage down the left edge.
  rod(dark,-1.101,1.284,.272,.077,1.441);
  for(const y of [.572,.923,1.666,1.989])rod(brass,-1.101,y,.272,.092,.064);
  for(const s of [-1,1])rod(steel,-1.101+s*.06,1.209,.333,.01,1.258);
  // A brass instrument strip and knurled selector beneath the meters.
  block(deep,.516,1.092,.471,1.109,.297,.043);
  block(brass,.516,1.092,.496,1.076,.259,.018);
  block(dark,.516,1.092,.508,1.045,.233,.018);
  for(let i=0;i<2;i++){
    const x=.161+i*.711;
    rod(steel,x,1.086,.509,.087,.044,'z');
    rod(iron,x,1.086,.538,.07,.036,'z');
    block(cream,x,1.086,.561,.024,.11,.015,false,i?.64:-.54);
  }
  // Recessed main breaker, red insulating grip and striped steel guard.
  block(deep,.507,.796,.475,.44,.318,.043,true);
  block(dark,.507,.792,.493,.31,.237,.02);
  for(const s of [-1,1]){
    block(brass,.507+s*.164,.791,.511,.017,.232,.018);
    rod(steel,.507+s*.132,.792,.521,.032,.028,'z');
  }
  plaque(.512,.988,.518,.455,.066,470,811,540,98);
  plaque(.927,.778,.478,.302,.08,470,921,540,91);
  for(let i=0;i<6;i++){
    block(dark,.122,.691+i*.036,.48,.255,.021,.039);
  }
  for(let i=0;i<21;i++){
    const x=-1.121+i*.112;
    block(i%2?dark:yellow,x,.103,.49,.078,.122,.015,false,-.42);
  }

  // Paint the stationary hardware together in three batches.
  const finish=new T.MeshPhongMaterial({vertexColors:true,map:patina('gunmetal'),shininess:27,specular:0x382f24});
  const paintwork=new T.MeshPhongMaterial({vertexColors:true,map:patina('walnut'),shininess:39,specular:0x2c2a20});
  const map=faceplate(ward);
  const ink=new T.MeshStandardMaterial({map,color:0x3e3d3a,emissiveMap:map,emissive:0xfff9e6,emissiveIntensity:.5,roughness:.74});
  const needles:T.BufferGeometry[]=[];
  for(let i=0;i<3;i++){
    const x=.104+i*.406;
    for(const [r,z,hex] of [[.205,.473,dark],[.197,.484,brass],[.189,.494,iron]])
      rod(hex,x,1.627,z,r,.023,'z');
    plaque(x,1.627,.51,.351,.351,i*333+5,229,314,314);
    rim(brass,x,1.627,.517,.178,.012);
    rod(iron,x,1.586,.528,.021,.025,'z');
    needles.push(cube.clone().scale(.014,.149,.009).translate(0,.059,0));
  }
  for(const [parts,mat] of [[shell,paintwork],[fittings,finish],[plates,ink]] as const){
    const mesh=new T.Mesh(mergeGeometries(parts),mat);
    mesh.receiveShadow=parts!==plates;
    mesh.castShadow=parts!==plates;
    root.add(mesh);
    for(const geo of parts)geo.dispose();
  }
  cube.dispose();round.dispose();drum.dispose();
  const indicator=new T.Mesh(new T.BoxGeometry(.286,.054,.051),new T.MeshBasicMaterial({color:0x9c281c}));
  indicator.name='main-breaker';
  root.add(indicator);
  const needleParts=needles.map((geo,i)=>{
    const needle=new T.Mesh(geo,new T.MeshBasicMaterial({color:0x872115}));
    needle.name='dial-'+i;
    needle.position.set(.104+i*.406,1.586,.526);
    root.add(needle);
    return needle;
  });
  const strip=new T.PlaneGeometry(.469,.103);
  const uv=strip.attributes.uv;
  const windowMap=new T.Mesh(strip,new T.MeshBasicMaterial({map}));
  windowMap.position.set(.514,1.107,.521);
  windowMap.name='grid-window';
  root.add(windowMap);
  const lens=new T.MeshBasicMaterial();
  const pilot=new T.Mesh(new T.SphereGeometry(.074,12,8),lens);
  pilot.name='pilot-light';
  pilot.scale.z=.687;
  pilot.position.set(.904,2.203,.361);
  root.add(pilot);
  const light=new T.PointLight(0xffb43a,1.38,2.9);
  light.position.set(.32,1.93,.939);
  root.add(light);
  const scales=[1.6,1.35,2.02];
  let energized=false,seconds=0,load=0;
  function setPower(online:boolean,commissioned:boolean,lit:boolean){
    const state:Mode=online?'online':commissioned?'tripped':'standby';
    windowMap.userData.state=state;
    indicator.position.set(.507,state==='online' ? .872 : state==='tripped' ? .792 : .709,.537);
    energized=online&&lit;
    const row=online?1:commissioned?2:0;
    for(let i=0;i<uv.count;i++){
      uv.setXY(i,(471+538*(i%2))/1024,1-(574+row*78+(i<2?0:71))/1024);
    }
    uv.needsUpdate=true;
    lens.color.setHex(online?0x8cffc9:commissioned?0xff3e19:0xffaf38);
    light.color.copy(lens.color);
    light.intensity=energized ? 1.72 : online ? .1 : .67;
    ink.emissiveIntensity=energized ? .74 : .32;
    if(!energized)load=0;
    aimNeedles(true);
  }
  function aimNeedles(reducedMotion:boolean){
    for(let i=0;i<needleParts.length;i++){
      const tremor=reducedMotion ? 0 : Math.sin(seconds*(3+i*1.6))*.022;
      needleParts[i].rotation.z=1.15-load*(scales[i]+tremor);
    }
  }
  function update(dt:number,reducedMotion:boolean){
    if(!energized)return;
    seconds+=dt;
    load=reducedMotion ? 1 : T.MathUtils.damp(load,1,3.4,dt);
    aimNeedles(reducedMotion);
  }
  setPower(false,false,false);
  return {root,setPower,update};
}

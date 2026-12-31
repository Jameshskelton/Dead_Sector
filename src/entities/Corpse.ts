import * as T from 'three';

// Cross sections from sole to crown. The UV seam runs down the back.
// Each row is height, half width, half depth, forward offset, torn edge.
type Ring = [number,number,number,number?,number?];
function loft(rows:Ring[], sides=8){
  const positions:number[]=[], uv:number[]=[];
  function point(row:number,i:number){
    const [y,w,d,z=0,tear=0]=rows[row];
    const a=(i/sides-.5)*Math.PI*2;
    positions.push(Math.sin(a)*w,y-tear*((i*5)%sides)/sides,z+Math.cos(a)*d);
    uv.push(i/sides,(y-rows[0][0])/(rows[rows.length-1][0]-rows[0][0]));
  }
  for(let r=1;r<rows.length;r++) for(let i=0;i<sides;i++){
    point(r-1,i);point(r-1,i+1);point(r,i);
    point(r,i);point(r-1,i+1);point(r,i+1);
  }
  for(let i=1;i<sides-1;i++){
    point(0,0);point(0,i+1);point(0,i);
    const top=rows.length-1;
    point(top,0);point(top,i);point(top,i+1);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  return g;
}

const skull=loft([
  [-.143,.072,.083,.032],[-.108,.094,.089,.025],[-.067,.109,.108,.02],[-.032,.136,.137],
  [.029,.142,.152,-.009],[.088,.151,.157,-.008],[.15,.115,.121,-.016],[.177,.055,.069,-.015]
],16);
const coat=loft([
  [-.36,.246,.164,0,.085],[-.275,.249,.168],[-.126,.217,.145],
  [.132,.281,.186,-.014],[.279,.324,.172,-.026],[.365,.184,.14,-.026]
],10);
const muscle=loft([
  [-.5,.37,.38,0,.085],[-.29,.405,.43],[.16,.52,.5],[.39,.48,.46],[.5,.27,.31]
]);
const shard=new T.IcosahedronGeometry(.56,0);
const strip=new T.BoxGeometry().toNonIndexed();

// Low-resolution dried streaks, mottling and flecks. Linear RGB modulation
// leaves the palette per instance, including when the horde is batched.
function decay(face:boolean){
  const size=face?256:128, data=new Uint8Array(size*size*4);
  let seed=4321;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const streaks=Array.from({length:size},()=>rand()**9);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    const u=x/size,v=y/size;
    const stain=Math.sin(u*24+v*7)+Math.sin(37*v+Math.sin(u*42))+rand()*.9;
    const value=180+rand()*75-(stain>1.45?59:0)-(y%2)*12;
    let rot=stain>1.92||rand()<.025?.55:0;
    let shade=.81+.19*v;
    if(face){
      const dx=Math.abs(u-.5);
      const eye=((dx-.074)/.058)**2+((v-.465-dx*.21)/.101)**2;
      // Sunken cheeks and broken capillaries under the eyes.
      if(v<.52 && v>.26 && dx>.083 && dx<.19)shade*=.72+.19*Math.sin(v*19);
      if(v>.33 && v<.59 && Math.abs(dx-.095-.012*Math.sin(v*51))<.008)rot=.61;
      // Mottled temple and an asymmetric split along the cheekbone.
      const scar = Math.abs(v - .42 + .58*(u-.61) + .009*Math.sin(u*114));
      if(u>.57 && u<.71 && scar<.018+rand()*.012){
        shade *= scar<.008 ? .29 : .74;
        rot = .88;
      }
      if(eye<2.5) shade*=.14+.34*eye;
      // Eyelid folds and streaming old bruises follow the face UVs.
      if(eye>1.12&&eye<1.32)shade*=.51;
      const vein=Math.abs(dx-.064-.016*Math.sin(v*41)-.012*Math.cos(v*23));
      if(v>.18&&v<.45&&vein<.004+rand()*.003){rot=.72;shade*=.63;}
      if(v>.55&&v<.75&&dx<.13&&Math.cos(v*163+dx*18)>.82)shade*=.72;
      if(v>.55&&v<.91&&u>.522&&Math.abs(v-.64-(u-.54)*1.6)<.009+rand()*.011)rot=.77;
      if(v<.32 && dx<.132 && (dx<.077||streaks[x]>v*.43))rot=.89;
      if(dx<.037 && v<.32) shade*=.52;
      if(u>.61 && u<.69 && v<.76+rand()*.08)rot=.87;
    } else {
      // Frayed hem and a double stitched seam on the shared clothing plate.
      if(v<.045+.019*Math.sin(u*79)+rand()*.016) shade*=.46;
      if((x===7 || x===10) && y%5<3) shade*=1.24;
      const fold=Math.sin(55*v+3*Math.sin(17*u));
      shade*=(.71+.29*Math.min(1,4*v))*(.92+.08*fold);
      if(x===4 || x===size-5)shade*=y%3?.66:1.08;
      if(v<streaks[x]*.54 || (stain>1.32&&v<.38))rot=.83;
    }
    const c=value*shade;
    data.set([c*(1-.41*rot),c*(1-rot),c*(1-.94*rot),255],4*(y*size+x));
  }
  const map=new T.DataTexture(data,size,size);
  map.magFilter=T.NearestFilter;
  map.minFilter=T.NearestMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}
const skinMap=decay(true), grime=decay(false);
const materials=new Map<number,T.MeshLambertMaterial>();
const eye=new T.MeshLambertMaterial({color:0xfff4d2,emissive:0xc8c1a4,emissiveIntensity:.062});
function material(color:number,face:boolean){
  const key=color+(face?0x1000000:0);
  let m=materials.get(key);
  if(!m){
    m=new T.MeshLambertMaterial({color,map:face?skinMap:grime});
    materials.set(key,m);
  }
  return m;
}

const black=0x1e1719, gore=0x772221, scab=0x43181b, bone=0xe0c998, boot=0x393538;
const uniforms=[
  ['orderly',0x699d97,0x405b5c,0x312727],
  ['foreman',0xc26732,0x424548,0x695848],
  ['clerk',0xc2beb0,0x383d4b,0x48332b],
  ['patient',0xaeb9af,0x8b8672,0x797367],
  ['guard',0x56604f,0x414533,0x2e2521],
  ['evacuee',0x863e39,0x484f61,0x2a2020],
] as const;
const skinTones=[0xc3b595,0x9aa795,0xa08470,0xbab7aa,0x897562,0xb3a08d];

export function buildCorpse(kind:string,variant:number){
  const [role,uniform,pants,hair]=uniforms[variant%uniforms.length];
  const skin=skinTones[(variant+Math.floor(variant/uniforms.length))%skinTones.length];
  const helmet=kind==='armored'||kind==='boss', brute=kind==='brute', scream=kind==='screamer';
  const crawler=kind==='crawler', runner=kind==='runner';
  const civilian=kind==='shambler';
  const cloth=helmet?0x515849:brute?0x694735:scream?0xd6c8aa:runner?0x943e29:crawler?0x57545e:uniform;
  const bulk=brute?1.42:helmet?1.22:runner||scream||crawler?.87:1;
  const root=new T.Group();
  root.name=civilian?role:kind;
  root.rotation.order='YXZ';
  function add(parent:T.Object3D,geo:T.BufferGeometry,color:number,x:number,y:number,z:number,
    w:number,h:number,d:number,roll=0,pitch=0){
    const mesh=new T.Mesh(geo,color===-1?eye:material(color,geo===skull));
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,d);
    mesh.rotation.set(pitch,0,roll);
    parent.add(mesh);
    return mesh;
  }
  const torso=add(root,coat,cloth,0,1.19,0,bulk,1,bulk);
  add(torso,muscle,skin,0,.397,.004,.186,.246,.195,0,.32);
  const head=add(root,skull,skin,0,1.8,.042,brute?1.14:1,1,1);
  const side=variant%2?1:-1;
  const bald=scream||brute||role==='patient'||runner;
  const gap=scream?.102:[.002,.009,.018,.005,0,.021][variant%6];
  const sunken=variant%3===2;
  head.scale.z*=sunken?.94:1.035;
  head.scale.x*=role==='patient'?.9:role==='foreman'?1.02:.94;
  head.scale.y*=role==='clerk'?1.07:role==='guard'?.96:1;
  // Hollow orbits, hanging mandible and a crooked row of broken incisors.
  for(const s of [-1,1]){
    add(head,shard,skin,s*.146,-.018,-.018,.044,.085,.047,s*.2);
    add(head,shard,black,s*.061,.009,.129,.066,s===side?.037:.029,.031,s*.035);
    if(s!==side||variant%3!==1)
      add(head,shard,-1,s*.061,.008,.145,.023,.011,.013,s*.2);
    if(s!==side||variant%3!==2)
      add(head,shard,skin,s*.067,.036,.126,.105,.028,.038,s*(variant%3-.8)*.105);
    add(head,shard,s===side&&variant%3!==1?gore:skin,s*.083,-.031,.105,.087,.044,.049,s*.42);
    add(head,shard,s===side&&sunken?scab:skin,s*.058,-.092-gap*.42,.096,.058,.112+gap,.053,s*.14);
    add(head,shard,skin,s*.034,-.054,.13,.064,.046,.045,s*.29);
  }
  add(head,shard,skin,0,-.014,.146,.048,.092,.061,0,-.28);
  add(head,shard,black,0,-.041,.167,.037,.018,.016);
  add(head,shard,black,0,-.102-gap*.5,.122,scream?.136:.098,(scream?.047:.032)+gap,.056,-.07);
  const jaw=add(head,shard,skin,side*.009,-.144-gap,.108,.152,.077,.092,side*.12);
  for(const i of [-2,-1,0,1,2]){
    if(i===variant%5-2||(!scream&&gap<.01&&Math.abs(i)>1)) continue;
    add(head,strip,bone,i*.016,-.083+Math.abs(i)*.002,.15,.013,.009+(i+2)*.002,.012,i*.09);
  }
  const teeth=add(head,strip,bone,.024,-.126-gap,.15,.049,.015,.012,.12);
  if(civilian&&role==='patient'){
    // Slipped hospital dressing above one orbit.
    for(let i=0;i<3;i++)add(head,muscle,i===1?0x8b7561:0xbcb295,0,.064+i*.026,-.006,.312,.053,.32,-.21);
    add(head,shard,scab,.08,.063,.138,.079,.072,.024);
  }
  if(civilian&&role==='orderly'){
    add(head,shard,0x79918a,-.006,-.117,.153,.189,.089,.034,.23);
    for(const s of [-1,1])add(head,strip,0xb4a996,s*.104,-.074,.077,.012,.012,.18,0,.49);
  }
  if(helmet){
    add(head,muscle,0x41483f,0,.122,-.018,.395,.192,.42);
    add(head,shard,boot,0,.064,.07,.466,.064,.367);
  }else if(civilian&&role==='guard'){
    add(head,muscle,0x3a412f,0,.131,-.02,.33,.12,.36,-.12);
    add(head,shard,0x484936,0,.088,.164,.31,.039,.215,-.12,.22);
  }else if(civilian&&role==='foreman'){
    add(head,shard,hair,0,.079,-.084,.321,.212,.249);
    add(head,shard,gore,-.077,.129,.082,.103,.089,.089);
  }else if(!bald){
    add(head,shard,hair,0,.132,-.021,.343,.157,.378,side*.13);
    for(const s of [-1,1]){
      const length=role==='evacuee'?(s===1?.474:.256):.175;
      add(head,shard,hair,s*.129,.137-length*.42,-.066,.085,length,.222,-s*.13);
    }
    if(role==='orderly')add(head,shard,hair,.049,.166,-.169,.192,.202,.22);
    for(let i=-1;i<=1;i++)
      add(head,shard,hair,i*.067,.126+i*.014,.116,.076,.117,.052,-.46);
  }else{
    add(head,shard,gore,.067,.117,.102,.124,.083,.053,-.6);
  }
  // Cheek and throat planes break the silhouette beneath the jaw.
  for(const s of [-1,1]){
    add(head,shard,skin,s*.103,-.108,.047,.067,.108,.103,-s*.34);
    add(torso,shard,skin,s*.057,.402,.079,.035,.231,.039,s*.31,.25);
    add(torso,shard,cloth,s*.138,.318,.111,.258,.052,.047,s*.21);
  }
  if(sunken || scream){
    add(head,shard,scab,-side*.103,.024,.117,.081,.044,.027,side*.39);
    add(head,shard,gore,-side*.11,-.009,.126,.034,.096,.018,-side*.28);
    add(head,shard,bone,-side*.112,-.062,.119,.052,.022,.022,side*.21);
  }
  head.traverse(p=>{
    p.userData.headshot=true;
    if(p!==head && p.position.y<-.085)p.userData.jaw=true;
  });

  // Clothing follows the chest during recoil. All coordinates below are local.
  if(civilian&&role!=='patient'){
    for(const s of [-1,1])add(torso,shard,cloth,s*.085,.298,.134,.119,.161,.051,-s*.64);
    for(let j=0;j<4;j++)add(torso,strip,boot,-.012,.189-j*.088,.166,.016,.016,.017);
  }
  if(civilian){
    // Torn shirttail, exposed cheek tissue and a split seam on the worn side.
    const hem=role==='patient'?.27:role==='clerk'?.09:.15;
    add(torso,shard,cloth,side*.142,-.335,.112,.192,hem,.069,-side*.29);
    add(torso,strip,scab,side*.128,-.268,.142,.029,.123,.021,-side*.18);
    add(head,shard,scab,side*.096,-.046,.121,.049,.052,.019,side*.35);
    add(head,shard,gore,side*.088,-.054,.131,.021,.032,.011,side*.31);
  }
  const band=(color:number,y:number,h:number)=>add(torso,muscle,color,0,y,0,.535,h,.392);
  if(helmet||civilian&&role==='guard'){
    band(boot,-.265,.092);
    if(helmet)add(torso,coat,0x343938,0,.045,0,1.07,.82,1.18);
    for(const s of [-1,1]){
      add(torso,strip,0x32392d,s*.148,.164,.151,.081,.373,.068,s*-.16);
      add(torso,strip,0x636650,s*.133,-.072,.18,.188,.157,.081);
      add(torso,strip,0x444634,s*.133,-.033,.224,.19,.043,.018);
    }
  }else if(civilian&&role==='foreman'){
    band(bone,-.098,.06);
    for(const s of [-1,1]) add(torso,strip,0xe0ce78,s*.157,.114,.145,.057,.417,.026,-s*.16);
  }else if(civilian&&role==='clerk'){
    add(torso,strip,0x513644,.035,.069,.19,.068,.474,.026,.185);
    band(boot,-.267,.068);
  }else if(civilian&&role==='orderly'){
    add(torso,strip,0xe8dabe,-.137,.161,.161,.097,.113,.019,-.18);
    for(const r of [0,Math.PI/2])add(torso,strip,gore,-.137,.163,.173,.072,.023,.012,r);
  }else if(civilian&&role==='patient'||scream){
    add(torso,muscle,cloth,0,-.398,0,.548,.472,.395);
    for(let i=-2;i<=2;i++)add(torso,shard,cloth,i*.096,-.55,.105,.113,.24+.066*(i%2),.11,i*.085);
  }else if(brute){
    add(torso,coat,skin,0,.135,0,1.04,.82,1.06);
    for(const s of [-1,1])add(torso,strip,boot,s*.175,.106,.16,.084,.49,.057,-s*.18);
  }
  // Torn collar and ribs emerging through a diagonal rip.
  add(torso,shard,scab,side*.048,.324,.114,.17,.119,.097,-side*.29);
  if(role==='clerk'||role==='guard'){
    for(let i=0;i<3;i++)add(torso,shard,scab,-.117+i*.044,.12-i*.06,.184,.058,.074,.025);
  }else if(role==='foreman'||role==='patient'){
    add(torso,shard,gore,.087,.247,.146,.159,.196,.073,-.39);
    for(let i=0;i<4;i++)add(torso,shard,scab,.041+i*.026,.178,.181,.019,.122+i*.056,.023);
  }else{
    for(let i=0;i<3;i++)add(torso,shard,i===1?gore:scab,(civilian?1:side)*(.035+i*.039),.24-i*.042,.166,.047,.219+i*.052,.045,-.19);
  }
  if(crawler||brute||role==='patient'||role==='evacuee'){
    add(torso,shard,scab,-side*.083,-.064,.139,.246,.314,.083,-.34);
    for(let i=0;i<4;i++)add(torso,shard,bone,-side*.081,-.146+i*.056,.179,.178-i*.015,.026,.021,side*.27);
  }

  // Back yoke, spine folds and a torn pocket with an old identity card.
  add(torso,shard,cloth,0,.214,-.156,.47,.093,.06,side*.068);
  for(let i=0;i<3;i++)
    add(torso,shard,cloth,side*.034,-.19+i*.087,-.145,.34-i*.045,.054,.053,side*(.21-i*.135));
  if(civilian && role!=='patient'){
    add(torso,strip,cloth,-side*.143,.086,.159,.158,.142,.028,-side*.084);
    add(torso,strip,bone,-side*.145,.139,.178,.109,.074,.009,-side*.084);
    add(torso,strip,boot,-side*.17,.14,.185,.038,.046,.006);
    for(const y of [.13,.15])add(torso,strip,scab,-side*.122,y,.186,.045,.006,.006);
  }
  function arm(s:number){
    const g=new T.Group();
    g.position.set(s*.36*bulk,1.5,0);
    root.add(g);
    const width=brute?.302:helmet?.222:.18;
    const bare=brute||runner||crawler;
    const long=helmet||role==='clerk'||role==='evacuee';
    add(torso,shard,bare?skin:cloth,s*.292,.29,-.012,.252,.191,.228,-s*.34).userData.shoulder=s<0?'armL':'armR';
    add(g,muscle,bare?skin:cloth,0,-.139,0,width,.444,width,s*.077);
    add(g,muscle,bare?gore:long?cloth:skin,s*.011,-.335,0,width*.85,.222,width*.86);
    add(g,muscle,skin,s*.012,-.577,.033,width*.83,.382,width*.87,0,-.19);
    // Elbow and gathered sleeve follow the arm through a swing.
    add(g,shard,bare?skin:cloth,s*.017,-.369,-.066,width*.69,.124,.11,s*.21);
    if(!bare){
      const cuff=long?-.661:-.29;
      add(g,muscle,cloth,0,cuff,long?.053:0,width*1.04,.068,width*1.05,s*.13);
      add(g,shard,cloth,0,cuff+.069,.042,width,.061,width*.79,-s*.26);
    }
    // Salvaged identifiers stay on the limb when it breaks away.
    if(civilian&&s===side){
      if(role==='patient'||role==='orderly'){
        add(g,muscle,bone,0,-.65,.058,.17,.065,.153,0,-.19);
        add(g,strip,black,0,-.65,.134,.074,.025,.012);
      }else if(role==='guard'||role==='foreman'){
        add(g,muscle,role==='guard'?0xaec0b3:0xe0ce78,0,-.191,0,.205,.075,.205);
        add(g,strip,boot,0,-.19,.103,.061,.034,.015);
      }
    }
    if(s===side||bare)add(g,shard,gore,s*.014,-.532,.096,.078,.189,.05,s*.15);
    else if(long)add(g,muscle,cloth,s*.01,-.526,.027,width*.91,.309,width*.94,0,-.19);
    else if(civilian)add(g,muscle,bone,0,-.709,.058,.142,.043,.138);
    add(g,muscle,helmet?boot:skin,0,-.804,.081,width*.74,.165,.108,0,-.24);
    for(let i=-1;i<=1;i++)add(g,shard,helmet?boot:i===1?gore:skin,i*.041,-.918,.118,.042,.161-Math.abs(i)*.043,.051,i*.16,-.47);
    add(g,shard,skin,-s*.072,-.834,.117,.05,.118,.057,-s*.46,-.39);
    if(crawler)g.scale.y=1.09;
    return g;
  }
  function leg(s:number){
    const g=new T.Group();
    g.position.set(s*.17*bulk,.78,0);
    root.add(g);
    const color=civilian?pants:boot;
    add(g,muscle,color,0,-.11,0,.244*bulk,.524,.263,s*.06);
    add(g,muscle,crawler||role==='patient'&&!helmet?skin:color,0,-.475,0,.185*bulk,.388,.192);
    add(g,shard,s===side?scab:color,0,-.346,.083,.163,.174,.086,s*.13);
    add(g,muscle,boot,0,-.615,0,.199*bulk,.231,.196);
    add(g,muscle,boot,0,-.703,.065,.207*bulk,.143,.343);
    add(g,strip,black,0,-.762,.065,.205*bulk,.033,.335);
    add(g,shard,color,0,-.252,.082,.21*bulk,.06,.107,-s*.26);
    add(g,shard,color,0,-.289,-.089,.2*bulk,.064,.083,s*.32);
    return g;
  }
  return {root,torso,head,jaw,teeth,gap,armL:arm(-1),armR:arm(1),legL:leg(-1),legR:leg(1),variant};
}
export type PartRefs=ReturnType<typeof buildCorpse>;

// Phase is distance-driven. Stall on the weak foot, then catch the weight
// with the other leg. Neck motion lags the shoulder and eyes stay forward.
export function poseCorpse(parts:PartRefs,kind:string,phase:number,speed:number){
  const {root,head,legL,legR,armL,armR,variant}=parts;
  const sign=variant%2?1:-1;
  const run=kind==='runner', crawl=kind==='crawler';
  const weight=Math.min(1,speed/1.5);
  const beat=phase+(run?.07:.33)*Math.sin(phase);
  const step=Math.sin(beat)*weight;
  const limp=run?.025:.11+.07*(variant%4);
  const swing=step*(run?.61:.43);
  const lean=run?.31:.085+limp*.39;
  // Brief compression at footfall, followed by delayed head recovery.
  const plant = weight * Math.pow(Math.abs(Math.sin(beat)), 8);
  root.position.y -= .026 * root.scale.y * plant;
  root.rotation.x=lean+.038*plant;
  root.rotation.z=sign*(.016+limp*.09)+step*.039;
  // The pelvis drops as the feet separate. Keep the planted boot near the floor.
  root.position.y+=root.scale.y*(.78*(Math.cos(swing)-Math.cos(lean))+.011*Math.abs(step));
  legL.rotation.x=-lean+swing*(sign<0?1-limp:1);
  legR.rotation.x=-lean-swing*(sign>0?1-limp:1);
  head.rotation.set(-lean*.68+.074*Math.sin(beat-.62)-.045*plant,.085*Math.sin(phase*.5),sign*limp*.7-.063*step);
  // Counter-rotate the shoulders against the planted hip. The dragging
  // hand trails the faster arm, with a small kick when the heel catches.
  parts.torso.rotation.y = -.114*step;
  parts.torso.rotation.z = -.044*step;
  head.rotation.y += .073*step;
  const slack=(.5+.5*Math.sin(beat*1.4+variant))*(run?.021:.012);
  parts.jaw.position.y=-.144-parts.gap-slack;
  parts.jaw.rotation.x=-slack*7;
  parts.teeth.position.y=-.126-parts.gap-slack;
  const reach=Math.floor(variant/2)%3;
  const lead=sign===1?armR:armL, drag=sign===1?armL:armR;
  lead.rotation.set(-1.18+reach*.21+.15*step,0,-sign*(.13+.07*step));
  drag.rotation.set(-.23-reach*.26-.24*step,0,-sign*.11);
  drag.rotation.y=sign*.16*Math.sin(beat-.8)*weight;
  lead.rotation.x-=.092*plant;
  if(run){
    armL.rotation.x=-.8-.85*step;
    armR.rotation.x=-.8+.85*step;
  }else if(kind==='screamer'){
    head.rotation.x=-.36;
    armL.rotation.z=-.41;
    armR.rotation.z=.41;
  }else if(crawl){
    root.rotation.x=1.14;
    root.position.y+=root.scale.y*.08;
    head.rotation.x=-1.02;
    legL.rotation.x=.11*step;
    legR.rotation.x=-.11*step;
    armL.rotation.x=-2.05+.19*step;
    armR.rotation.x=-2.05-.19*step;
  }
}

// Reuse the horde detail geometry and material. Marks follow a joint and
// never add a second hit surface. Only the four newest impacts are kept.
export function wound(joint:T.Object3D,point:T.Vector3,marks:T.Mesh[],cut?:'slash'|'thrust'){
  const mark=marks.length===4?marks.shift()!:new T.Mesh(shard,material(scab,false));
  mark.userData.ignoreShots=true;
  mark.rotation.set(0,0,cut==='slash'?-.55:0);
  if(cut==='slash')mark.scale.set(.194,.032,.05);
  else if(cut==='thrust')mark.scale.set(.042,.104,.054);
  else mark.scale.set(.079,.097,.074);
  joint.add(mark);
  joint.worldToLocal(mark.position.copy(point));
  marks.push(mark);
}

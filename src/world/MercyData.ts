import type {MapData,StationDef,WallDef} from './MapData';
import {mercyX as X,floorAt} from './Elevation';

const at=(x:number,z:number)=>({x:X+x,z});
export const mercyPad={...at(0,-42),label:'RF · Air ambulance pad'};
export const mercyPower=at(-22,37), mercyMed=at(22,12);
export const mercyTasks=[
  [1,0,29,'01 · Answer the admitting phone','Admissions / The line has been disconnected since the evacuation. A pilot is asking for a bed.'],
  [1,21,27,'01 · Open the security ledger','Night watch / Every discharge bears the same signature. Yours.'],
  [6,-22,37,'01 · Start emergency power','Facilities / Current restored. Freight lift on standby. Security ledger required.'],
  [6,0,12,'02 · Page the night nurse','Switchboard / Someone on the third floor has been holding for eighteen years.'],
  [11,-21,4,'02 · Read the quarantine register','Ward C / The pilot was admitted without a pulse. He was still dictating coordinates.'],
  [11,21,4,'02 · Collect the theatre key','Nurse / I left the key under his tongue. Don’t let him follow you upstairs.'],
  [16,-21,-12,'03 · Unseal surgical isolation','Theatre / There are no lungs in the respirator circuit. Something is breathing through it.'],
  [16,0,-19,'03 · Trace the pulse','Monitor / Every bed is sending the same heartbeat to the air ambulance beacon.'],
  [21,21,-20,'03 · Cut the ventilator feed','Anaesthesia / Pressure falling. The ward below has started singing.'],
  [21,-21,12,'02 · Disconnect the ward relay','Nurse / The choir stops. One voice remains. It wants to go home.'],
  [21,21,-12,'03 · Recover the tissue archive','Pathology / Patient Zero is using the rescue frequency. The pilot is inside the signal.'],
  [26,-21,-20,'03 · Prime the specimen furnace','Pathology / A thermite capsule is taped to the case. Decide on the roof.'],
  [26,21,-47,'RF · Retune the aviation beacon','Flight desk / Keep the sample sealed. Pilot / Please. Don’t put me on that helicopter.']
].map(([wave,x,z,label,log])=>({wave:Number(wave),...at(Number(x),Number(z)),label:String(label),log:String(log)}));
export const mercyChapters=[
  ['Night intake','The emergency line is ringing. Answer it at admissions.'],
  ['Visiting hours','Search security and bring the backup generator online.'],
  ['Ward C','Follow the blue line uphill to the nurses’ station.'],
  ['Nil by mouth','Find the quarantine register and the theatre key.'],
  ['Scrub in','Trace the ventilator circuit through surgical isolation.'],
  ['The choir','Silence both relays and retrieve the tissue sample.'],
  ['Last rites','Arm the furnace and tune the roof beacon.'],
  ['Air ambulance','Kill Patient Zero. Hold the roof until the helicopter arrives.']
] as const;
export const mercyCases=[[-18,37],[8,26],[18,37],[-7,26],[-18,14],[17,14],[6,3],[17,-22],[-8,-22],[8,-34]].map(([x,z])=>at(x,z));
export const mercyTapes=[
  {...mercyCases[0],log:'Admissions • I recorded the first call. There is a second voice underneath the pilot.'},
  {...mercyCases[5],log:'Ward C • Each bed is a receiver. Reverse the playback to break the link.'},
  {...mercyCases[7],log:'Surgery • Three reels make a countertone. Send it from the roof before you board.'}
];
export const mercyEndings={
  lost:['Flatline','At 03:17 the switchboard lights up again. The next caller asks for you.'],
  retreat:['Against medical advice','The roof slips into fog. Below you, every ward begins to ring.'],
  carrier:['Transfer','The sample clears quarantine. Your headset fills with the sound of a hospital waking up.'],
  ashes:['Cautery','The case burns white. For the first time in eighteen years the hospital draws no power.'],
  silence:['Discharged','Three recordings cancel the pulse. The pilot gives his real name. You cross it off the register.']
} as const;
export const levels=['01  ADMISSIONS','02  WARD C','03  SURGERY','RF  AIR RESCUE'];
export const landings=[32,8,-16,-42];
export const rises=[20,-4,-28];
// Each department links both sides of a partition. The north entrance
// starts boarded. The south throat always stays open, including during outages.
const extensions=[
  'LAUNDRY / His uniform came down the chute while he was still wearing it.',
  'RECORDS / I found your discharge form. The date is tomorrow. The cause is drowning.',
  'RADIOLOGY / Those white lines in his chest are rotor blades. Count them.',
  'CHAPEL / We stopped reading the names at midnight. The empty pews kept answering.',
  'MORTUARY / Drawer three is open again. This time the handle is on the inside.',
  'BLOOD BANK / Bag 317 is filling up. Nobody is connected to it.'
];
export const wings=['LAUNDRY','RECORDS','RADIOLOGY','CHAPEL','MORTUARY','BLOOD BANK'].map((name,i)=>{
  const side=i%2?1:-1,level=Math.floor(i/2),z=landings[level];
  return {name,side,level,z,phone:at(side*26.36,z+2.19),message:extensions[i],id:'mercy_'+i,x:X+side*30};
});
// Keep both alternate caches free when placing equipment. A checkpoint can
// restore a different case arrangement from the one used during setup.
export const alternateMercyCases=[
  {slot:3,point:at(-12,37)},
  {slot:9,point:at(-10,-45)}
];
export function mercyLayout(random:()=>number){
  const slots=mercyCases.slice();
  // Preserve the three recording IDs and the ten-case economy across saves.
  for(const [i,id] of [1,2,4,6,8].entries()){
    const {x,z,side}=wings[i<4?i:4+Number(random()<.5)];
    slots[id]={x:x+side*(random()<.5?-1.4:1.4),z:z+(random()<.5?-3.6:3.6)};
  }
  for(const {slot,point} of alternateMercyCases)if(random()<.5)slots[slot]=point;
  return slots;
}
export function mercyArea(z:number,x=X){
  const wing=wings.find(w=>Math.abs(z-w.z)<8&&(x-X)*w.side>26);
  if(wing)return levels[wing.level].slice(0,2)+'  /  '+wing.name;
  const i=rises.findIndex(center=>Math.abs(z-center)<4);
  if(i>=0)return 'ASCENT  /  '+levels[i+1];
  return levels[Math.round(floorAt(X,z)/4)];
}
const walls:WallDef[]=[];
function wall(x:number,z:number,w:number,d:number,h=4.1,y=floorAt(X,z)){
  walls.push({...at(x,z),w,d,h,y,mat:'concrete'});
}
for(const {side:s,z,level} of wings){
  const y=level*4;
  wall(34*s,z,.42,16,4.1,y);
  for(const end of [-1,1]){
    wall(30*s,z+end*7.88,8,.26,4.1,y);
    wall(26*s,z+end*7.25,.42,1.5,4.1,y);
  }
  wall(26*s,z,.42,7,4.1,y);
}
for(const s of [-1,1])wall(s*26,-42,.42,20,1.35,12);
wall(0,40,52,.42);wall(0,-52,52,.42,1.35);
for(const z of rises){
  // Three independent routes, two stair flights and a central trolley incline.
  for(const s of [-1,1]){
    wall(s*10,z,14,8,8,floorAt(X,z)-2);
    wall(s*24,z,4,8,8,floorAt(X,z)-2);
  }
}
for(const z of landings.slice(0,3)){
  for(const s of [-1,1]){
    wall(13*s,z,.32,6.6);
    wall(8*s,z+3.15,4,.28);
    wall(8*s,z-3.15,4,.28);
    if(z===8||(z===-16&&s===-1)){
      wall(19.3*s,z,2.4,.3);
      wall(24.7*s,z,2.4,.3);
    }else wall(22*s,z,7.8,.3);
  }
}
for(const s of [-1,1]){
  wall(13*s,-42,3.6,5,2.5);
  wall(6*s,-48,4.2,1.8,1.8);
  wall(8*s,-36,3,2,1.5);
}
// Controlled-drug store behind the Ward C security shutter.
wall(18.2,9.32,.3,2.64);
wall(22,10.64,7.9,.28);
const stations:StationDef[]=[
  ['security','wallbuy',-10,39,'mp5',750],['desk','ammo',10,39,'',500],
  ['pharmacy','perk',25,8-2,'iron_blood',2500],['dispensary','wallbuy',-25,10,'shotgun',2000],
  ['ward','ammo',-25,6,'',500],['theatre','wallbuy',25,-14,'m4',1500],
  ['sterilizer','reforge',-25,-14,'',5000],['surgery','ammo',-25,-18,'',500],
  ['medevac','ammo',-20,-51,'',500],['cache','crate',12,-51,'',950],
].map(([id,type,x,z,item,cost])=>({id:String(id),type:type as StationDef['type'],...at(Number(x),Number(z)),
  rot:Number(x)===25?-Math.PI/2:Number(x)===-25?Math.PI/2:Number(z)>35?Math.PI:0,
  weapon:type==='wallbuy'?String(item):undefined,perk:type==='perk'?String(item):undefined,cost:Number(cost)}));
export const mercy:MapData={
  walls,stations,props:[],
  barricades:wings.map(({id,side,z,name})=>({id,...at(26*side,z-5),axis:'z',width:3,maxHp:110,label:name+' SHUTTER'})),
  doors:[],lights:[],landmarks:[],
  perimeter:{minX:X-34,maxX:X+34,minZ:-52,maxZ:40},playerStart:{...at(0,37),yaw:0},
  spawns:landings.flatMap(z=>[-23,-16,16,23].flatMap(x=>[at(x,z-5),at(x,z+5)])).concat(wings.map(({x,z})=>({x,z:z-4})))
};

// The three main ascents are always usable. These openings shorten flanking routes.
export const serviceGates=[
  {id:'ward_fire',...at(-22,8)},
  {id:'ward_lock',...at(22,8)},
  {id:'breach_morgue',...at(-22,-16)}
];
export const purge=at(-13.5,8),sprinkler=at(-13.5,-16);
export const lifts=[25,1,-23,-33].map(z=>at(-4.65,z));

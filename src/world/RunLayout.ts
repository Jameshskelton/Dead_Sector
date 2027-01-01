import {OUTPOST_13,type MapData,type StationDef} from './MapData';
import {CELL_SIZE,IMPASSABLE,type NavigationGrid} from '../systems/Navigation';
import {objectives,pad} from '../systems/Operation';
import {sites} from '../systems/Approaches';
import {hospital} from '../systems/PowerGrid';
import type {AABB} from './Collision';

type Point={x:number;z:number};
type Zone=readonly [number,number,number,number];
const yard:Zone=[-10,10,-8,8], armory:Zone=[-36,-18,-6,6], lab:Zone=[18,36,-6,6];
const dorm:Zone=[-12,12,-28,-14], ward:Zone=[20,35,-32,-15], bunker:Zone=[-12,12,14,28];
const depot:Zone=[18,39,10,18], motor:Zone=[-37,-20,-24,-15], annex:Zone=[-32,-22,16,20];
const west:Zone=[-45,-41,-22,22],east:Zone=[41,45,-26,26];
const coverZones=[yard,yard,armory,bunker,depot,motor,dorm,ward,lab,annex,bunker,armory,west,east,depot,bunker,dorm,lab,ward];
const barrelZones=[yard,yard,armory,lab,motor,depot,bunker,dorm,ward,annex,armory,lab,west,east];
const protectedPoints=[...objectives,pad,hospital,...sites,...OUTPOST_13.barricades,...OUTPOST_13.doors,
  ...OUTPOST_13.walls.filter(w=>w.breach),...OUTPOST_13.stations.filter(s=>s.type!=='wallbuy')];

function shuffle<T>(values:readonly T[],random:()=>number){
  const copy=values.slice();
  for(let i=copy.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [copy[i],copy[j]]=[copy[j],copy[i]];
  }
  return copy;
}

// Local +Z is the face of the display. Each bay has a clear approach from inside.
const wallBays=[
  [[-32.1,-7.38,0],[-22,-7.38,0],[-23,7.38,2]],
  [[-5,-29.38,0],[5,-29.38,0],[13.38,-20,-1]],
  [[-38.38,-18,1],[-34.5,-13.62,2],[-20.5,-13.62,2]],
  [[24,7.38,2],[33,7.38,2],[36.5,-7.38,0]],
  [[24,-33.38,0],[31.5,-33.38,0],[18.62,-19,1]],
  [[-13.38,26,1],[8,29.38,2],[-6,29.38,2]],
] as const;

export function rollStations(random:()=>number){
  const fixed=OUTPOST_13.stations.filter(s=>s.type!=='wallbuy');
  const guns=OUTPOST_13.stations.filter(s=>s.type==='wallbuy');
  const starter=guns.find(s=>s.weapon==='mp5')!;
  const order=shuffle(guns.filter(s=>s!==starter),random);
  order.splice(random()<.5?0:1,0,starter);
  return [...fixed,...order.map((s,i)=>{
    const choices=wallBays[i];
    const [x,z,turn]=choices[Math.floor(random()*choices.length)];
    return {...s,x,z,rot:turn*Math.PI/2};
  })];
}

// Supply cases have persistent slot IDs in checkpoints. Rotate the seven
// ordinary cases between wings, but keep each recording in its story room.
export function rollCases(nav:NavigationGrid,stations:StationDef[],random:()=>number,access:readonly Point[]=[]){
  const spare=shuffle([armory,dorm,ward,bunker,lab,armory,bunker],random);
  const protectedSpots=[...protectedPoints,...stations,...access];
  const positions:Point[]=[];
  for(let i=0;i<10;i++){
    const zone=i===0?dorm:i===5?ward:i===7?lab:spare.pop()!;
    const [l,r,n,s]=zone;
    const options:Point[]=[];
    for(let x=l+1;x<r;x++)for(let z=n+1;z<s;z++){
      // Keep the middle of the main travel lanes free, even in a blackout.
      if(Math.abs(x)<2||Math.abs(z)<2)continue;
      if(protectedSpots.some(p=>Math.hypot(x-p.x,z-p.z)<2.85))continue;
      if(positions.some(p=>Math.hypot(x-p.x,z-p.z)<3.5))continue;
      // Leave room for a player at the near edge and a clear lid sightline.
      if([0,.5,1,1.5].some(d=>[-.42,0,.42].some(dx=>nav.blocked[nav.cellIndex(x+dx,z+d)])))continue;
      options.push({x,z});
    }
    if(!options.length)throw new Error('Supply wing has no free approach: '+zone);
    positions.push(options[Math.floor(random()*options.length)]);
  }
  return positions;
}

export type Movable={hx:number;hz:number;barrel:boolean};
export type Placement=Point&{rot:number;box:Omit<AABB,'minY'|'maxY'>};
const center=(nav:NavigationGrid,x:number,z:number)=>nav.cellCenter(nav.cellIndex(x,z));
function sample(nav:NavigationGrid,[l,r,n,s]:Zone,random:()=>number){
  return center(nav,l+random()*(r-l),n+random()*(s-n));
}

// A free ring around every new footprint keeps all paths around it connected.
// Check the padded cell area, including diagonal corners, before reserving it.
export function rollCover(nav:NavigationGrid,objects:Movable[],stations:StationDef[],random:()=>number,access:readonly Point[]=[]){
  const occupied=nav.blocked.slice();
  const protectedSpots=[...access,...protectedPoints,...stations.filter(s=>s.type==='wallbuy').map(s=>({
    x:s.x+Math.sin(s.rot),z:s.z+Math.cos(s.rot)
  }))];
  const placements:Placement[]=[];
  let covers=0,barrels=0;
  for(const [index,p] of objects.map((p,i)=>[i,p] as const).sort((a,b)=>b[1].hx-a[1].hx)){
    const zones=p.barrel?barrelZones:coverZones;
    const zone=zones[(p.barrel?barrels++:covers++)%zones.length];
    for(let attempt=0;attempt<1200;attempt++){
      const region=attempt<80?zone:zones[Math.floor(random()*zones.length)];
      const {x,z}=sample(nav,region,random);
      const turned=random()<.5;
      const w=turned?p.hz:p.hx,d=turned?p.hx:p.hz;
      if((Math.abs(x)<w+1.65&&Math.abs(z)<30)||(Math.abs(z)<d+1.45&&Math.abs(x)<40))continue;
      if(p.barrel&&Math.hypot(x,z)<5)continue;
      if(protectedSpots.some(q=>Math.abs(q.x-x)<w+2.05&&Math.abs(q.z-z)<d+2.05))continue;
      const cell=nav.cellIndex(x,z);
      const dx=Math.floor((w+.38)/CELL_SIZE),dz=Math.floor((d+.38)/CELL_SIZE);
      let clear=true;
      for(let j=-dz-1;j<=dz+1&&clear;j++)
        for(let i=-dx-1;i<=dx+1;i++)if(occupied[cell+i+j*nav.cols]){clear=false;break;}
      if(!clear)continue;
      for(let j=-dz;j<=dz;j++)occupied.fill(1,cell+j*nav.cols-dx,cell+j*nav.cols+dx+1);
      placements[index]={x,z,rot:turned?Math.PI/2:0,box:{minX:x-w,maxX:x+w,minZ:z-d,maxZ:z+d}};
      break;
    }
    if(!placements[index])throw new Error('No clear floor space for movable cover');
  }
  return placements;
}

import {floorAt,inMercy,mercyX} from './Elevation';
export function safePickup(nav:NavigationGrid,x:number,z:number){
  const i=nav.cellIndex(x,z);
  if(i<0||nav.dist[i]===IMPASSABLE||nav.cost[i]!==1||(inMercy(x)?Math.abs(x-mercyX)>25||z>39||z< -51:Math.abs(x)>46||Math.abs(z)>38))return false;
  for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){
    const cell=i+j*nav.cols+k;
    if(nav.blocked[cell]||nav.cost[cell]!==1)return false;
  }
  return true;
}

// The workbench, mystery crate and perk machines can move between rooms and hospital levels. Other
// supplies retain their original service area and never change floors.
function* supplySites(st:StationDef,map:MapData){
  if(st.type==='crate'||st.type==='perk'||st.type==='reforge'){
    const {minX,maxX,minZ,maxZ}=map.perimeter;
    for(let x=minX+2;x<=maxX-2;x+=2)for(let z=minZ+2;z<=maxZ-2;z+=2){
      if(map===OUTPOST_13 && (Math.abs(x)<2 || Math.abs(z)<2))continue;
      if(inMercy(x) && Math.abs(x-mercyX)<2)continue;
      yield {x,z};
    }
    return;
  }
  const y=floorAt(st.x,st.z);
  const radius=st.id==='ammo_bunker'?13:8;
  for(let dx=-radius;dx<=radius;dx++)for(let dz=-radius;dz<=radius;dz++){
    const x=st.x+dx,z=st.z+dz;
    if(st.id.startsWith('ammo_') && (Math.abs(x)<2 || Math.abs(z)<2))continue;
    if(dx*dx+dz*dz<=radius*radius && floorAt(x,z)===y)yield {x,z};
  }
}

// Keep each station in its supply area. Only sample level, reachable floor;
// reserve standing room on the open side and keep doors and objectives clear.
export function rollSupplies(nav:NavigationGrid,stations:StationDef[],random:()=>number,avoid:readonly Point[],
  kind:StationDef['type'],map:MapData){
  const placed=[...avoid,...stations];
  const machines:Point[]=[];
  const approaches=stations.map(s=>({x:s.x+1.6*Math.sin(s.rot),z:s.z+1.6*Math.cos(s.rot)}));
  return stations.map(st=>{
    if(st.type!==kind)return st;
    const rack=kind==='wallbuy';
    const vending=kind==='perk';
    const bench=kind==='reforge';
    const options:StationDef[]=[];
    const backed:StationDef[]=[];
    for(const {x,z} of supplySites(st,map)){
      const y=floorAt(x,z);
      if(placed.some(p=>Math.hypot(p.x-x,p.z-z)<2.45))continue;
      if(vending && machines.some(p=>Math.hypot(p.x-x,p.z-z)<7))continue;
      if(approaches.some(p=>Math.hypot(p.x-x,p.z-z)<1.9))continue;
      const free=(a:number,b:number)=>{
        const i=nav.cellIndex(a,b);
        return i>=0 && !nav.blocked[i] && nav.cost[i]===1 && nav.dist[i]!==IMPASSABLE && floorAt(a,b)===y;
      };
      // Leave room to stand on the open side. A rack is wider than a crate.
      if(!free(x,z) || ![-.72,0,.72].every(u=>[-.72,0,.72].every(v=>free(x+u,z+v))))continue;
      const faces=[0,1,2,3].filter(side=>{
        const a=Math.round(Math.sin(side*Math.PI/2)),b=Math.round(Math.cos(side*Math.PI/2));
        if(bench && ![-1.35,1.35].every(k=>[-.78,0,.78].every(t=>free(x+b*k+a*t,z-a*k+b*t))))return false;
        if(rack && ![-1.28,1.28].every(k=>[-.55,0,.55].every(t=>free(x+b*k+a*t,z-a*k+b*t))))return false;
        const frontX=x+a*1.5,frontZ=z+b*1.5;
        if(placed.some(p=>Math.hypot(p.x-frontX,p.z-frontZ)<1.85))return false;
        return free(x+a*1.6,z+b*1.6) && [-.6,0,.6].every(k=>free(frontX+b*k,frontZ-a*k));
      });
      if(!faces.length)continue;
      // Prefer a back close to a partition with the controls facing the room.
      const wallFaces=vending || bench ? faces.filter(side=>{
        const r=side*Math.PI/2;
        const i=nav.cellIndex(x-Math.sin(r)*1.5,z-Math.cos(r)*1.5);
        return i>=0 && nav.blocked[i];
      }) : [];
      const turns=wallFaces.length?wallFaces:faces;
      const option={...st,x,z,rot:turns[Math.floor(random()*turns.length)]*Math.PI/2};
      (wallFaces.length?backed:options).push(option);
    }
    // Reject a box if it would pinch off a passage. Test the actual padded
    // footprint against the current flow field, including earlier crates.
    const before=nav.blocked.slice();
    const accessible=nav.dist.slice();
    const start=nav.cellCenter(accessible.indexOf(0));
    const choice=[...shuffle(backed,random),...shuffle(options,random)].find(option=>{
      nav.markSolid(supplyBounds(option));
      nav.markDirty();
      nav.computeFlow(start.x,start.z);
      const safe=accessible.every((dist,i)=>dist===IMPASSABLE || nav.blocked[i] || nav.dist[i]!==IMPASSABLE);
      if(!safe)nav.blocked.set(before);
      return safe;
    });
    if(!choice)throw new Error('No clear supply site for '+st.id);
    if(vending)machines.push(choice);
    placed.push(choice);
    placed.push({x:choice.x+Math.sin(choice.rot)*1.5,z:choice.z+Math.cos(choice.rot)*1.5});
    return choice;
  });
}

export function supplyBounds(st:StationDef):AABB{
  const y=floorAt(st.x,st.z);
  const sideways=Math.abs(Math.sin(st.rot))>.5;
  const {halfWidth,halfDepth,height,material}=supplySizes[st.type];
  const w=sideways?halfDepth:halfWidth,d=sideways?halfWidth:halfDepth;
  return {minX:st.x-w,maxX:st.x+w,minZ:st.z-d,maxZ:st.z+d,minY:y,maxY:y+height,material};
}

// Local half-extents before the station turns to face its approach.
const supplySizes={
  wallbuy:{halfWidth:1.03,halfDepth:.34,height:2.2,material:'metal'},
  crate:{halfWidth:.76,halfDepth:.57,height:1.08,material:'wood'},
  perk:{halfWidth:.62,halfDepth:.56,height:2.2,material:'metal'},
  reforge:{halfWidth:1.14,halfDepth:.57,height:2.14,material:'metal'},
  ammo:{halfWidth:.68,halfDepth:.42,height:.61,material:'wood'}
} as const;

export function supplyDepth(type:StationDef['type']){
  return supplySizes[type].halfDepth;
}

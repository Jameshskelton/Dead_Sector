import type {MapData,WallDef,StationDef} from './MapData';

const walls:WallDef[]=[];
function wall(x:number,z:number,w:number,d:number,breach?:string,h=4.2,y=0){
  walls.push({x,z,w,d,h,y,mat:'concrete',breach});
}
// A continuous promenade around six suites. Every suite has an open side
// entrance even before the glazed shortcuts shatter.
for(const side of [-1,1]){
  wall(0,18*side,60.4,.4);
  wall(30*side,0,.4,36);
  for(const x of [-20,0,20]){
    const z=side*5;
    for(const sign of [-1,1])wall(x+sign*4,z,5,.27);
    wall(x,z,3,.095,'glass_'+x+'_'+side,2.82);
    wall(x,z,3,.27,undefined,1.38,2.82);
  }
  for(const x of [-10,10]){
    wall(x,side*7.2,.32,4.65);
    wall(x,side*15.5,.32,5);
  }
}
const stations:StationDef[]=[
  {id:'typing',type:'wallbuy',weapon:'mp5',x:-20,z:-17.52,rot:0,cost:750},
  {id:'research',type:'wallbuy',weapon:'m4',x:20,z:-17.52,rot:0,cost:1500},
  {id:'sales',type:'wallbuy',weapon:'shotgun',x:-20,z:17.52,rot:Math.PI,cost:2000},
  {id:'records',type:'wallbuy',weapon:'ak47',x:20,z:17.52,rot:Math.PI,cost:1750},
  {id:'dispatch',type:'wallbuy',weapon:'lmg',x:0,z:17.52,rot:Math.PI,cost:3500},
  {id:'copy',type:'ammo',x:3.8,z:-4.52,rot:0,cost:500},
  {id:'copier',type:'ammo',x:-23.8,z:4.52,rot:Math.PI,cost:500},
  {id:'press',type:'reforge',x:-29,z:0,rot:Math.PI/2,cost:5000},
  {id:'mail',type:'crate',x:29,z:0,rot:-Math.PI/2,cost:1500},
  {id:'coffee',type:'perk',perk:'rapid_hands',x:-4,z:4.44,rot:Math.PI,cost:3000},
  {id:'tonic',type:'perk',perk:'iron_blood',x:23.5,z:-4.44,rot:0,cost:2500}
];
export const office:MapData={
  walls,stations,props:[],barricades:[],doors:[],lights:[],landmarks:[],
  playerStart:{x:0,z:2.6,yaw:0},perimeter:{minX:-30,maxX:30,minZ:-18,maxZ:18},
  spawns:[-1,1].flatMap(side=>[-28,-23,-13,-7,7,13,23,28].map(x=>({x,z:side*16})))
};
export const suites=['Typing pool','Reception','Computing','Accounts','Boardroom','Records'];
export function officeLabel(x:number,z:number){
  return Math.abs(z)<5?'Promenade':suites[(z>0?3:0)+(x<-10?0:x>10?2:1)];
}

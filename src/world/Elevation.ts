// Each service lane has a ramp at both ends. Keeping one walkable height per
// coordinate lets the entire horde share the existing navigation field.
export const lanes = [
  { left: -40, right: -18, north: -34, south: -27, height: 3.5, name: 'Garage roof' },
  { left: 18, right: 40, north: 20, south: 27, height: 3.5, name: 'Depot roof' },
  { left: -35, right: -3, north: 33, south: 37, height: -3.5, name: 'West maintenance' },
  { left: 3, right: 35, north: 33, south: 37, height: -3.5, name: 'East maintenance' },
];
export const ramp = 7;
// Saint Mercy occupies a separate coordinate band. Keeping a single surface
// per column lets the player, horde, pickups and ballistics share the same grade.
export const mercyX=128;
export const inMercy=(x:number)=>x>mercyX-36 && x<mercyX+36;
export function floorAt(x: number, z: number): number {
  if(inMercy(x)){
    const rise=(start:number)=>Math.min(4,Math.max(0,(start-z)*.5));
    return rise(24)+rise(0)+rise(-24);
  }
  for (const lane of lanes) {
    if (z < lane.north || z > lane.south || x <= lane.left || x >= lane.right) continue;
    return lane.height * Math.min(1, (x - lane.left) / ramp, (lane.right - x) / ramp);
  }
  return 0;
}

export function inTunnel(x: number, z: number): boolean {
  return z >= 33 && z <= 37 && Math.abs(x) >= 10 && Math.abs(x) <= 28;
}

export const links=[
  {id:'freight',x:-31.5,n:8,s:14,label:'ANNEX FREIGHT',side:1},
  {id:'decon',x:21.5,n:-13,s:-8,label:'WARD DECON',side:-1}
];
export function serviceLink(x:number,z:number){
  return links.find(l=>Math.abs(x-l.x)<1.8 && z>l.n && z<l.s);
}

export function sectorAt(x: number, z: number): string {
  for (const l of lanes)
    if (x >= l.left && x <= l.right && z >= l.north && z <= l.south) return l.name;
  const link=serviceLink(x,z);
  if(link)return link.label;
  if (z < -12) return x > 17 ? 'Field hospital' : x < -17 ? 'Motor pool' : 'Barracks';
  if (z > 12) return x < -19 ? 'Generator annex' : x > 14 ? 'Supply yard' : 'Bunker';
  return x < -13 ? 'Armory' : x > 13 ? 'Laboratory' : 'Courtyard';
}

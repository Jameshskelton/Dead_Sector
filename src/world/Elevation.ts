// Each service lane has a ramp at both ends. Keeping one walkable height per
// coordinate lets the entire horde share the existing navigation field.
export const lanes = [
  { left: -40, right: -18, north: -34, south: -27, height: 3.5, name: 'Garage roof' },
  { left: 18, right: 40, north: 20, south: 27, height: 3.5, name: 'Depot roof' },
  { left: -35, right: -3, north: 33, south: 37, height: -3.5, name: 'West maintenance' },
  { left: 3, right: 35, north: 33, south: 37, height: -3.5, name: 'East maintenance' },
];
export const ramp = 7;
export function floorAt(x: number, z: number): number {
  for (const lane of lanes) {
    if (z < lane.north || z > lane.south || x <= lane.left || x >= lane.right) continue;
    return lane.height * Math.min(1, (x - lane.left) / ramp, (lane.right - x) / ramp);
  }
  return 0;
}

export function inTunnel(x: number, z: number): boolean {
  return z >= 33 && z <= 37 && Math.abs(x) >= 10 && Math.abs(x) <= 28;
}

export function sectorAt(x: number, z: number): string {
  for (const l of lanes)
    if (x >= l.left && x <= l.right && z >= l.north && z <= l.south) return l.name;
  if (z < -12) return x > 17 ? 'Field hospital' : x < -17 ? 'Motor pool' : 'Barracks';
  if (z > 12) return x < -19 ? 'Generator annex' : x > 14 ? 'Supply yard' : 'Bunker';
  return x < -13 ? 'Armory' : x > 13 ? 'Laboratory' : 'Courtyard';
}

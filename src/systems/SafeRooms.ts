// Safe rooms: physical zones where spawning and director pressure pause.
// Terminals inside already exist (triage, armory, barracks cases).
export interface SafeRoom { name: string; x: number; z: number; radius: number; }

export const SAFE_ROOMS: SafeRoom[] = [
  { name: 'Hospital triage', x: 24, z: -18, radius: 6 },
  { name: 'Armory', x: -27, z: 0, radius: 5 },
  { name: 'Barracks bunk', x: -6, z: -17, radius: 5 },
  { name: 'Generator annex', x: 13, z: -18, radius: 6 },
];

export function safeRoomAt(x: number, z: number): SafeRoom | undefined {
  return SAFE_ROOMS.find(r => Math.hypot(x - r.x, z - r.z) <= r.radius);
}

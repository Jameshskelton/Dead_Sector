import { lanes, floorAt, links } from './Elevation';
export {links} from './Elevation';
/**
 * Outpost 13 — handcrafted military research facility layout.
 * Units: meters. Ground plane y=0. x east, z south.
 *
 * The map is defined as axis-aligned wall slabs (boxes) plus doors,
 * barricades, spawns, props, lights, and stations. This data drives both
 * the visual map builder and the collision/navigation world.
 */

export interface WallDef {
  breach?: string;
  x: number; z: number; w: number; d: number; h: number;
  mat: 'concrete' | 'brick' | 'metal' | 'bunker';
  y?: number;
}

export type DoorStyle = 'standard' | 'blast' | 'bulkhead' | 'shutter';

export interface DoorDef {
  id: string;
  x: number; z: number; w: number; d: number; h: number;
  cost: number;
  label: string;
  /** Controls the generated structural portal around the opening. */
  style?: DoorStyle;
}

export interface BarricadeDef {
  id: string;
  x: number; z: number;
  /** 'x' = width along x, 'z' = width along z */
  axis: 'x' | 'z';
  width: number;
  maxHp: number;
  label: string;
}

export interface SpawnDef { x: number; z: number }

export interface PropDef {
  type: 'crate' | 'crate_stack' | 'barrel' | 'sandbags' | 'truck' | 'jeep' | 'bed' | 'locker' | 'table' | 'tank' | 'terminal' | 'rack' | 'floodlight' | 'tree' | 'debris' | 'fence';
  x: number; z: number; rot?: number;
}

export interface LightDef {
  x: number; y: number; z: number;
  color: number; intensity: number; range: number;
  flicker?: boolean;
}

export interface StationDef {
  type: 'perk' | 'reforge' | 'crate' | 'wallbuy' | 'ammo';
  x: number; z: number; rot: number;
  id: string;
  perk?: string;
  weapon?: string;
  cost?: number;
}

export type SectorStyle = 'quarters' | 'infirmary' | 'armory' | 'laboratory' | 'bunker' | 'generator';
export type FloorFinish = 'parquet' | 'porcelain' | 'tread';

/** Open or powered thresholds that receive a generated structural surround. */
export interface ThresholdDef {
  x: number; z: number;
  width: number; height: number;
  /** x = opening runs along x, z = opening runs along z. */
  axis: 'x' | 'z';
  style?: DoorStyle;
}

/**
 * Sector-level presentation metadata. The generated art kit addresses rooms by
 * these bounds and identities, so a layout change cannot leave a hand-built
 * architectural treatment behind in the wrong space.
 */
export interface SectorDef {
  name: string;
  style: SectorStyle;
  l: number; r: number; n: number; s: number;
  wall: number;
  trim: number;
  light: number;
  structural: number;
  floor: FloorFinish;
  hero?: boolean;
}

export interface MapData {
  walls: WallDef[];
  doors: DoorDef[];
  barricades: BarricadeDef[];
  spawns: SpawnDef[];
  props: PropDef[];
  lights: LightDef[];
  stations: StationDef[];
  passages?: Passage[];
  sectors?: SectorDef[];
  thresholds?: ThresholdDef[];
  playerStart: { x: number; z: number; yaw: number };
  perimeter: { minX: number; maxX: number; minZ: number; maxZ: number };
  landmarks: Array<{ x: number; z: number; type: string }>;
}

// ---------------------------------------------------------------------------
// Helper: wall segment along an axis. x1..x2 along x (or z1..z2 along z).
// ---------------------------------------------------------------------------
function wall(x1: number, z1: number, x2: number, z2: number, h: number, mat: WallDef['mat'], y = 0): WallDef {
  // Axis-aligned walls get a real 0.6 m thickness so they render as solid
  // blocks and collide cleanly; zero-thickness planes wedge zombies and
  // look invisible edge-on.
  const TH = 0.6;
  return {
    x: (x1 + x2) / 2,
    z: (z1 + z2) / 2,
    w: x1 === x2 ? TH : Math.abs(x2 - x1),
    d: z1 === z2 ? TH : Math.abs(z2 - z1),
    h,
    mat,
    y,
  };
}

const H = 3.6;   // standard wall height
const BH = 4.2;  // bunker height

const walls: WallDef[] = [];

// === Perimeter fence walls (h=4.5, concrete) with 4 breaches ===============
walls.push(wall(-48, -40, -7, -40, 4.5, 'concrete'));
walls.push(wall(7, -40, 48, -40, 4.5, 'concrete'));
walls.push(wall(-48, -40, -48, -3, 4.5, 'concrete'));
// West breach gap z -3..3 (zombies enter through the broken wall)
walls.push(wall(-48, 3, -48, 40, 4.5, 'concrete'));
walls.push(wall(-48, 40, -4, 40, 4.5, 'concrete'));
walls.push(wall(4, 40, 48, 40, 4.5, 'concrete'));
walls.push(wall(48, -40, 48, -3, 4.5, 'concrete'));
// East breach gap z -3..3 (zombies enter through the broken wall)
walls.push(wall(48, 3, 48, 40, 4.5, 'concrete'));

// === Courtyard (x -12..12, z -10..10) with 4 door gaps =====================
// North wall (z=-10): gap x -1.4..1.4
walls.push(wall(-12.5, -10, -1.4, -10, H, 'concrete'));
walls.push(wall(1.4, -10, 12.5, -10, H, 'concrete'));
// South wall (z=10): gap x -1.4..1.4 (bunker door)
walls.push(wall(-12.5, 10, -1.4, 10, H, 'concrete'));
walls.push(wall(1.4, 10, 12.5, 10, H, 'concrete'));
// West wall (x=-12.5): gap z -1.4..1.4 (armory door)
walls.push(wall(-12.5, -10, -12.5, -1.4, H, 'concrete'));
walls.push(wall(-12.5,1.4,-12.5,4,H,'concrete'),
  {...wall(-12.5,4,-12.5,7,H,'metal'),breach:'breach_court'},
  wall(-12.5,7,-12.5,10,H,'concrete'));
// East wall (x=12.5): gap z -1.4..1.4 (lab door)
walls.push(wall(12.5, -10, 12.5, -1.4, H, 'concrete'));
// Optional flank to the depot ramps. Both sides can use the breach.
walls.push(wall(12.5,1.4,12.5,3,H,'concrete'),
  {...wall(12.5,3,12.5,6,H,'metal'),breach:'breach_depot'},
  wall(12.5,6,12.5,10,H,'concrete'));

// === Doorway corridors (short walls flanking each gap) ======================
// North corridor (courtyard <-> barracks): x -1.9..1.9, z -12.5..-10
walls.push(wall(-1.9, -12.5, -1.9, -10, H, 'concrete'));
walls.push(wall(1.9, -12.5, 1.9, -10, H, 'concrete'));
// West corridor (courtyard <-> armory): z -1.9..1.9, x -16..-12.5
walls.push(wall(-16, -1.9, -12.5, -1.9, H, 'concrete'));
walls.push(wall(-16, 1.9, -12.5, 1.9, H, 'concrete'));
// East corridor (courtyard <-> lab): z -1.9..1.9, x 12.5..16
walls.push(wall(12.5, -1.9, 16, -1.9, H, 'concrete'));
walls.push(wall(12.5, 1.9, 16, 1.9, H, 'concrete'));
// South corridor (courtyard <-> bunker): x -1.9..1.9, z 10..12.5
walls.push(wall(-1.9, 10, -1.9, 12.5, H, 'concrete'));
walls.push(wall(1.9, 10, 1.9, 12.5, H, 'concrete'));

// Barricade half-widths: window width 3.4 => half 1.7
const BW = 1.7;

// === Barracks (x -14..14, z -30..-12), brick ================================
walls.push(wall(-14, -30, -2, -30, H, 'brick'));
walls.push(wall(2, -30, 14, -30, H, 'brick'));
// South wall z=-12: door gap x -1.4..1.4; windows x=-6.25 and x=6.25
walls.push(wall(-14, -12, -6.25 - BW, -12, H, 'brick'));
walls.push(wall(-6.25 + BW, -12, -1.4, -12, H, 'brick'));
walls.push(wall(1.4, -12, 6.25 - BW, -12, H, 'brick'));
walls.push(wall(6.25 + BW, -12, 14, -12, H, 'brick'));
// West wall x=-14: window gap z -22.7..-19.3
walls.push(wall(-14, -30, -14, -21 - BW, H, 'brick'));
walls.push(wall(-14,-21+BW,-14,-18,H,'brick'),
  {...wall(-14,-18,-14,-15,H,'metal'),breach:'breach_motor'},
  wall(-14,-15,-14,-12,H,'brick'));
walls.push(wall(14,-30,14,-27,H,'brick'),
  {...wall(14,-27,14,-23,H,'metal'),breach:'breach_barracks'},
  wall(14,-23,14,-12,H,'brick'));                       // east
// Interior partition at z=-21 with door gap x -1.4..1.4
walls.push(wall(-11.5, -21, -1.4, -21, H, 'brick'));
walls.push(wall(1.4, -21, 14, -21, H, 'brick'));
walls.push(wall(-1.4, -21.25, 1.4, -20.75, 1, 'brick', 2.6)); // lintel above door

// === Armory (x -38..-16, z -8..8), metal ===================================
// Covered loading bay to motor pool.
walls.push(wall(-38,-8,-31,-8,H,'metal'));
walls.push(wall(-27,-8,-16,-8,H,'metal'));
// South wall z=8: window gap x -28.7..-25.3
walls.push(wall(-38,8,-33,8,H,'metal'),wall(-30,8,-27-BW,8,H,'metal'));
walls.push(wall(-27 + BW, 8, -16, 8, H, 'metal'));
walls.push(wall(-38, -8, -38, -2, H, 'metal'));
walls.push(wall(-38, 2, -38, 8, H, 'metal'));
// East wall with door gap z -1.4..1.4
walls.push(wall(-16, -8, -16, -1.4, H, 'metal'));
walls.push(wall(-16, 1.4, -16, 8, H, 'metal'));

// === Laboratory (x 16..38, z -8..8), concrete w/ metal accents =============
// North wall z=-8: window gap x 25.3..28.7
walls.push(wall(16,-8,20,-8,H,'concrete'),wall(23,-8,27-BW,-8,H,'concrete'));
walls.push(wall(27 + BW, -8, 32, -8, H, 'concrete'));
walls.push(wall(35, -8, 38, -8, H, 'concrete'));
walls.push(wall(16, 8, 26, 8, H, 'concrete'));
walls.push(wall(30, 8, 38, 8, H, 'concrete'));
// East wall x=38: window gap z -1.7..1.7
walls.push(wall(38, -8, 38, -BW, H, 'concrete'));
walls.push(wall(38, BW, 38, 8, H, 'concrete'));
walls.push(wall(16, -8, 16, -1.4, H, 'concrete'));
walls.push(wall(16, 1.4, 16, 8, H, 'concrete'));

// === Bunker (x -14..14, z 12.5..30), raised concrete ========================
walls.push(wall(-14,30,-2,30,BH,'bunker'),wall(2,30,14,30,BH,'bunker'));
walls.push(wall(-14, 12.5, -14, 16.6, BH, 'bunker'));
walls.push(wall(-14, 19.4, -14, 30, BH, 'bunker'));
walls.push(wall(14, 12.5, 14, 21, BH, 'bunker'));
walls.push(wall(14, 25, 14, 30, BH, 'bunker'));
// North wall z=12.5 with door gap x -1.4..1.4 (the locked bunker door)
walls.push(wall(-14, 12.5, -1.4, 12.5, BH, 'bunker'));
walls.push(wall(1.4, 12.5, 14, 12.5, BH, 'bunker'));
walls.push(wall(-1.4, 12.25, 1.4, 12.75, 1.4, 'bunker', 2.8)); // lintel

// === Generator annex (x -34..-20, z 14..22), bunker =========================
walls.push(wall(-34,14,-33,14,3.8,'bunker'),wall(-30,14,-20,14,3.8,'bunker'));
walls.push(wall(-34, 22, -20, 22, 3.8, 'bunker'));
walls.push(wall(-34,14,-34,16.5,3.8,'bunker'),wall(-34,19.5,-34,22,3.8,'bunker'));
// East wall x=-20 with door gap z 16.6..19.4
walls.push(wall(-20, 14, -20, 16.6, 3.8, 'bunker'));
walls.push(wall(-20, 19.4, -20, 22, 3.8, 'bunker'));
walls.push(wall(-20.25, 16.6, -19.75, 19.4, 1, 'bunker', 2.8)); // lintel
// Annex corridor x -20..-14, z 16.6..19.4
walls.push(wall(-20, 16.6, -14, 16.6, 3.8, 'bunker'));
walls.push(wall(-20, 19.4, -14, 19.4, 3.8, 'bunker'));

// Hospital. Triage faces the lab, the second ward exits toward the barracks.
walls.push(
  wall(18,-34,37,-34,H,'brick'), wall(37,-34,37,-33,H,'brick'),wall(37,-29,37,-26,H,'brick'),
  {...wall(37,-26,37,-22,H,'metal'),breach:'breach_ward'},
  wall(37,-22,37,-13,H,'brick'),
  wall(18,-34,18,-27,H,'brick'), wall(18,-23,18,-13,H,'brick'),
  wall(18,-13,20,-13,H,'brick'),wall(23,-13,25,-13,H,'brick'), wall(29,-13,37,-13,H,'brick'),
  wall(18,-22,23,-22,H,'concrete'), wall(27,-22,32,-22,H,'concrete'),
  wall(32,-30,32,-26,H,'concrete'),
  wall(-39,-24,-39,-16,H,'metal'), wall(-39,-13,-32,-13,H,'metal'),
  wall(-27,-13,-18,-13,H,'metal'), wall(-18,-24,-18,-23,H,'metal'),
  wall(-26,14.8,-23,14.8,2.2,'metal')
);
// Covered walks share footprints with the ceiling, field map, lighting and art kit.
export type Passage={name:string;label:string;bounds:[number,number,number,number];cold?:boolean};
export const passages:Passage[]=[
  {name:'GarageLift',label:'Garage ramp',bounds:[-18,-34,-14,-19]},
  {name:'OrdnanceWalk',label:'Ordnance walk',bounds:[-32,-13,-27,-8]},
  {name:'WardBridge',label:'Ward bridge',bounds:[14,-27,18,-23],cold:true},
  {name:'Transfer',label:'Ward transfer',bounds:[25,-13,29,-8],cold:true},
  {name:'RadioCabin',label:'Radio cabin',bounds:[37,-34,42,-28],cold:true},
  {name:'CryoWalk',label:'Cryo passage',bounds:[26,8,30,12],cold:true},
  {name:'Dispatch',label:'Dispatch',bounds:[14,12,30,16],cold:true},
  {name:'Airlock',label:'Depot airlock',bounds:[14,16,18,27]},
  {name:'B1Junction',label:'B1 junction',bounds:[-3,30,3,37]},
  {name:'PumpHall',label:'Pump hall',bounds:[-39,16.5,-35,37]},
  {name:'PumpDoor',label:'Pump access',bounds:[-35,16.5,-34,19.5]},
  {name:'AnnexHall',label:'Annex hall',bounds:[-20,16.6,-14,19.4]},
  {name:'NorthThroat',label:'North gate',bounds:[-1.9,-12,1.9,-10]},
  {name:'SouthThroat',label:'South gate',bounds:[-1.9,10,1.9,12.5]},
  {name:'EastThroat',label:'East gate',bounds:[12.5,-1.9,16,1.9]},
  {name:'WestThroat',label:'West gate',bounds:[-16,-1.9,-12.5,1.9]}
];
function siding(...segments:[number,number,number,number][]){
  for(const [x,z,u,v] of segments)walls.push(wall(x,z,u,v,H,'metal'));
}
// The garage ramp lands inside the motor pool spine. The west barracks
// passage bypasses the old partition end. The armory feeds the loading bay.
siding([-18,-34,-14,-34],[-14,-34,-14,-30],[-18,-27,-18,-24],
  [-18,-19,-18,-13],[-23,-24,-18,-24],[-39,-24,-27,-24],
  [-32,-13,-32,-8],[-32,-8,-31,-8],[-27,-13,-27,-8]);
// Hospital transfer and the radio operator's cabin under the aerial.
siding([14,-27,18,-27],[14,-23,18,-23],[25,-13,25,-8],[29,-13,29,-8],
  [37,-34,42,-34],[37,-28,42,-28],[42,-34,42,-33],[42,-29,42,-28]);
// The delivery passage turns west under the depot gantry.
siding([26,8,26,12],[30,8,30,16],[14,12,26,12],[14,12,14,12.5],
  [18,16,23,16],[27,16,30,16],[18,16,18,20],[14,27,18,27]);
// B1 splits beneath the bunker. The west ramp rises into the waterworks.
siding([-3,30,-3,33],[3,30,3,33],[-3,37,3,37],
  [-39,16.5,-34,16.5],[-39,16.5,-39,26],[-39,30,-39,37],
  [-39,37,-35,37],[-35,19.5,-34,19.5],[-35,19.5,-35,33]);
// Continuous retaining walls prevent sideways entry into a slope. The central
// parapets are low enough to shoot over from the upper decks.
for (const lane of lanes) {
  for (const z of [lane.north,lane.south]) {
    for (let x = lane.left; x < lane.right; x++) {
      const y = floorAt(x+0.5,z);
      const base = Math.min(0,y)-0.3;
      walls.push(wall(x,z,x+1,z,Math.max(0,y)+1.42-base,'bunker',base));
    }
  }
}

// Roofed service links with a side exit to the yard and an inside latch.
for(const {x,n,s} of links){
  walls.push(wall(x-1.8,n,x-1.8,s,H,'metal'),
    wall(x+1.8,n,x+1.8,n+.95,H,'metal'),wall(x+1.8,s-.95,x+1.8,s,H,'metal'),
    wall(x+1.8,n+.95,x+1.8,s-.95,.8,'metal',2.8));
  for(const z of [n,s])walls.push(wall(x-1.5,z,x+1.5,z,.8,'metal',2.8));
}

// === Doors (locked, player-only) ============================================
const doors: DoorDef[] = [
  ...links.map(({id,x,n,s,label,side})=>({id,x,z:side>0?s:n,w:3,d:.6,h:2.8,cost:0,label,style:'standard' as const})),
  {id:'b1_gate',x:0,z:30,w:4,d:.6,h:2.8,cost:0,label:'B1 JUNCTION',style:'blast'},
  {id:'pump_gate',x:-34,z:18,w:.6,d:3,h:2.8,cost:0,label:'WATERWORKS',style:'shutter'},
  { id: 'east_gate', x: 14, z: 23, w: 0.6, d: 4, h: 4.2, cost: 0, label: 'EAST SHUTTER', style: 'shutter' },
  { id: 'bunker_door', x: 0, z: 12.5, w: 2.8, d: 0.6, h: 2.8, cost: 1200, label: 'BUNKER', style: 'blast' },
  { id: 'annex_door', x: -20, z: 18, w: 0.6, d: 2.8, h: 2.8, cost: 900, label: 'GENERATOR', style: 'bulkhead' },
];

// === Barricaded windows (zombie entry points through buildings) =============
const barricades: BarricadeDef[] = [
  { id: 'bar_barracks_s1', x: -6.25, z: -12, axis: 'x', width: 3.4, maxHp: 100, label: 'BARRACKS WINDOW' },
  { id: 'bar_barracks_s2', x: 6.25, z: -12, axis: 'x', width: 3.4, maxHp: 100, label: 'BARRACKS WINDOW' },
  { id: 'bar_barracks_w', x: -16, z: -19, axis: 'x', width: 4, maxHp: 100, label: 'WEST WALK' },
  { id: 'bar_armory_s', x: -27, z: 8, axis: 'x', width: 3.4, maxHp: 120, label: 'ARMORY WINDOW' },
  { id: 'bar_armory_n', x: -25, z: -24, axis: 'x', width: 4, maxHp: 120, label: 'MOTOR BAY' },
  { id: 'bar_lab_e', x: 38, z: 0, axis: 'z', width: 3.4, maxHp: 120, label: 'LAB WINDOW' },
  { id: 'bar_lab_n', x: 33.5, z: -8, axis: 'x', width: 3, maxHp: 120, label: 'LAB WINDOW' },
  {id:'bar_north',x:0,z:-30,axis:'x',width:4,maxHp:150,label:'NORTH INTAKE'},
  {id:'bar_west',x:-38,z:0,axis:'z',width:4,maxHp:150,label:'ARMORY GATE'},
  {id:'bar_radio',x:42,z:-31,axis:'z',width:4,maxHp:130,label:'RADIO HATCH'},
  {id:'bar_pump',x:-39,z:28,axis:'z',width:4,maxHp:130,label:'PUMP INTAKE'},
  {id:'bar_dispatch',x:25,z:16,axis:'x',width:4,maxHp:130,label:'DISPATCH'},
  {id:'bar_motor',x:-39,z:-14.5,axis:'z',width:3,maxHp:120,label:'SERVICE BAY'},
  {id:'bar_east_tunnel',x:35,z:35,axis:'z',width:4,maxHp:150,label:'ISOLATION'},
  {id:'bar_garage',x:-40,z:-30.5,axis:'z',width:7,maxHp:180,label:'GARAGE RAMP'},
  {id:'bar_depot',x:40,z:23.5,axis:'z',width:7,maxHp:180,label:'DEPOT RAMP'},
  ...links.map(l=>({id:'bar_'+l.id,x:l.x+1.8,z:(l.n+l.s)/2,axis:'z' as const,
    width:l.s-l.n-1.9,maxHp:110,label:l.label})),
];

// === Zombie spawn points (outside perimeter breaches) =======================
const spawns: SpawnDef[] = [
  { x: 0, z: -44 }, { x: -22, z: -43 }, { x: 22, z: -43 },
  { x: -52, z: 0 }, { x: -51, z: -14 }, { x: -51, z: 14 },
  { x: 52, z: 0 }, { x: 51, z: -14 }, { x: 51, z: 14 },
  { x: 0, z: 44 }, { x: -20, z: 43 }, { x: 20, z: 43 },
];

// === Props ==================================================================
const props: PropDef[] = [
  // Field hospital
  ...[20, 30, 35].flatMap(x => [-17, -31].map(z => ({ type: 'bed' as const, x, z }))),
  { type:'terminal', x:35, z:-20 }, { type:'table', x:26, z:-27 },
  { type:'locker', x:20, z:-24 }, { type:'tank', x:35, z:-28 },
  // Vehicle bays
  { type:'truck', x:-35, z:-20 }, { type:'jeep', x:-29, z:-18, rot:0.35 },
  { type:'truck', x:-23, z:-22, rot:Math.PI/2 }, { type:'crate_stack', x:-21, z:-15 },
  { type:'barrel', x:-31, z:-23 }, { type:'barrel', x:-24, z:-17 },
  { type:'jeep', x:34, z:12 }, { type:'barrel', x:34, z:16 },
  // Courtyard vehicles
  { type: 'truck', x: -7, z: 5, rot: Math.PI / 2 },
  { type: 'jeep', x: 6, z: 7, rot: -0.4 },
  // Courtyard sandbags near doorways
  { type: 'sandbags', x: -8, z: -9 }, { type: 'sandbags', x: 8, z: -9 },
  { type: 'sandbags', x: -8, z: 9 }, { type: 'sandbags', x: 8, z: 9 },
  // Floodlight towers (courtyard corners)
  { type: 'floodlight', x: -11, z: -9 }, { type: 'floodlight', x: 11, z: -9 },
  { type: 'floodlight', x: -11, z: 9 }, { type: 'floodlight', x: 11, z: 9 },
  // Barracks: beds + lockers
  { type: 'bed', x: -10, z: -17 }, { type: 'bed', x: -6, z: -17 }, { type: 'bed', x: -2, z: -17 },
  { type: 'bed', x: 2, z: -17 }, { type: 'bed', x: 6, z: -17 }, { type: 'bed', x: 10, z: -17 },
  { type: 'bed', x: -10, z: -25 }, { type: 'bed', x: -6, z: -25 }, { type: 'bed', x: -2, z: -25 },
  { type: 'bed', x: 2, z: -25 }, { type: 'bed', x: 6, z: -25 }, { type: 'bed', x: 10, z: -25 },
  { type: 'locker', x: -13.4, z: -26 }, { type: 'locker', x: -13.4, z: -24 }, { type: 'locker', x: -13.4, z: -28 },
  { type: 'locker', x: 13.4, z: -14 }, { type: 'locker', x: 13.4, z: -16 },
  // Armory: crates + racks
  { type: 'crate_stack', x: -35, z: -5 }, { type: 'crate_stack', x: -35, z: 5 },
  { type: 'crate', x: -20, z: -6 }, { type: 'crate', x: -22, z: 6 },
  { type: 'crate', x: -24, z: -6 },
  // Lab: tables + tanks + terminals
  { type: 'table', x: 22, z: -4 }, { type: 'table', x: 22, z: 4 }, { type: 'table', x: 30, z: 0 },
  { type: 'tank', x: 34, z: -5 }, { type: 'tank', x: 34, z: 5 }, { type: 'tank', x: 24, z: 5 },
  { type: 'terminal', x: 18, z: -6 }, { type: 'terminal', x: 36, z: 6 },
  // Bunker: crates + generator debris
  { type: 'crate_stack', x: -10, z: 26 }, { type: 'crate_stack', x: 10, z: 26 },
  { type: 'crate', x: -12, z: 16 }, { type: 'crate', x: 12, z: 16 },
  { type: 'sandbags', x: -8, z: 14 }, { type: 'sandbags', x: 8, z: 14 },
  // Annex: crates + debris
  { type: 'crate_stack', x: -30, z: 16 }, { type: 'crate_stack', x: -30, z: 20 },
  { type: 'crate', x: -24, z: 20 },
  // Explosive barrels (red) — shootable
  { type: 'barrel', x: -10, z: -5 }, { type: 'barrel', x: 10, z: 5 }, { type: 'barrel', x: 3, z: 8 },
  { type: 'barrel', x: -25, z: -5 }, { type: 'barrel', x: -25, z: 5 }, { type: 'barrel', x: -33, z: 0 },
  { type: 'barrel', x: 20, z: -5 }, { type: 'barrel', x: 20, z: 5 }, { type: 'barrel', x: 33, z: 2 },
  { type: 'barrel', x: 0, z: 16 }, { type: 'barrel', x: -28, z: 18 },
  // Outside: dead trees + debris
  { type: 'tree', x: -30, z: -52 }, { type: 'tree', x: 20, z: -54 }, { type: 'tree', x: -58, z: -20 },
  { type: 'tree', x: 58, z: 10 }, { type: 'tree', x: 30, z: 52 }, { type: 'tree', x: -25, z: 54 },
  { type: 'debris', x: -43, z: -24 }, { type: 'debris', x: 40, z: 30 }, { type: 'debris', x: -44, z: 25 },
  { type: 'debris', x: 44, z: -25 },
];

// === Lights =================================================================
const lights: LightDef[] = [
  ...passages.filter(p=>!p.name.endsWith('Throat')).map(({bounds:[l,n,r,s],cold})=>({
    x:(l+r)/2,z:(n+s)/2,y:2.96,color:cold?0x97e4df:0xffad61,intensity:19,range:8
  })),
  ...links.map(({x,n,s})=>({x,z:(n+s)/2,y:2.9,color:x<0?0xe9a05d:0xa9c3bc,intensity:34,range:8})),
  { x: 25, y: 3.2, z: -17, color: 0x9ebdb8, intensity: 58, range: 18, flicker: true },
  { x: 29, y: 3.2, z: -29, color: 0xff3b24, intensity: 42, range: 15, flicker: true },
  // Courtyard floodlights (sodium west, neutral clinical east)
  { x: -11, y: 4.6, z: -9, color: 0xd8c08d, intensity: 73, range: 18, flicker: true },
  { x: 11, y: 4.6, z: -9, color: 0xa3bad5, intensity: 82, range: 19, flicker: true },
  { x: -11, y: 4.6, z: 9, color: 0xa8bacb, intensity: 69, range: 18 },
  { x: 11, y: 4.6, z: 9, color: 0xc3bca4, intensity: 60, range: 17 },
  // Barracks room 1 (z -12..-21)
  { x: -6, y: 3.2, z: -16.5, color: 0xc6c6b7, intensity: 56, range: 16, flicker: true },
  // Barracks room 2 (z -21..-30)
  { x: -6, y: 3.2, z: -25.5, color: 0xc6c6b7, intensity: 52, range: 16, flicker: true },
  // Armory: a hard utility work light against the red emergency circuit.
  { x: -22, y: 3.12, z: -4.6, color: 0xb8c4b8, intensity: 46, range: 13, flicker: true },
  { x: -27, y: 3.2, z: -3, color: 0xff3b24, intensity: 66, range: 16, flicker: true },
  // Lab (cold, desaturated fluorescent)
  { x: 24, y: 3.2, z: 0, color: 0x9fbcbb, intensity: 62, range: 17, flicker: true },
  // Bunker (amber pulse)
  { x: -6, y: 3.4, z: 20, color: 0xd79650, intensity: 68, range: 18, flicker:true },
  // Annex (aged amber)
  { x: -27, y: 3.2, z: 18, color: 0xc3b792, intensity: 58, range: 16, flicker: true },
];

// === Stations ===============================================================
const stations: StationDef[] = [
  { type:'wallbuy', id:'motor_m4', x:-38.6, z:-18, rot:Math.PI/2, weapon:'m4', cost:1500 },
  { type:'ammo', id:'hospital_ammo', x:28, z:-33.6, rot:0, cost:500 },
  // Perk machines
  { type: 'perk', x: -9, z: -29.2, rot: 0, id: 'perk_ironblood', perk: 'iron_blood', cost: 2500 },
  { type: 'perk', x: 9, z: -29.2, rot: 0, id: 'perk_overdrive', perk: 'overdrive', cost: 3500 },
  { type: 'perk', x: -24, z: -7.2, rot: 0, id: 'perk_marathon', perk: 'marathon', cost: 2000 },
  { type: 'perk', x: -35, z: 7.2, rot: Math.PI, id: 'perk_rapidhands', perk: 'rapid_hands', cost: 3000 },
  { type: 'perk', x: 24.2, z: -7.2, rot: 0, id: 'perk_deadeye', perk: 'deadeye', cost: 3500 },
  { type: 'perk', x: 30, z: -7.2, rot: 0, id: 'perk_laststand', perk: 'last_stand', cost: 4000 },
  // Reforge station (annex)
  { type: 'reforge', x: -27, z: 21.2, rot: Math.PI, id: 'reforge', cost: 5000 },
  // Mystery weapon crate (armory corner)
  { type: 'crate', x: -36, z: -6.5, rot: 0.3, id: 'mystery' },
  // Wall buys
  { type: 'wallbuy', x: -30, z: -7.7, rot: 0, id: 'wall_mp5', weapon: 'mp5', cost: 750 },
  { type: 'wallbuy', x: -22, z: 7.7, rot: Math.PI, id: 'wall_ak47', weapon: 'ak47', cost: 1750 },
  { type: 'wallbuy', x: 24, z: 7.7, rot: Math.PI, id: 'wall_shotgun', weapon: 'shotgun', cost: 2000 },
  { type: 'wallbuy', x: 33, z: 7.7, rot: Math.PI, id: 'wall_marksman', weapon: 'marksman', cost: 3000 },
  { type: 'wallbuy', x: -27, z: 14.3, rot: 0, id: 'wall_lmg', weapon: 'lmg', cost: 3500 },
  // Ammo packs
  { type: 'ammo', x: 0, z: -12.4, rot: Math.PI, id: 'ammo_barracks', cost: 500 },
  { type: 'ammo', x: -16.4, z: 0, rot: -Math.PI / 2, id: 'ammo_armory', cost: 500 },
  { type: 'ammo', x: 16.4, z: 0, rot: Math.PI / 2, id: 'ammo_lab', cost: 500 },
  { type: 'ammo', x: 0, z: 13, rot: Math.PI, id: 'ammo_bunker', cost: 500 },
];

// === Sector identities ======================================================
// These bounds describe the handcrafted interiors and their architectural kit.
// Hero sectors receive additional structural framing, service detail and light.
export const SECTORS: SectorDef[] = [
  { name:'Quarters', style:'quarters', l:-14, r:14, n:-30, s:-12,
    wall:0xa68c77, trim:0x7d3e2e, light:0xffbb68, structural:0x77766a, floor:'parquet' },
  { name:'Infirmary', style:'infirmary', l:18, r:37, n:-34, s:-13,
    wall:0xbbc0b6, trim:0x397c73, light:0x9bffdf, structural:0x85867b, floor:'porcelain' },
  { name:'Ordnance', style:'armory', l:-38, r:-16, n:-8, s:8,
    wall:0x747a72, trim:0x9c472f, light:0xff5839, structural:0x626760, floor:'tread', hero:true },
  { name:'Virology', style:'laboratory', l:16, r:38, n:-8, s:8,
    wall:0x95a6a2, trim:0x2d6570, light:0x6bf4ff, structural:0x858c84, floor:'porcelain', hero:true },
  { name:'Shelter', style:'bunker', l:-14, r:14, n:12.5, s:30,
    wall:0x848379, trim:0x9b722f, light:0xffb946, structural:0x65665d, floor:'tread', hero:true },
  { name:'Dynamo', style:'generator', l:-34, r:-20, n:14, s:22,
    wall:0x888578, trim:0x507c55, light:0xb6ff79, structural:0x717167, floor:'tread' },
];

// === Structural thresholds ==================================================
// These are the deep portal surrounds in the art kit. Door-bearing thresholds
// use their DoorDef style; these cover open passages and the courtyard gates.
export const THRESHOLDS: ThresholdDef[] = [
  { x: 0, z: -10, width: 2.8, height: 2.8, axis: 'x', style: 'bulkhead' },
  { x: 0, z: 10, width: 2.8, height: 2.8, axis: 'x', style: 'bulkhead' },
  { x: -12.5, z: 0, width: 2.8, height: 2.8, axis: 'z', style: 'bulkhead' },
  { x: 12.5, z: 0, width: 2.8, height: 2.8, axis: 'z', style: 'bulkhead' },
  { x: 0, z: -12, width: 2.8, height: 2.8, axis: 'x', style: 'standard' },
  { x: -16, z: 0, width: 2.8, height: 2.8, axis: 'z', style: 'bulkhead' },
  { x: 16, z: 0, width: 2.8, height: 2.8, axis: 'z', style: 'standard' },
  { x: 0, z: -21, width: 2.8, height: 2.6, axis: 'x', style: 'standard' },
];

// === Landmarks (visual reference points) ====================================
const landmarks = [
  { x: 0, z: 0, type: 'courtyard_center' },
  { x: 40, z: -32, type: 'radio_tower' },
  { x: -40, z: 32, type: 'water_tower' },
];

export function passageAt(x:number,z:number){
  return passages.find(({bounds:[l,n,r,s]})=>x>=l&&x<=r&&z>=n&&z<=s);
}

export function exposedAt(x:number,z:number){
  if(Math.abs(x)<=12.5&&Math.abs(z)<=10)return false;
  if(x>=-39&&x<=-18&&z>=-24&&z<=-13)return false;
  if(z>=33&&z<=37&&Math.abs(x)<=35)return false;
  if(SECTORS.some(({l,r,n,s})=>x>=l&&x<=r&&z>=n&&z<=s))return false;
  if(links.some(l=>Math.abs(x-l.x)<=1.8&&z>=l.n&&z<=l.s))return false;
  return !passageAt(x,z);
}

export const OUTPOST_13: MapData = {
  walls,
  doors,
  barricades,
  spawns,
  props,
  lights,
  stations,
  passages,
  sectors: SECTORS,
  thresholds: THRESHOLDS,
  playerStart: { x: 0, z: 0, yaw: 0 },
  perimeter: { minX: -48, maxX: 48, minZ: -40, maxZ: 40 },
  landmarks,
};
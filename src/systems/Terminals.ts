import { bakeHardware } from './PhysicalProps';
import * as THREE from 'three';
import { floorAt } from '../world/Elevation';

export type TerminalKind = 'breaker' | 'intercom' | 'camera' | 'extinguisher' | 'shutter' | 'machinery';

export interface TerminalDef {
  id: string;
  kind: TerminalKind;
  /** Local coordinates; Game adds the location offset (mercyX for the ward). */
  x: number; z: number;
  label: string;
  /** Room name for breakers (used in prompts and captions). */
  room?: string;
  /** flickerLight indices this breaker controls (filled in by Game). */
  lights?: number[];
  /** Shutter orientation: wall runs along 'x' or 'z'. */
  axis?: 'x' | 'z';
}

export interface TerminalState {
  on: boolean;
  camIndex: number;
  destroyed: boolean;
  cooldown: number;
}

export interface HazardDef {
  id: string;
  x: number; z: number; radius: number;
  label: string; warning: string;
}

/** Environmental terminals per location, in local coordinates. */
export const TERMINAL_PLANS: Record<'outpost' | 'office' | 'ward', TerminalDef[]> = {
  outpost: [
    { id: 'brk_barracks', kind: 'breaker', x: -13, z: -22, label: 'BARRIERS BREAKER', room: 'BARRACKS' },
    { id: 'brk_lab', kind: 'breaker', x: 36, z: -4, label: 'LAB BREAKER', room: 'LABORATORY' },
    { id: 'brk_bunker', kind: 'breaker', x: -13, z: 24, label: 'BUNKER BREAKER', room: 'BUNKER' },
    { id: 'int_courtyard', kind: 'intercom', x: -9, z: 0, label: 'COURTYARD INTERCOM' },
    { id: 'cam_console', kind: 'camera', x: 14, z: 1, label: 'SECURITY CONSOLE' },
    { id: 'ext_gen', kind: 'extinguisher', x: -22, z: 13, label: 'FIRE EXTINGUISHER' },
    { id: 'mach_gen', kind: 'machinery', x: -24, z: 13, label: 'VENTILATION CONTROLS' },
    { id: 'shutter_north', kind: 'shutter', x: -6.25, z: -13, label: 'NORTH SHUTTER', axis: 'x' },
  ],
  office: [
    { id: 'brk_typing', kind: 'breaker', x: -14, z: 8, label: 'TYPING POOL BREAKER', room: 'TYPING POOL' },
    { id: 'brk_accounts', kind: 'breaker', x: 14, z: -8, label: 'ACCOUNTS BREAKER', room: 'ACCOUNTS' },
    { id: 'brk_boardroom', kind: 'breaker', x: 0, z: -14, label: 'BOARDROOM BREAKER', room: 'BOARDROOM' },
    { id: 'int_promenade', kind: 'intercom', x: 0, z: 0, label: 'PROMENADE INTERCOM' },
    { id: 'cam_office', kind: 'camera', x: 12, z: 0, label: 'RECEPTION CAMERA CONSOLE' },
    { id: 'ext_office', kind: 'extinguisher', x: -8, z: 12, label: 'FIRE EXTINGUISHER' },
    { id: 'mach_computing', kind: 'machinery', x: 8, z: 12, label: 'COMPUTING PLANT' },
    { id: 'shutter_side', kind: 'shutter', x: 16, z: 4, label: 'SIDE SHUTTER', axis: 'z' },
  ],
  ward: [
    { id: 'brk_wardc', kind: 'breaker', x: -2, z: 25, label: 'WARD C BREAKER', room: 'WARD C' },
    { id: 'brk_wardb', kind: 'breaker', x: 2, z: -23, label: 'WARD B BREAKER', room: 'WARD B' },
    { id: 'brk_adm', kind: 'breaker', x: -2, z: 37, label: 'ADMISSIONS BREAKER', room: 'ADMISSIONS' },
    { id: 'int_ward', kind: 'intercom', x: 0, z: 8, label: 'WARD INTERCOM' },
    { id: 'cam_ward', kind: 'camera', x: 12, z: 8, label: 'SECURITY CONSOLE' },
    { id: 'ext_ward', kind: 'extinguisher', x: -12, z: 1, label: 'FIRE EXTINGUISHER' },
    { id: 'mach_ward', kind: 'machinery', x: 12, z: -16, label: 'VENTILATION CONTROLS' },
    { id: 'shutter_ward', kind: 'shutter', x: -22, z: 4, label: 'SERVICE SHUTTER', axis: 'z' },
  ],
};

export const HAZARD_PLANS: Record<'outpost' | 'office' | 'ward', HazardDef[]> = {
  outpost: [
    { id: 'hz_wiring', x: -24, z: 16, radius: 2.4, label: 'EXPOSED WIRING', warning: 'EXPOSED WIRING — LIVE CABLES ON THE FLOOR' },
  ],
  office: [
    { id: 'hz_pipe', x: -20, z: 0, radius: 2.2, label: 'LEAKING PIPE', warning: 'WATER DAMAGE — FLOOR IS SLIPPERY HERE' },
  ],
  ward: [
    { id: 'hz_gas', x: -13.5, z: -16, radius: 2.6, label: 'GAS LEAK', warning: 'GAS LEAK — STAY UPWIND' },
  ],
};

const CAMERAS = ['PROMENADE', 'COURTYARD', 'NORTH GATE', 'STORAGE'];

export class Terminals {
  private states = new Map<string, TerminalState>();

  state(id: string): TerminalState {
    let s = this.states.get(id);
    if (!s) { s = { on: false, camIndex: 0, destroyed: false, cooldown: 0 }; this.states.set(id, s); }
    return s;
  }

  reset(): void { this.states.clear(); }

  update(dt: number): void {
    for (const s of this.states.values()) s.cooldown = Math.max(0, s.cooldown - dt);
  }

  snapshot(): Record<string, { on: boolean; camIndex: number; destroyed: boolean }> {
    const out: Record<string, { on: boolean; camIndex: number; destroyed: boolean }> = {};
    for (const [id, s] of this.states) out[id] = { on: s.on, camIndex: s.camIndex, destroyed: s.destroyed };
    return out;
  }

  restore(data: ReturnType<Terminals['snapshot']> | undefined): void {
    if (!data) return;
    for (const [id, s] of Object.entries(data)) {
      const cur = this.state(id);
      cur.on = !!s.on; cur.camIndex = s.camIndex ?? 0; cur.destroyed = !!s.destroyed; cur.cooldown = 0;
    }
  }

  /** Activate a terminal; returns a caption and optional sound cue for Game. */
  activate(def: TerminalDef): { caption: string; cue?: string; effect: string } | null {
    const s = this.state(def.id);
    if (s.destroyed || s.cooldown > 0) return null;
    s.cooldown = 1.2;
    switch (def.kind) {
      case 'breaker': {
        s.on = !s.on;
        return { caption: `${def.room} LIGHTS ${s.on ? 'ON' : 'OFF'}`, cue: 'door_unlock', effect: 'breaker' };
      }
      case 'intercom': {
        return { caption: 'INTERCOM · "…you are not on shift."', cue: 'radio', effect: 'intercom' };
      }
      case 'camera': {
        s.camIndex = (s.camIndex + 1) % CAMERAS.length;
        return { caption: `CAM 0${s.camIndex + 1} · ${CAMERAS[s.camIndex]}`, cue: 'purchase', effect: 'camera' };
      }
      case 'extinguisher': {
        // Game decides whether a fire is actually in range.
        return { caption: '', cue: undefined, effect: 'extinguish' };
      }
      case 'shutter': {
        s.on = !s.on;
        return { caption: `${def.label} ${s.on ? 'CLOSED' : 'OPEN'}`, cue: 'door_unlock', effect: 'shutter' };
      }
      case 'machinery': {
        s.on = !s.on;
        return { caption: `VENTILATION ${s.on ? 'RUNNING' : 'STOPPED'}`, cue: 'machinery', effect: 'machinery' };
      }
    }
  }
}

/** Small wall-mounted panel with a status LED; the shutter gets a sliding door. */
export function buildTerminalMesh(def: TerminalDef, worldX: number): THREE.Group {
  const g = new THREE.Group();
  const y = floorAt(worldX, def.z);
  g.position.set(worldX, y, def.z);
  const steel = new THREE.MeshLambertMaterial({ color: 0x6b7276 });
  const dark = new THREE.MeshLambertMaterial({ color: 0x2c3134 });
  if (def.kind === 'shutter') {
    const w = def.axis === 'x' ? 3 : .18, d = def.axis === 'x' ? .18 : 3;
    const door = new THREE.Mesh(new THREE.BoxGeometry(w, 2.2, d), steel);
    door.position.y = 1.1; door.name = 'shutter-door'; door.castShadow = true;
    g.add(door);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(w + .3, .22, d + .3), dark);
    housing.position.y = 2.3; g.add(housing);
    return g;
  }
  // Freestanding, two-sided stations with a plinth and conduit to the floor.
  function part(w:number,h:number,d:number,x:number,y:number,z:number,material:THREE.Material){
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
    mesh.position.set(x,y,z); g.add(mesh);
  }
  part(.48,.06,.33,0,.03,0,dark);
  part(.15,1,.12,0,.51,0,steel);
  part(.03,.93,.03,-.11,.5,0,dark);
  const stripe=new THREE.MeshLambertMaterial({color:0xc19142});
  part(.16,.06,.13,0,.8,0,stripe);
  if(def.kind!=='extinguisher'){
    for(let i=0;i<4;i++)part(.21,.012,.256,0,1.05+i*.036,0,steel);
    part(.29,.13,.25,0,1.31,0,def.kind==='camera'?new THREE.MeshLambertMaterial({color:0x538477}):steel);
    if(def.kind==='breaker')part(.065,.105,.29,0,1.31,0,stripe);
    part(.47,.025,.135,0,1.54,0,stripe);
  }
  bakeHardware(g);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(.5, .65, .12), steel);
  panel.position.y = 1.25; panel.name = 'panel'; panel.castShadow = true;
  const led = new THREE.Mesh(new THREE.BoxGeometry(.057, .057, .27),
    new THREE.MeshBasicMaterial({ color: def.kind === 'extinguisher' ? 0xff4030 : 0xffb040 }));
  led.position.set(.12, 1.45, 0); led.name = 'led';
  const body = new THREE.Mesh(new THREE.BoxGeometry(.34, .55, .24), dark);
  body.position.y = 1.25;
  if (def.kind === 'extinguisher') {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(.11, .11, .55, 10),
      new THREE.MeshLambertMaterial({ color: 0xc23a28 }));
    tank.position.y = 1.25; tank.name = 'panel';
    const hose = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .4, 6), dark);
    hose.position.set(.14, 1.1, 0); hose.rotation.z = .5;
    part(.14,.045,.07,0,1.56,0,dark);
    part(.15,.135,.225,0,1.26,0,new THREE.MeshLambertMaterial({color:0xcac4a7}));
    g.add(tank, hose, led);
  } else {
    g.add(panel, body, led);
  }
  return g;
}

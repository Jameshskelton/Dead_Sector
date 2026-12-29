import { bakeHardware } from './PhysicalProps';
import * as THREE from 'three';
import { floorAt } from '../world/Elevation';

export type TerminalKind = 'breaker' | 'intercom' | 'camera' | 'extinguisher' | 'shutter' | 'machinery';

export interface TerminalDef {
  id: string;
  kind: TerminalKind;
  /** Local coordinates; Game adds the location offset (mercyX for the ward). */
  x: number; z: number;
  yaw?: number; // local +Z points away from the mounting surface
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

/** Wall panels sit 20 cm off the wall face. Camera positions come from the built monitor bank. */
export const TERMINAL_PLANS: Record<'outpost' | 'office' | 'ward', TerminalDef[]> = {
  outpost: [
    { id: 'brk_barracks', kind: 'breaker', x: -4, z: -20.5, yaw: 0, label: 'BARRACKS BREAKER', room: 'BARRACKS' },
    { id: 'brk_lab', kind: 'breaker', x: 37.5, z: -4, yaw: -Math.PI/2, label: 'LAB BREAKER', room: 'LABORATORY' },
    { id: 'brk_bunker', kind: 'breaker', x: -13.5, z: 22, yaw: Math.PI/2, label: 'BUNKER BREAKER', room: 'BUNKER' },
    { id: 'int_courtyard', kind: 'intercom', x: -12, z: -5, yaw: Math.PI/2, label: 'COURTYARD INTERCOM' },
    { id: 'cam_console', kind: 'camera', x: 0, z: 0, label: 'SECURITY CONSOLE' },
    { id: 'ext_gen', kind: 'extinguisher', x: -20.5, z: 15.5, yaw: -Math.PI/2, label: 'FIRE EXTINGUISHER' },
    { id: 'mach_gen', kind: 'machinery', x: -22, z: 21.5, yaw: Math.PI, label: 'VENTILATION CONTROLS' },
    { id: 'shutter_north', kind: 'shutter', x: -6.25, z: -12.55, yaw: Math.PI, label: 'NORTH SHUTTER', axis: 'x' },
  ],
  office: [
    { id: 'brk_typing', kind: 'breaker', x: -16, z: -5.335, yaw: Math.PI, label: 'TYPING POOL BREAKER', room: 'TYPING POOL' },
    { id: 'brk_accounts', kind: 'breaker', x: -16, z: 5.335, yaw: 0, label: 'ACCOUNTS BREAKER', room: 'ACCOUNTS' },
    { id: 'brk_boardroom', kind: 'breaker', x: 4, z: 5.335, yaw: 0, label: 'BOARDROOM BREAKER', room: 'BOARDROOM' },
    { id: 'int_promenade', kind: 'intercom', x: 2.05, z: -4.665, yaw: 0, label: 'PROMENADE INTERCOM' },
    { id: 'cam_office', kind: 'camera', x: 0, z: 0, label: 'RECEPTION CAMERA CONSOLE' },
    { id: 'ext_office', kind: 'extinguisher', x: -16, z: 4.665, yaw: Math.PI, label: 'FIRE EXTINGUISHER' },
    { id: 'mach_computing', kind: 'machinery', x: 16, z: -5.335, yaw: Math.PI, label: 'COMPUTING PLANT' },
    { id: 'shutter_side', kind: 'shutter', x: 8.18, z: 5, yaw: 0, label: 'SIDE SHUTTER', axis: 'x' },
  ],
  ward: [
    { id: 'brk_wardc', kind: 'breaker', x: -8, z: 11.49, yaw: 0, label: 'WARD C BREAKER', room: 'WARD C' },
    { id: 'brk_wardb', kind: 'breaker', x: 8, z: -19.49, yaw: Math.PI, label: 'SURGERY BREAKER', room: 'SURGERY' },
    { id: 'brk_adm', kind: 'breaker', x: -5, z: 39.59, yaw: Math.PI, label: 'ADMISSIONS BREAKER', room: 'ADMISSIONS' },
    { id: 'int_ward', kind: 'intercom', x: -8, z: 4.51, yaw: Math.PI, label: 'WARD INTERCOM' },
    { id: 'cam_ward', kind: 'camera', x: 0, z: 0, label: 'SECURITY CONSOLE' },
    { id: 'ext_ward', kind: 'extinguisher', x: -12.64, z: 8, yaw: Math.PI/2, label: 'FIRE EXTINGUISHER' },
    { id: 'mach_ward', kind: 'machinery', x: 12.64, z: -16, yaw: -Math.PI/2, label: 'VENTILATION CONTROLS' },
    { id: 'shutter_ward', kind: 'shutter', x: -11.42, z: 4.85, yaw: 0, label: 'SERVICE SHUTTER', axis: 'x' },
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
    for(const side of [-1,1]){
      const rail=new THREE.Mesh(new THREE.BoxGeometry(.09,2.25,.18),dark);
      rail.position.set(side*(w/2-.045),1.125,0);g.add(rail);
    }
    bakeHardware(g);
    return g;
  }
  // The backplate extends into the wall trim. All hardware faces local +Z.
  g.rotation.y=def.yaw??0;
  const ivory=new THREE.MeshLambertMaterial({color:0xd1c9a9});
  const accent=new THREE.MeshLambertMaterial({color:def.kind==='extinguisher'?0xaa3024:
    def.kind==='intercom'?0x60796d:0xbb873b});
  function part(w:number,h:number,d:number,x:number,y:number,z:number,material:THREE.Material){
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
    mesh.position.set(x,y,z); g.add(mesh);
  }
  part(.37,.63,.18,0,1.29,-.135,dark);
  part(.34,.59,.05,0,1.29,-.035,steel);
  part(.34,.052,.024,0,1.55,-.005,accent);
  if(def.kind==='extinguisher'){
    const tank=new THREE.Mesh(new THREE.CylinderGeometry(.112,.112,.53,12),accent);
    tank.position.set(0,1.16,.105);g.add(tank);
    part(.16,.13,.036,0,1.17,.204,ivory);
    part(.16,.035,.065,0,1.48,.105,dark);
    part(.05,.08,.05,0,1.445,.105,steel);
    part(.031,.4,.038,.14,1.24,.1,dark);
    part(.031,.044,.152,.14,1.44,.052,dark);
  }else{
    part(.043,.96,.047,0,.5,-.18,steel);
    if(def.kind==='intercom'){
      for(let i=0;i<7;i++)part(.22,.015,.024,0,1.32+i*.026,0,dark);
      part(.17,.085,.05,0,1.15,.015,ivory);
      part(.117,.056,.032,0,1.15,.05,accent);
    }else if(def.kind==='machinery'){
      for(let i=0;i<8;i++)part(.265,.02,.04,0,1.072+i*.035,0,dark);
      part(.19,.089,.036,0,1.417,.005,ivory);
      part(.12,.016,.038,0,1.42,.017,dark);
    }else{
      part(.19,.35,.03,0,1.28,.006,dark);
      for(const x of [-.066,.066])part(.022,.15,.07,x,1.3,.04,steel);
      part(.186,.055,.055,0,1.245,.088,accent);
      part(.108,.034,.027,0,1.45,.017,ivory);
    }
    const led=new THREE.Mesh(new THREE.BoxGeometry(.04,.032,.032),new THREE.MeshBasicMaterial({color:0xffb040}));
    led.position.set(.127,1.55,.018);led.name='led';g.add(led);
  }
  bakeHardware(g);
  return g;
}

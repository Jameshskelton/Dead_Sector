import { OUTPOST_13 } from '../world/MapData';
import { lanes, sectorAt } from '../world/Elevation';
import { generator, hospital, type PowerGrid } from '../systems/PowerGrid';

export class FieldMap {
  private canvas = document.querySelector<HTMLCanvasElement>('#field-map')!;
  private readout = document.getElementById('grid-status')!;
  private previous = '';

  update(x:number, z:number, yaw:number, power:PowerGrid, held:boolean, locked:(id:string)=>boolean, target?:{x:number;z:number}) {
    const objective = power.online ? 'ONLINE  /  TRIP W' + power.tripWave :
      power.commissioned ? 'TRIPPED  /  RESET AT MED OR ANNEX' : 'OFFLINE  /  START AT ANNEX';
    const label = sectorAt(x,z).toUpperCase()+'    [M] MAP\n'+objective;
    if (label !== this.previous) {
      this.readout.textContent = this.previous = label;
      this.readout.classList.toggle('online',power.online);
    }
    this.canvas.hidden = !held;
    if (!held) return;
    const c = this.canvas.getContext('2d')!;
    c.setTransform(10,0,0,10,520,450);
    c.fillStyle = '#0b151df5';
    c.fillRect(-52,-45,104,90);
    c.fillStyle = '#20323c';
    for (let i=-40;i<=40;i+=10) {
      c.fillRect(-48,i,96,0.08);
      c.fillRect(i,-40,0.08,80);
    }
    for (const l of lanes) {
      c.fillStyle = l.height > 0 ? '#404436' : '#183d47';
      c.fillRect(l.left,l.north,l.right-l.left,l.south-l.north);
    }
    c.fillStyle = '#8397a1';
    for (const w of OUTPOST_13.walls) {
      if ((w.y ?? 0)>=2 || (w.breach && !locked(w.breach))) continue;
      c.fillStyle=w.breach ? '#ffbc49' : '#8397a1';
      c.fillRect(w.x-w.w/2,w.z-w.d/2,w.w,w.d);
    }
    c.fillStyle = '#ff6d50';
    for (const d of OUTPOST_13.doors) if (locked(d.id))
      c.fillRect(d.x-d.w/2,d.z-d.d/2,d.w,d.d);
    c.fillStyle = '#e5eef1';
    c.font = 'bold 1.75px monospace';
    c.textAlign = 'center';
    for (const [title,dx,dz] of [
      ['MOTOR POOL',-28,-18],['GARAGE ROOF',-29,-30],['HOSPITAL',27,-25],
      ['BARRACKS',0,-25],['ARMORY',-27,1],['LAB',27,1],['COURTYARD',0,-5],
      ['BUNKER',0,24],['ANNEX',-27,20],['HELIPAD',29,24],
      ['WEST TUNNEL',-19,35.6],['RESEARCH B1',19,35.6],
    ] as const) c.fillText(title,dx,dz);
    c.fillStyle = '#ffbf65';
    c.fillText('N  ↑',0,-42);
    c.fillText('AMBER  /  BREAKER     +  /  TRIAGE     RED  /  LOCKED',0,43);
    c.fillRect(generator.x-0.8,generator.z-0.8,1.6,1.6);
    c.fillStyle = '#8fffe1';
    c.fillText('+',hospital.x,hospital.z);
    if (target) {
      c.strokeStyle='#65ffcd';
      c.lineWidth=0.45;
      c.beginPath();
      c.arc(target.x,target.z,1.6,0,Math.PI*2);
      c.stroke();
    }
    c.translate(x,z);
    c.rotate(-yaw);
    c.beginPath();
    c.moveTo(0,-2);
    c.lineTo(1.3,1.3);
    c.lineTo(0,0.8);
    c.lineTo(-1.3,1.3);
    c.closePath();
    c.fill();
  }
}

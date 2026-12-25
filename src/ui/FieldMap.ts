import {office,officeLabel,suites} from '../world/OfficeData';
import solids from '../world/CourtSolids.json';
import type {PowerUpManager} from '../systems/PowerUps';
import { links, OUTPOST_13,type StationDef } from '../world/MapData';
import { lanes, sectorAt } from '../world/Elevation';
import { generator, hospital, type PowerGrid } from '../systems/PowerGrid';

export class FieldMap {
  private canvas = document.querySelector<HTMLCanvasElement>('#field-map')!;
  private readout = document.getElementById('grid-status')!;
  private previous = '';

  update(x:number, z:number, yaw:number, power:PowerGrid, held:boolean, locked:(id:string)=>boolean, target?:{x:number;z:number},stations:StationDef[]=[],pickups:PowerUpManager['pickups']=[],cases:{x:number;z:number;items:unknown[]}[]=[],indoors=false) {
    const objective = power.online ? 'ONLINE  /  TRIP W' + power.tripWave :
      power.commissioned ? 'TRIPPED  /  RESET AT MED OR ANNEX' : 'OFFLINE  /  START AT ANNEX';
    const label = indoors?officeLabel(x,z).toUpperCase()+'    [M] FLOOR PLAN\nORBIT SYSTEMS  /  1966':sectorAt(x,z).toUpperCase()+'    [M] MAP\n'+objective;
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
    if(indoors){
      c.setTransform(15,0,0,15,520,450);
      c.font='bold 1.15px monospace';
      c.textAlign='center';
      c.fillStyle='#ffe7bc';
      for(const [i,name] of suites.entries())c.fillText(name.toUpperCase(),i%3*20-20,i<3?-11:11);
      c.fillText('N ↑   /   ORBIT SYSTEMS     •     W WEAPON     + AMMO     ◆ SUPPLY',0,-22);
      c.fillStyle='#ff7929';
      c.fillText('ORANGE   /   BREAKABLE GLASS',0,22);
      for(const w of office.walls){
        if(w.y||w.breach&&!locked(w.breach))continue;
        c.fillStyle=w.breach?'#ff7929':'#ffe7bc';
        c.fillRect(w.x-w.w/2,w.z-w.d/2,w.w,Math.max(.28,w.d));
      }
    }else{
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
    c.font='bold 1.55px monospace';
    c.fillStyle='#d5dedc';
    c.fillText('! / ALARM    W / WEAPON RACK    ◆ / POWER-UP'+(cases.some(c=>c.items.length)?'      S  /  SUPPLIES':''),0,-39);
    }
    const pin=(px:number,pz:number,symbol:string,color:string)=>{
      c.fillStyle='#0b151d';
      c.fillRect(px-.91,pz-.91,1.82,1.82);
      c.fillStyle=color;
      c.fillText(symbol,px,pz+.53);
    };
    if(indoors)for(const st of stations){
      if(st.type!=='wallbuy')pin(st.x,st.z,st.type==='ammo'?'+':'◆','#ff935c');
    }
    if(!indoors)for(const l of links)pin(l.x-1.21,(l.n+l.s)/2,'!',power.online?'#7affe2':'#ff845f');
    for(const st of stations)if(st.type==='wallbuy')pin(st.x,st.z,'W','#ffd47c');
    for(const c of cases)if(c.items.length)pin(c.x,c.z,'S','#9fffea');
    for(const pu of pickups)pin(pu.pos.x,pu.pos.z,'◆','#80ffd4');
    if (target) {
      c.strokeStyle='#65ffcd';
      c.lineWidth=0.45;
      c.beginPath();
      c.arc(target.x,target.z,1.6,0,Math.PI*2);
      c.stroke();
    }
    c.fillStyle='#776858';
    if(!indoors)for(const b of solids)if(b.minY<1.8)c.fillRect(b.minX,b.minZ,b.maxX-b.minX,b.maxZ-b.minZ);
    c.fillStyle='#8fffe1';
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

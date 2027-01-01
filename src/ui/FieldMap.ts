import {PERKS} from '../entities/Perks';
import {serviceGates,lifts,purge,sprinkler,mercy,wings,mercyArea,mercyPower,mercyMed,levels,landings,rises} from '../world/MercyData';
import {mercyX} from '../world/Elevation';
import {office,officeLabel,suites} from '../world/OfficeData';
import solids from '../world/CourtSolids.json';
import type {PowerUpManager} from '../systems/PowerUps';
import { exposedAt, passageAt, passages, links, OUTPOST_13,type StationDef } from '../world/MapData';
import { lanes, sectorAt } from '../world/Elevation';
import { generator, hospital, type PowerGrid } from '../systems/PowerGrid';

export class FieldMap {
  private canvas = document.querySelector<HTMLCanvasElement>('#field-map')!;
  private readout = document.getElementById('grid-status')!;
  private previous = '';

  update(x:number, z:number, yaw:number, power:PowerGrid, held:boolean, locked:(id:string)=>boolean, target?:{x:number;z:number},stations:StationDef[]=[],pickups:PowerUpManager['pickups']=[],cases:{x:number;z:number;items:unknown[];pried?:boolean}[]=[],indoors=false,ward=false,cache?:{x:number;z:number},distress?:{x:number;z:number}) {
    const objective = power.online ? 'ONLINE  /  TRIP W' + power.tripWave :
      power.commissioned ? 'TRIPPED  /  RESET AT MED OR ANNEX' : 'OFFLINE  /  START AT ANNEX';
    const label = ward?mercyArea(z,x)+'    [M] ROUTES\n'+(power.online?objective:power.commissioned?'RESET AT WARD C OR INTAKE':'POWER AT INTAKE'):indoors?officeLabel(x,z).toUpperCase()+'    [M] FLOOR PLAN\nORBIT SYSTEMS  /  1966':(exposedAt(x,z)?'EXPOSED / ':'')+(passageAt(x,z)?.label??sectorAt(x,z)).toUpperCase()+'    [M] MAP\n'+objective;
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
    if(ward){
      c.setTransform(8.6,0,0,8.6,520-mercyX*8.6,450+6*8.6);
      c.textAlign='center';
      c.font='bold 1.6px monospace';
      c.fillStyle='#347581';
      for(const rise of rises)for(const offset of [-19.5,0,19.5])
        c.fillRect(mercyX+offset-2.5,rise-4,5,8);
      c.fillStyle='#a6bebd';
      for(const w of mercy.walls)c.fillRect(w.x-w.w/2,w.z-w.d/2,w.w,w.d);
      for(const wing of wings){
        const {x,z,side,id,name}=wing;
        c.fillStyle='#264445';c.fillRect(x-3.72,z-7.6,7.44,15.2);
        c.fillStyle=locked(id)?'#eea858':'#80ffdc';
        c.fillRect(mercyX+side*26-.32,z-6.42,.64,2.84);
        c.save();c.translate(x,z);c.rotate(-Math.PI/2);
        c.fillStyle='#d9e6cb';c.fillText(name,0,.48);c.restore();
      }
      for(const [i,name] of levels.entries()){
        c.fillStyle='#eceddf';
        c.fillText(name,mercyX-44,landings[i]);
      }
      c.fillText('N ↑   SAINT MERCY',mercyX-41,-48);
      c.fillText('S / SUPPLIES    P / PRY',mercyX,-48);
      c.fillText('STAIR / RAMP / STAIR',mercyX+45,-4);
      c.fillText('AMBER / BOARDS',mercyX+45,19);
      c.fillStyle='#ffc479';
      c.fillText('PWR',mercyPower.x,mercyPower.z);
      c.fillStyle='#8fffe1';
      c.fillText('MED',mercyMed.x,mercyMed.z);
      c.fillText('FAN',purge.x,purge.z);
      c.fillText('VALVE',sprinkler.x,sprinkler.z);
      for(const p of lifts)c.fillText('LIFT',p.x,p.z);
      c.fillStyle='#ff8153';
      for(const g of serviceGates)if(locked(g.id))c.fillText(g.id==='ward_lock'?'LOCK':g.id==='ward_fire'?'FIRE':'WEAK',g.x,g.z);
    }else if(indoors){
      c.setTransform(15,0,0,15,520,450);
      c.font='bold 1.15px monospace';
      c.textAlign='center';
      c.fillStyle='#ffe7bc';
      for(const [i,name] of suites.entries())c.fillText(name.toUpperCase(),i%3*20-20,i<3?-11:11);
      c.fillText('N ↑   /   ORBIT SYSTEMS     •     W WEAPON     ? MYSTERY     A AMMO     V PERK     R REFORGE',0,-22);
      c.fillStyle='#ff7929';
      c.fillText('ORANGE   /   BREAKABLE GLASS',0,22);
      for(const w of office.walls){
        if(w.y||w.breach&&!locked(w.breach))continue;
        c.fillStyle=w.breach?'#ff7929':'#ffe7bc';
        c.fillRect(w.x-w.w/2,w.z-w.d/2,w.w,Math.max(.28,w.d));
      }
    }else{
    c.fillStyle='#355559';
    for(const {bounds:[l,n,r,s]} of passages)c.fillRect(l,n,r-l,s-n);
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
    c.fillStyle='#e8a35b';
    for(const b of OUTPOST_13.barricades)if(locked(b.id)){
      const w=b.axis==='x'?b.width:.6,d=b.axis==='z'?b.width:.6;
      c.fillRect(b.x-w/2,b.z-d/2,w,d);
    }
    c.fillStyle = '#ff6d50';
    for (const d of OUTPOST_13.doors) if (locked(d.id))
      c.fillRect(d.x-d.w/2,d.z-d.d/2,d.w,d.d);
    c.fillStyle = '#e5eef1';
    c.font = 'bold 1.75px monospace';
    c.textAlign = 'center';
    for (const [title,dx,dz] of [
      ['RADIO',40,-31],['PUMPS',-38,24],['B1',0,34],['DISPATCH',22,14],['MOTOR POOL',-28,-18],['GARAGE ROOF',-29,-30],['HOSPITAL',27,-25],
      ['BARRACKS',0,-25],['ARMORY',-27,1],['LAB',27,1],['COURTYARD',0,-5],
      ['BUNKER',0,24],['ANNEX',-27,20],['HELIPAD',29,24],
      ['WEST TUNNEL',-19,35.6],['RESEARCH B1',19,35.6],
    ] as const) c.fillText(title,dx,dz);
    c.fillStyle = '#ffbf65';
    c.fillText('N  ↑',0,-42);
    c.fillText('AMBER  /  BOARDS     +  /  TRIAGE     RED  /  LOCKED',0,43);
    c.fillText('PWR',generator.x,generator.z+2.4);
    c.fillRect(generator.x-0.8,generator.z-0.8,1.6,1.6);
    c.fillStyle = '#8fffe1';
    c.fillText('+',hospital.x,hospital.z);
    c.font='bold 1.55px monospace';
    c.fillStyle='#d5dedc';
    c.fillText('! / ALARM    W / WEAPON RACK    ◆ / POWER-UP'+(cases.some(c=>c.items.length||c.pried===false)?'    S / SUPPLIES    P / PRY':''),0,-39);
    }
    const pin=(px:number,pz:number,symbol:string,color:string)=>{
      c.fillStyle='#0b151d';
      c.fillRect(px-.91,pz-.91,1.82,1.82);
      c.fillStyle=color;
      c.fillText(symbol,px,pz+.53);
    };
    c.fillStyle='#ffd47c';
    if(!indoors)c.fillText('A / AMMO   ? / MYSTERY   V / PERK   R / REFORGE',ward?mercyX+31:0,ward?-48:40);
    for(const st of stations){
      if(st.type==='reforge'){pin(st.x,st.z,'R','#ffb366');continue;}
      if(st.type==='perk'){pin(st.x,st.z,'V',PERKS[st.perk!].color);continue;}
      if(st.type==='crate'){pin(st.x,st.z,'?','#fffef2');continue;}
      if(st.type==='ammo'){pin(st.x,st.z,'A','#ffd47c');continue;}
      if(!indoors&&!ward)continue;
      if(st.type!=='wallbuy')pin(st.x,st.z,'◆','#ff935c');
    }
    if(!indoors&&!ward)for(const l of links)pin(l.x-1.21,(l.n+l.s)/2,'!',power.online?'#7affe2':'#ff845f');
    for(const st of stations)if(st.type==='wallbuy')pin(st.x,st.z,'W','#ffd47c');
    for(const c of cases){
      if(c===cache||c===distress)continue;
      if(c.items.length)pin(c.x,c.z,'S','#9fffea');
      else if(c.pried===false)pin(c.x,c.z,'P','#ffcd76');
    }
    if(distress)pin(distress.x,distress.z,'?','#ff9064');
    if(cache)pin(cache.x,cache.z,'A','#ffe589');
    for(const pu of pickups)pin(pu.pos.x,pu.pos.z,'◆','#80ffd4');
    if (target) {
      c.strokeStyle='#65ffcd';
      c.lineWidth=0.45;
      c.beginPath();
      c.arc(target.x,target.z,1.6,0,Math.PI*2);
      c.stroke();
    }
    c.fillStyle='#776858';
    if(!indoors&&!ward)for(const b of solids)if(b.minY<1.8)c.fillRect(b.minX,b.minZ,b.maxX-b.minX,b.maxZ-b.minZ);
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

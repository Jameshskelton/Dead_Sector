// Visual and audio timelines for Anomaly encounters. All temporary props
// are pooled once and restored (hidden) when an encounter ends, so the
// environment is left exactly as it was. Purely presentational: no
// collision, no spawning, no progression effects.

import * as T from 'three';
import type {AnomalyDef} from './Anomalies';
import {buildCorpse} from '../entities/Corpse';
import {floorAt} from '../world/Elevation';

export interface AnomalyHost {
  play(cue: string, pos?: T.Vector3, opts?: { volume?: number; blocked?: boolean; ambient?: boolean }): void;
  caption(text: string, priority?: number): void;
  clearSegment(x: number, y: number, z: number, dx: number, dy: number, dz: number): boolean;
  camera(): { x: number; y: number; z: number; yaw: number };
  player(): { x: number; z: number; health: number; yaw: number };
  stats(): { kills: number; wave: number; weapon: string; deaths: number; lastDeathAt: number };
  lockedDoor(): { x: number; z: number; y: number; mesh?: T.Object3D } | undefined;
  reducedMotion(): boolean;
  reducedFlashes(): boolean;
}

const dark = new T.MeshLambertMaterial({ color: 0x14161a });
const silhouetteMat = new T.MeshBasicMaterial({ color: 0x0a0c0e });
const bone = new T.MeshLambertMaterial({ color: 0x8a8578 });
const steelMat = new T.MeshLambertMaterial({ color: 0x5a605f });

const coneMat = new T.MeshBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: 0.13, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
const smokeMat = new T.MeshBasicMaterial({ color: 0xcccccc, transparent: true, opacity: 0.25, depthWrite: false });

// Repaint the same texture, including the live ECG, without allocating GPU
// resources for each pulse. Each display owns one canvas and material.
function repaint(material:T.MeshBasicMaterial,w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void){
  if(typeof document==='undefined')return;
  if(!material.map){
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    material.map=new T.CanvasTexture(canvas);
    material.map.colorSpace=T.SRGBColorSpace;
    material.color.setHex(0xffffff);
    material.needsUpdate=true;
  }
  const canvas=material.map.image as HTMLCanvasElement;
  const ctx=canvas.getContext('2d');
  if(ctx){
    ctx.save();
    ctx.scale(canvas.width/w,canvas.height/h);
    draw(ctx);
    ctx.restore();
  }
  material.map.needsUpdate=true;
}

function silhouette():T.Group {
  const g=new T.Group();
  const limb=(x:number,y:number,w:number,h:number,angle=0)=>{
    const mesh=new T.Mesh(new T.SphereGeometry(1,8,6),silhouetteMat);
    mesh.position.set(x,y,0);mesh.scale.set(w,h,w*.88);mesh.rotation.z=angle;g.add(mesh);
  };
  limb(0,1.12,.22,.43,.08);
  limb(0,1.42,.29,.11,.08);
  limb(.045,1.59,.112,.18,-.23);
  for(const side of [-1,1]){
    limb(side*.26,1.09,.073,.41,.08*side);
    limb(side*.11,.45,.094,.47,.042*side);
  }
  return g;
}

function chairProp(): T.Group {
  const g = new T.Group();
  const seat = new T.Mesh(new T.BoxGeometry(0.62, 0.08, 0.6), bone);
  seat.position.y = 0.48;
  const back = new T.Mesh(new T.BoxGeometry(0.62, 0.7, 0.07), bone);
  back.position.set(0, 0.85, 0.28);
  const post = new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 0.45, 8), steelMat);
  post.position.y = 0.24;
  const base = new T.Mesh(new T.CylinderGeometry(0.3, 0.32, 0.05, 10), steelMat);
  base.position.y = 0.03;
  g.add(seat, back, post, base);
  return g;
}

function wheelchairProp(): T.Group {
  const g = new T.Group();
  const seat = new T.Mesh(new T.BoxGeometry(0.55, 0.06, 0.5), steelMat);
  seat.position.y = 0.5;
  const back = new T.Mesh(new T.BoxGeometry(0.55, 0.55, 0.06), dark);
  back.position.set(0, 0.8, 0.25);
  for (const s of [-1, 1]) {
    const wheel = new T.Mesh(new T.TorusGeometry(0.3, 0.035, 6, 14), steelMat);
    wheel.position.set(s * 0.3, 0.3, 0);
    wheel.rotation.y=Math.PI/2;
    const hub=new T.Mesh(new T.CylinderGeometry(.045,.045,.09,8),steelMat);
    hub.rotation.z=Math.PI/2;hub.position.copy(wheel.position);g.add(hub);
    for(let i=0;i<5;i++){
      const spoke=new T.Mesh(new T.BoxGeometry(.012,.57,.012),steelMat);
      spoke.rotation.x=i*Math.PI/5;spoke.position.copy(wheel.position);g.add(spoke);
    }
    g.add(wheel);
  }
  const foot = new T.Mesh(new T.BoxGeometry(0.5, 0.04, 0.22), dark);
  foot.position.set(0, 0.12, -0.36);
  g.add(seat, back, foot);
  return g;
}

export type AnomalyPhase = 'active' | 'done' | 'cancelled';

export class AnomalyEffects extends T.Group {
  private def: AnomalyDef | undefined;
  private t = 0;
  private fired = new Set<number>();
  private shaking?:T.Object3D;
  private rotor=new T.Group();
  private answered = false;
  private cueTimer = 0;
  private traceTimer = 0;

  // Pooled props (created once, hidden between encounters).
  private silhouettes: T.Group[] = [];
  private corpses: T.Group[] = [];
  private wheelchair = wheelchairProp();
  private chair = chairProp();
  private heli = new T.Group();
  private heliLight = new T.SpotLight(0xfff2c8, 0, 60, 0.32, 0.5, 1.2);
  private cone = new T.Mesh(new T.ConeGeometry(1.1, 4.2, 16, 1, true), coneMat);
  private screen = new T.Mesh(new T.PlaneGeometry(1.7, 1.05), new T.MeshBasicMaterial({ color: 0x000000 }));
  private monitor = new T.Group();
  private monitorScreen: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>;
  private clockFace = new T.Mesh(new T.CircleGeometry(0.55, 24), new T.MeshBasicMaterial({ color: 0x111111 }));
  private ember = new T.Mesh(new T.SphereGeometry(0.035, 8, 6), new T.MeshBasicMaterial({ color: 0xff5711 }));
  private emberLight = new T.PointLight(0xff5711, 0, 3);
  private pack = new T.Group();
  private note = new T.Mesh(new T.PlaneGeometry(0.34, 0.24), new T.MeshBasicMaterial({ color: 0xe6e0cc }));
  private smokePuff = new T.Mesh(new T.SphereGeometry(0.14, 8, 6), smokeMat);
  private liftSign = new T.Mesh(new T.PlaneGeometry(1.6, 0.5), new T.MeshBasicMaterial({ color: 0x111111 }));
  private dragTrail: T.InstancedMesh;

  constructor() {
    super();
    for (let i = 0; i < 6; i++) { const s = silhouette(); s.visible = false; this.silhouettes.push(s); this.add(s); }
    for (let i = 0; i < 5; i++) {
      const body = buildCorpse('shambler', 11 + i);
      body.root.visible = false;
      this.corpses.push(body.root);
      this.add(body.root);
    }
    // Helicopter: fuselage, tail, rotor, skid — a distant shape, not a model.
    const fus = new T.Mesh(new T.CapsuleGeometry(1.1, 2.6, 4, 10), dark);
    fus.rotation.x = Math.PI / 2;
    const tail = new T.Mesh(new T.BoxGeometry(0.35, 0.35, 3.6), dark);
    tail.position.set(0, 0.3, 3.6);
    const rotor = new T.Mesh(new T.BoxGeometry(9, 0.06, 0.28), dark);
    rotor.position.y = 1.35;
    const cross=rotor.clone();cross.rotation.y=Math.PI/2;
    this.rotor.add(rotor,cross);
    this.heli.add(fus,tail,this.rotor);
    const canopy=new T.Mesh(new T.SphereGeometry(.92,10,7),new T.MeshLambertMaterial({color:0x263740,emissive:0x0b161b}));
    canopy.position.set(0,.15,-1.56);
    const fin=new T.Mesh(new T.BoxGeometry(.18,1.65,.68),dark);
    fin.position.set(0,.91,5.12);fin.rotation.x=.31;
    this.heli.add(canopy,fin);
    for(const side of [-1,1]){
      const skid=new T.Mesh(new T.BoxGeometry(.12,.12,3.9),steelMat);
      skid.position.set(side*.98,-1.38,0);this.heli.add(skid);
      for(const z of [-1,1]){
        const brace=new T.Mesh(new T.BoxGeometry(.1,.88,.11),steelMat);
        brace.rotation.z=side*.38;brace.position.set(side*.83,-1,z);this.heli.add(brace);
      }
      const marker=new T.Mesh(new T.SphereGeometry(.085,6,4),new T.MeshBasicMaterial({color:side<0?0xdc4c36:0x6ba989}));
      marker.position.set(side*1.1,.12,0);this.heli.add(marker);
    }
    this.heli.add(this.heliLight);
    this.heliLight.position.set(0, -0.8, -1.2);
    this.heliLight.target.position.set(0, -12, -1.2);
    this.heli.add(this.heliLight.target);
    this.heli.visible = false;
    this.add(this.heli);
    this.cone.visible = false;
    this.add(this.cone);
    this.screen.visible = false;
    this.add(this.screen);
    const monBody = new T.Mesh(new T.BoxGeometry(0.62, 0.5, 0.24), dark);
    this.monitorScreen = new T.Mesh(new T.PlaneGeometry(0.52, 0.4), new T.MeshBasicMaterial({ color: 0x061a12 }));
    this.monitorScreen.position.z = 0.13;
    this.monitor.add(monBody, this.monitorScreen);
    this.monitor.visible = false;
    this.add(this.monitor);
    this.clockFace.visible = false;
    this.add(this.clockFace);
    this.ember.visible = false;
    this.add(this.ember);
    this.emberLight.visible = false;
    this.add(this.emberLight);
    const packBox = new T.Mesh(new T.BoxGeometry(0.55, 0.38, 0.22), bone);
    const strap = new T.Mesh(new T.BoxGeometry(0.56, 0.1, 0.23), dark);
    this.pack.add(packBox, strap);
    this.pack.visible = false;
    this.add(this.pack);
    this.note.visible = false;
    this.note.rotation.x = -Math.PI / 2;
    this.add(this.note);
    this.smokePuff.visible = false;
    this.add(this.smokePuff);
    this.liftSign.visible = false;
    this.add(this.liftSign);
    this.dragTrail = new T.InstancedMesh(new T.PlaneGeometry(0.09, 0.32),
      new T.MeshBasicMaterial({ color: 0x2a1810, transparent: true, opacity: 0.8, depthWrite: false }), 20);
    this.dragTrail.count = 0;
    this.dragTrail.frustumCulled = false;
    this.add(this.dragTrail);
    this.wheelchair.visible = false;
    this.chair.visible = false;
    this.add(this.wheelchair, this.chair);
  }

  get active(): AnomalyDef | undefined { return this.def; }
  get answeredTelephone(): boolean { return this.answered; }

  private hideAll(): void {
    for (const s of this.silhouettes) s.visible = false;
    for (const c of this.corpses) c.visible = false;
    this.heli.visible = this.cone.visible = this.screen.visible = this.monitor.visible =
      this.clockFace.visible = this.ember.visible = this.emberLight.visible =
      this.pack.visible = this.note.visible = this.smokePuff.visible =
      this.liftSign.visible = this.wheelchair.visible = this.chair.visible = false;
    this.dragTrail.visible = false;
    this.dragTrail.count = 0;
    this.heliLight.intensity = 0;
  }

  private y(x: number, z: number): number {
    return floorAt(x,z);
  }

  private at(prop: T.Object3D, x: number, z: number, yOff = 0, facePlayer = false, host?: AnomalyHost): void {
    prop.position.set(x, this.y(x, z) + yOff, z);
    if (facePlayer && host) prop.rotation.y = Math.atan2(host.player().x - x, host.player().z - z);
  }

  /** F-interaction offered while the Telephone encounter is live. */
  interaction(): { prompt: string; action: () => void } | undefined {
    if (!this.def || this.def.id !== 'telephone' || this.answered) return undefined;
    return { prompt: '[F] ANSWER TELEPHONE', action: () => { this.answered = true; } };
  }

  start(def: AnomalyDef, host: AnomalyHost): void {
    this.hideAll();
    for(const body of [...this.corpses,...this.silhouettes]){
      body.rotation.set(0,0,0);body.scale.setScalar(1);
    }
    this.def = def;
    this.t = 0;
    this.fired.clear();
    this.answered = false;
    this.cueTimer = 0;
    this.traceTimer = 0;
    const a = def.anchor;
    switch (def.id) {
      case 'helicopter': {
        this.heli.position.set(a.x - (host.reducedMotion()?10:46), 16, a.z + 6);
        this.heli.rotation.y = -Math.PI / 2;
        this.heli.visible = true;
        if (!host.reducedFlashes()) this.heliLight.intensity = 55;
        host.play('thunder', new T.Vector3(a.x, 14, a.z), { volume: 0.4, ambient: true });
        break;
      }
      case 'audience':
        for (let i = 0; i < 3; i++) {
          const x = -6.25 + i * 6.25, z = -11.4;
          this.at(this.silhouettes[i], x, z, 0.34, false, host);
          this.silhouettes[i].visible = true;
        }
        host.play('footstep', new T.Vector3(a.x, floorAt(a.x,a.z)+1.6, a.z), { volume: 0.5, ambient: true });
        break;
      case 'second-patrol':
        this.pack.visible = false;
        this.cone.visible = true;
        this.cone.position.set(a.x, 2.6, a.z);
        host.play('far_rifle', new T.Vector3(a.x + 8, 1.6, a.z - 6), { volume: 0.8 });
        break;
      case 'wrong-time': {
        const death = host.stats().lastDeathAt;
        const mins = Math.floor(death / 60) % 60, hrs = Math.floor(death / 3600) % 24;
        repaint(this.clockFace.material, 256, 256, c => {
          c.fillStyle = '#e6e0cc'; c.beginPath(); c.arc(128, 128, 124, 0, Math.PI * 2); c.fill();
          c.strokeStyle = '#14161a'; c.lineWidth = 8; c.beginPath(); c.arc(128, 128, 118, 0, Math.PI * 2); c.stroke();
          for (let j = 0; j < 12; j++) {
            c.fillStyle='#14161a';
            const ang = j * Math.PI / 6;
            c.fillRect(128 + Math.sin(ang) * 100 - 4, 128 - Math.cos(ang) * 100 - 4, 8, 16);
          }
          const hand = (ang: number, len: number, w: number) => {
            c.lineWidth = w; c.beginPath(); c.moveTo(128, 128);
            c.lineTo(128 + Math.sin(ang) * len, 128 - Math.cos(ang) * len); c.stroke();
          };
          hand(((hrs % 12) + mins / 60) * Math.PI / 6, 62, 12);
          hand(mins * Math.PI / 30, 96, 7);
          c.fillStyle = '#d43a2a'; c.font = 'bold 22px monospace'; c.fillText('DEAD SECTOR', 58, 200);
        });
        this.at(this.clockFace, a.x, a.z, 2.2, true, host);
        this.clockFace.visible = true;
        host.caption('The clock stopped. It shows the time you died.', 2);
        break;
      }
      case 'formation':
        for (let i = 0; i < 5; i++) {
          this.at(this.corpses[i], a.x - 2.4 + i * 1.2, a.z, 0, false, host);
          this.corpses[i].rotation.y = Math.PI;
          this.corpses[i].visible = true;
        }
        break;
      case 'return-signal':
        host.play('radio', new T.Vector3(a.x, floorAt(a.x,a.z)+1.6, a.z), { volume: 0.9 });
        host.caption(`DISPATCH: ${host.stats().wave} waves. ${host.stats().kills} kills. Still transmitting.`, 2);
        break;
      case 'missing-body':
        this.at(this.corpses[0], a.x, a.z, .19, false, host);
        this.corpses[0].rotation.x = -Math.PI / 2;
        this.corpses[0].visible = true;
        break;
      case 'knock': {
        const door = host.lockedDoor();
        if (door) {
          host.play('door_pound', new T.Vector3(door.x, door.y, door.z), { volume: 1 });
          host.caption('Three knocks. A pause. Three knocks.', 2);
        }
        break;
      }
      case 'wrong-floor':
        repaint(this.liftSign.material, 512, 160, c => {
          c.fillStyle = '#111418'; c.fillRect(0, 0, 512, 160);
          c.fillStyle = '#ffb347'; c.font = 'bold 72px monospace'; c.fillText('04 · ???', 60, 110);
        });
        this.at(this.liftSign, a.x, a.z + 0.95, 2.9, true, host);
        this.liftSign.visible = true;
        host.play('elevator', new T.Vector3(a.x, this.y(a.x, a.z) + 1.5, a.z), { volume: 0.9 });
        break;
      case 'occupied-bed': {
        this.at(this.silhouettes[0], a.x, a.z, 0.55, true, host);
        this.silhouettes[0].scale.setScalar(0.8);
        this.silhouettes[0].visible = false; // appears only when unobserved
        host.play('heartbeat', new T.Vector3(a.x, floorAt(a.x,a.z)+1.2, a.z), { volume: 0.5, ambient: true });
        break;
      }
      case 'heart-monitor':
        repaint(this.monitorScreen.material, 128, 96, c => { c.fillStyle = '#061a12'; c.fillRect(0, 0, 128, 96); });
        this.at(this.monitor, a.x, a.z, 1.05, true, host);
        this.monitor.visible = true;
        break;
      case 'ward':
        host.play('heartbeat', new T.Vector3(a.x, floorAt(a.x,a.z)+1.2, a.z), { volume: 0.8, ambient: true });
        break;
      case 'patient':
        this.at(this.corpses[0], a.x, a.z, 0, false, host);
        this.corpses[0].rotation.y = Math.PI;
        this.corpses[0].visible = true;
        break;
      case 'intercom': {
        const s = host.stats();
        host.play('radio', new T.Vector3(a.x, floorAt(a.x,a.z)+1.6, a.z), { volume: 0.9 });
        host.caption(`INTERCOM: ${s.weapon} on your shoulder. ${s.deaths ? 'You have died before.' : 'You have not died yet.'} Stand still.`, 2);
        break;
      }
      case 'empty-wheelchair':
        this.at(this.wheelchair, a.x - 4, a.z, 0, false, host);
        this.wheelchair.visible = true;
        break;
      case 'surgery':
        this.cone.position.set(a.x, floorAt(a.x,a.z)+3.4, a.z);
        this.cone.visible = true;
        host.play('grid_on', new T.Vector3(a.x, floorAt(a.x,a.z)+1.6, a.z), { volume: 0.6 });
        this.at(this.note, a.x + 0.3, a.z + 0.2, 0.02);
        this.note.visible = true;
        break;
      case 'last-shift':
        host.play('keys', new T.Vector3(a.x, floorAt(a.x,a.z)+1.2, a.z), { volume: 0.8, ambient: true });
        break;
      case 'occupied-chair':
        this.at(this.chair, a.x, a.z, 0, false, host);
        this.chair.visible = true;
        break;
      case 'meeting':
        for (let i = 0; i < 4; i++) {
          this.at(this.silhouettes[i], a.x - 2.1 + i * 1.4, a.z + 1.2, 0, false, host);
          this.silhouettes[i].visible = true;
        }
        break;
      case 'telephone':
        host.play('phone', new T.Vector3(a.x, floorAt(a.x,a.z)+1.2, a.z), { volume: 0.9 });
        break;
      case 'smoking-desk':
        this.at(this.ember, a.x, a.z, 0.94);
        this.ember.visible = true;
        this.emberLight.position.set(a.x, this.y(a.x, a.z) + 1.0, a.z);
        this.emberLight.intensity = 1.6;
        this.emberLight.visible = true;
        host.play('pipe', new T.Vector3(a.x, floorAt(a.x,a.z)+1.2, a.z), { volume: 0.4, ambient: true });
        break;
      case 'duplicate-employee':
        repaint(this.screen.material, 128, 160, c => {
          c.fillStyle = '#d8cdb4'; c.fillRect(0, 0, 128, 160);
          c.fillStyle = '#8a8578'; c.beginPath(); c.arc(64, 62, 30, 0, Math.PI * 2); c.fill();
          c.fillRect(28, 100, 72, 60);
          c.fillStyle = '#14161a'; c.font = 'bold 16px monospace'; c.fillText('EMPLOYEE', 20, 150);
        });
        this.at(this.screen, a.x, a.z, 1.3, false, host);
        this.screen.scale.setScalar(0.35);
        this.screen.visible = true;
        host.caption('The same face, on every desk.', 2);
        break;
      case 'presentation':
        repaint(this.screen.material, 512, 320, c => {
          c.fillStyle = '#0a0c0e'; c.fillRect(0, 0, 512, 320);
          c.fillStyle = '#d43a2a'; c.font = 'bold 34px monospace'; c.fillText('CLASSIFIED · LEVEL 4', 40, 60);
          for (let j = 0; j < 6; j++) c.fillRect(40, 90 + j * 32, 180 + (j * 37) % 120, 14);
          c.fillStyle = '#e6e0cc'; c.fillRect(320, 90, 150, 150);
          c.fillStyle = '#d43a2a'; c.beginPath(); c.arc(395, 165, 42, 0, Math.PI * 2); c.fill();
          c.fillStyle = '#0a0c0e'; c.font = 'bold 30px monospace'; c.fillText('REDACTED', 316, 278);
        });
        this.at(this.screen, a.x, a.z, 1.6, true, host);
        this.screen.scale.setScalar(1);
        this.screen.visible = true;
        host.play('grid_on', new T.Vector3(a.x, floorAt(a.x,a.z)+1.2, a.z), { volume: 0.5 });
        break;
      case 'overtime-shift':
        this.cone.position.set(a.x, 3.6, a.z);
        this.cone.visible = true;
        host.play('pipe', new T.Vector3(a.x, floorAt(a.x,a.z)+1.2, a.z), { volume: 0.35, ambient: true });
        break;
    }
  }

  private fireOnce(i: number, fn: () => void): void {
    if (this.fired.has(i)) return;
    this.fired.add(i);
    fn();
  }

  update(dt: number, host: AnomalyHost): AnomalyPhase {
    if (!this.def) return 'done';
    this.t += dt;
    const p = host.player();
    const d = this.def;
    const dist = Math.hypot(p.x - d.anchor.x, p.z - d.anchor.z);
    const reduced = host.reducedMotion();
    const steady = host.reducedFlashes();

    switch (d.id) {
      case 'helicopter': {
        if(!reduced)this.rotor.rotation.y+=dt*15;
        if (!reduced) this.heli.position.x += dt * 5.2;
        this.heliLight.intensity = steady ? 30 : 45 + Math.sin(this.t * 7) * 15;
        if (this.heli.position.x > d.anchor.x + 48) this.hideAll();
        break;
      }
      case 'audience':
        // The audience vanishes once the player steps inside the barracks.
        if (p.z < -13 || dist < 3) this.hideAll();
        break;
      case 'second-patrol': {
        if (reduced) {
          this.fireOnce(1, () => host.play('far_rifle', new T.Vector3(d.anchor.x + 8, 1.6, d.anchor.z - 6), { volume: 0.6 }));
        } else {
          this.cone.position.x = d.anchor.x + Math.sin(this.t * 0.35) * 7;
          this.cone.position.z = d.anchor.z - Math.cos(this.t * 0.27) * 5;
          if ((this.cueTimer -= dt) <= 0) {
            this.cueTimer = 3 + Math.sin(this.t) * 0.5;
            host.play('far_rifle', this.cone.position.clone(), { volume: 0.6 });
          }
        }
        if (this.t > d.duration * 0.55 && !this.pack.visible) {
          this.at(this.pack, d.anchor.x + 2.5, d.anchor.z + 2, 0.19);
          this.pack.visible = true;
          this.cone.visible = false;
        }
        break;
      }
      case 'wrong-time':
        if (dist < 3.5) this.hideAll();
        break;
      case 'formation':
        if (dist < 4) this.hideAll();
        break;
      case 'return-signal':
        if(this.t>4)this.fireOnce(1, () => { host.play('radio', new T.Vector3(d.anchor.x, floorAt(d.anchor.x,d.anchor.z)+1.6, d.anchor.z), { volume: 0.7 }); });
        break;
      case 'missing-body': {
        // The body is only removed once the player has turned away from it.
        const facing = -Math.sin(p.yaw) * (d.anchor.x - p.x) - Math.cos(p.yaw) * (d.anchor.z - p.z);
        if (this.t > 12 && this.corpses[0].visible && facing < 0) {
          this.corpses[0].visible = false;
          const shoe = new T.Object3D();
          for (let i = 0; i < 8 && this.dragTrail.count < 20; i++) {
            shoe.position.set(d.anchor.x - 0.6 + i * 0.85, this.y(d.anchor.x, d.anchor.z) + 0.02, d.anchor.z + Math.sin(i * 1.3) * 0.15);
            shoe.rotation.set(-Math.PI / 2, 0, 0.1);
            shoe.updateMatrix();
            this.dragTrail.setMatrixAt(this.dragTrail.count++, shoe.matrix);
          }
          this.dragTrail.visible = true;
          this.dragTrail.instanceMatrix.needsUpdate = true;
        }
        break;
      }
      case 'knock': {
        const door = host.lockedDoor();
        if(this.shaking&&this.shaking!==door?.mesh)this.shaking.rotation.z=0;
        this.shaking=door?.mesh;
        if (door) {
          if (door.mesh) door.mesh.rotation.z = reduced ? 0 : Math.sin(this.t * 9) * 0.012;
          if ((this.cueTimer -= dt) <= 0) {
            this.cueTimer = 2.6;
            host.play('door_pound', new T.Vector3(door.x, door.y, door.z), { volume: 0.9 });
          }
        }
        break;
      }
      case 'wrong-floor':
        if (dist < 3) this.hideAll();
        break;
      case 'occupied-bed': {
        const facing = -Math.sin(p.yaw) * (d.anchor.x - p.x) - Math.cos(p.yaw) * (d.anchor.z - p.z);
        if (this.t > 2 && facing < 0 && dist < 12) this.silhouettes[0].visible = true; // unobserved
        if (dist < 3) this.silhouettes[0].visible = false;
        if ((this.cueTimer -= dt) <= 0) {
          this.cueTimer = 2.2;
          host.play('heartbeat', new T.Vector3(d.anchor.x, floorAt(d.anchor.x,d.anchor.z)+1.2, d.anchor.z), { volume: 0.45, ambient: true });
        }
        break;
      }
      case 'heart-monitor': {
        if ((this.traceTimer -= dt) <= 0) {
          this.traceTimer = 0.3;
          const rate = 0.35 + (100 - p.health) / 100 * 0.9; // sick hearts trace faster
          repaint(this.monitorScreen.material, 128, 96, c => {
            c.fillStyle = '#061a12'; c.fillRect(0, 0, 128, 96);
            c.strokeStyle = '#76ebbc'; c.lineWidth = 3; c.beginPath();
            for (let x = 0; x <= 128; x += 4) {
              const ph = (x / 128 + this.t * rate) % 1;
              const y = 48 - (ph < 0.1 ? ph / 0.1 * 26 : ph < 0.2 ? (0.2 - ph) / 0.1 * 26 - 12 : 0);
              x === 0 ? c.moveTo(x, y) : c.lineTo(x, y);
            }
            c.stroke();
          });
          host.play('heartbeat', new T.Vector3(d.anchor.x, floorAt(d.anchor.x,d.anchor.z)+1.2, d.anchor.z), { volume: 0.4, ambient: true });
        }
        break;
      }
      case 'ward':
        if ((this.cueTimer -= dt) <= 0) {
          this.cueTimer = 2.4;
          for (const off of [[-3, 0], [0, 0], [3, 0]]) host.play('heartbeat', new T.Vector3(d.anchor.x + off[0], floorAt(d.anchor.x,d.anchor.z)+1.2, d.anchor.z + off[1]), { volume: 0.5, ambient: true });
        }
        break;
      case 'patient': {
        if (reduced) {
          if (this.t > 8) this.hideAll();
        } else {
          this.corpses[0].position.z -= dt * 1.1;
          this.corpses[0].position.x += dt * 0.25;
          if (this.corpses[0].position.z < d.anchor.z - 9) this.hideAll();
        }
        break;
      }
      case 'empty-wheelchair': {
        if (reduced) {
          if (this.t > 5) this.hideAll();
        } else {
          this.wheelchair.position.x += dt * 0.85;
          this.wheelchair.rotation.y = Math.PI / 2;
          if (this.wheelchair.position.x > d.anchor.x + 5 || dist < 2.5) this.hideAll();
        }
        break;
      }
      case 'surgery':
        this.cone.material = coneMat;
        this.cone.material.opacity = steady ? 0.14 : 0.12 + Math.sin(this.t * 11) * 0.02;
        break;
      case 'last-shift':
        if ((this.cueTimer -= dt) <= 0) {
          this.cueTimer = 1.4;
          host.play('keys', new T.Vector3(d.anchor.x + Math.sin(this.t * 0.7) * 4, 1.2, d.anchor.z), { volume: 0.55, ambient: true });
        }
        break;
      case 'occupied-chair': {
        const target = reduced ? Math.PI * 0.85 : Math.PI * (0.85 + Math.sin(Math.min(1, this.t / 7) * Math.PI / 2) * 0.15);
        this.chair.rotation.y += (target - this.chair.rotation.y) * Math.min(1, dt * (reduced ? 8 : 0.55));
        break;
      }
      case 'meeting':
        if (p.z > d.anchor.z + 1.5 || dist < 3) this.hideAll(); // entering the room ends it
        break;
      case 'telephone':
        if (this.answered) {
          this.fireOnce(1, () => host.play('radio', new T.Vector3(d.anchor.x, floorAt(d.anchor.x,d.anchor.z)+1.2, d.anchor.z), { volume: 0.8 }));
          if (this.t > 6) { this.stop(); return 'done'; }
        } else if ((this.cueTimer -= dt) <= 0) {
          this.cueTimer = 4.5;
          host.play('phone', new T.Vector3(d.anchor.x, floorAt(d.anchor.x,d.anchor.z)+1.2, d.anchor.z), { volume: 0.7 });
        }
        break;
      case 'smoking-desk':
        this.ember.visible = steady || Math.sin(this.t * 3) > -0.4;
        this.emberLight.intensity = 1.4 + Math.sin(this.t * 5) * 0.25;
        this.smokePuff.visible = true;
        this.smokePuff.position.set(d.anchor.x, this.y(d.anchor.x, d.anchor.z) + 1.0 + (this.t % 1.6) * 0.5, d.anchor.z);
        this.smokePuff.scale.setScalar(0.6 + (this.t % 1.6) * 0.5);
        this.smokePuff.material = smokeMat;
        this.smokePuff.material.opacity = 0.22 * (1 - (this.t % 1.6) / 1.6);
        break;
      case 'duplicate-employee':
        if (dist < 4) this.hideAll();
        break;
      case 'presentation':
        if(this.t>5)this.fireOnce(1,()=>host.caption('The image under the floor is not a map. It is a face.',2));
        break;
      case 'overtime-shift':
        this.cone.position.x = steady ? d.anchor.x : d.anchor.x + Math.sin(this.t * 0.4) * 8;
        this.cone.material.opacity = steady ? 0.12 : 0.11 + Math.sin(this.t * 2.2) * 0.015;
        break;
    }

    if (this.t >= d.duration) {
      if (d.id === 'knock') { const door = host.lockedDoor(); if (door?.mesh) door.mesh.rotation.z = 0; }
      this.stop(); return 'done';
    }
    // LOS-based cleanup for visibility-gated encounters.
    if ((d.needsVisible || d.needsHidden) && dist < 1.2) this.hideAll();
    return 'active';
  }

  dispose(){
    this.stop();
    for(const item of [this.clockFace,this.screen,this.liftSign,this.monitorScreen]){
      item.material.map?.dispose();
      item.material.dispose();
    }
    this.dragTrail.dispose();
  }

  stop(): void {
    if(this.shaking)this.shaking.rotation.z=0;
    this.shaking=undefined;
    this.hideAll();
    this.def = undefined;
  }
}

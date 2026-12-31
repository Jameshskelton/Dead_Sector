import {drawTrace,type RecordV1} from '../systems/FacilityMemory';
import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {patina} from './Patina';
import type {GraphicsPreset} from '../core/Settings';

export interface MonitorFeedDef {
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export interface MonitorBankConfig {
  x: number;
  z: number;
  /** Yaw in radians. Local negative Z is the operator-facing side. */
  rotation?: number;
  variant: 'outpost' | 'office';
  room: string;
  startTime: string;
  feeds: MonitorFeedDef[];
}

export interface MonitorBankState {
  exposure?:number;
  reducedMotion?:boolean;
  haunted?:boolean;
  active: boolean;
  powered: boolean;
  blackout: number;
  emergency: number;
  wave: number;
  enemies: number;
  elapsed: number;
  reducedFlashes: boolean;
}

export interface MonitorBounds {
  minX: number; maxX: number;
  minY: number; maxY: number;
  minZ: number; maxZ: number;
  material: 'metal';
}

export const OUTPOST_MONITOR_BANK: MonitorBankConfig = {
  x: 13.12, z: 17.5, rotation: Math.PI / 2,
  variant: 'outpost', room: 'OUTPOST 13 // SECURITY',
  startTime: '18:42:00',
  feeds: [
    {label: 'CAM 02 / COURTYARD', position: [10.55, 3.45, -8.55], target: [-1, 1.15, 3]},
    {label: 'CAM 06 / ARMORY', position: [-37.1, 3.02, 4.65], target: [-24, 1.15, -1.8]},
    {label: 'CAM 11 / LAB', position: [37.1, 3.02, -3.8], target: [24, 1.2, 2.2]},
  ],
};

export const OFFICE_MONITOR_BANK: MonitorBankConfig = {
  x: 26.2, z: 17.3, variant: 'office', room: 'ORBIT SYSTEMS // SECURITY',
  startTime: '02:14:00',
  feeds: [
    {label: 'CAM 03 / RECEPTION', position: [0, 3.72, -17], target: [0, 1.05, 2]},
    {label: 'CAM 09 / PROMENADE', position: [29.2, 3.72, 1.8], target: [-3, 1.1, -.5]},
  ],
};

const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const screenGeo = new THREE.PlaneGeometry(1, 1);
const screenLayouts = [
  {x: -1.37, y: 1.47, cw: 1.02, ch: .73, sw: .84, sh: .56, kind: 'map' as const},
  {x: 0, y: 1.53, cw: 1.46, ch: .94, sw: 1.27, sh: .74, kind: 'live' as const},
  {x: 1.37, y: 1.47, cw: 1.02, ch: .73, sw: .84, sh: .56, kind: 'threat' as const},
];

function clockAt(base:string, elapsed:number){
  const [h,m,s]=base.split(':').map(Number);
  const total=(h*3600+m*60+s+Math.floor(elapsed))%86400;
  const pad=(n:number)=>String(n).padStart(2,'0');
  return pad(Math.floor(total/3600))+':'+pad(Math.floor(total/60)%60)+':'+pad(total%60);
}

function makeCanvas(w=256,h=144){
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d')!;
  return {canvas,ctx};
}

function texture(canvas:HTMLCanvasElement){
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.magFilter=THREE.LinearFilter;
  map.minFilter=THREE.LinearFilter;
  return map;
}

function scanlines(ctx:CanvasRenderingContext2D,w:number,h:number,alpha=.16){
  ctx.fillStyle='rgba(0,0,0,'+alpha+')';
  for(let y=0;y<h;y+=3)ctx.fillRect(0,y,w,1);
}

function makeLabel(text:string,variant:'outpost'|'office'){
  const {canvas,ctx}=makeCanvas(512,64);
  ctx.fillStyle=variant==='office'?'#30251d':'#121914';
  ctx.fillRect(0,0,512,64);
  ctx.strokeStyle=variant==='office'?'#d7b078':'#b08a4f';
  ctx.lineWidth=3;ctx.strokeRect(3,3,506,58);
  ctx.fillStyle=variant==='office'?'#f4d7aa':'#d8d3bd';
  ctx.font='bold 25px monospace';
  ctx.textAlign='center';ctx.fillText(text,256,40);
  return texture(canvas);
}

export class MonitorBank extends THREE.Group {
  readonly cameraRig = new THREE.Group();
  readonly feedTarget: THREE.WebGLRenderTarget;
  readonly feedCamera = new THREE.PerspectiveCamera(62,16/9,.05,80);
  private config: MonitorBankConfig;
  private feeds: MonitorFeedDef[];
  private feedIndex=0;
  private switchClock=0;
  private feedClock=0;
  private procClock=0;
  private osdClock=0;
  private liveRate=10;
  private renderReady=false;
  private watched=0;
  private forecastClock=0;
  private offset=0;
  get futureSeconds(){return this.offset;}
  private screenVisible=false;
  private state:MonitorBankState = {
    active:false,powered:false,blackout:0,emergency:0,wave:1,enemies:0,elapsed:0,reducedFlashes:false,
  };
  private frustum = new THREE.Frustum();
  private projection = new THREE.Matrix4();
  private worldCenter = new THREE.Vector3();
  private centerLocal = new THREE.Vector3(0,1.25,0);
  private sphere = new THREE.Sphere(new THREE.Vector3(),2.6);
  private light: THREE.PointLight;
  private feedMaterial: THREE.MeshBasicMaterial;
  private mapCanvas: ReturnType<typeof makeCanvas>;
  private threatCanvas: ReturnType<typeof makeCanvas>;
  private osdCanvas: ReturnType<typeof makeCanvas>;
  private mapTexture: THREE.CanvasTexture;
  private threatTexture: THREE.CanvasTexture;
  private osdTexture: THREE.CanvasTexture;
  private labelTexture: THREE.CanvasTexture;
  private materials: THREE.Material[]=[];
  private geometries: THREE.BufferGeometry[]=[];
  private led: THREE.MeshBasicMaterial;
  private overlay!: THREE.Mesh;
  private powerLevel=0;
  readonly bounds:MonitorBounds;

  constructor(config:MonitorBankConfig){
    super();
    this.config=config;
    this.feeds=config.feeds;
    this.name='Security monitor bank';
    this.position.set(config.x,0,config.z);
    this.rotation.y=config.rotation??0;

    const quality=graphicsQuality('high');
    this.feedTarget=new THREE.WebGLRenderTarget(quality.w,quality.h,{
      magFilter:THREE.NearestFilter,minFilter:THREE.NearestFilter,
      colorSpace:THREE.SRGBColorSpace,stencilBuffer:false,generateMipmaps:false,
    });

    this.mapCanvas=makeCanvas();
    this.threatCanvas=makeCanvas();
    this.osdCanvas=makeCanvas();
    this.mapTexture=texture(this.mapCanvas.canvas);
    this.threatTexture=texture(this.threatCanvas.canvas);
    this.osdTexture=texture(this.osdCanvas.canvas);
    this.labelTexture=makeLabel(config.room,config.variant);

    const palette=config.variant==='office'
      ? {paint:0x6a5543, panel:0xb79770, trim:0x2d2621, bezel:0x191815}
      : {paint:0x414940, panel:0x5d6256, trim:0x1b201c, bezel:0x101311};
    const paint=new THREE.MeshStandardMaterial({color:palette.paint,map:patina('gunmetal'),roughness:.68,metalness:.22});
    const panel=new THREE.MeshStandardMaterial({color:palette.panel,map:patina('shell'),roughness:.78,metalness:.08});
    const trim=new THREE.MeshStandardMaterial({color:palette.trim,roughness:.55,metalness:.4});
    const bezel=new THREE.MeshStandardMaterial({color:palette.bezel,roughness:.48,metalness:.35});
    const buttons=new THREE.MeshBasicMaterial({color:config.variant==='office'?0xd49c5e:0x9fe0c6,toneMapped:false});
    this.led=new THREE.MeshBasicMaterial({color:0xff4c2d,toneMapped:false});
    this.materials.push(paint,panel,trim,bezel,buttons,this.led);

    const batches=new Map<THREE.Material,THREE.BufferGeometry[]>();
    const add=(mat:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number,rotX=0)=>{
      const m=new THREE.Matrix4().compose(
        new THREE.Vector3(x,y,z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX,0,0)),
        new THREE.Vector3(w,h,d),
      );
      const g=boxGeo.clone().applyMatrix4(m);
      const list=batches.get(mat)??[];
      list.push(g);batches.set(mat,list);
    };

    // Console: recessed plinth, heavy desk, service riser and side stanchions.
    add(trim,0,.08,.17,4.38,.16,.84);
    add(paint,0,.53,.17,4.18,.82,.7);
    add(panel,0,.95,-.12,4.42,.1,1.1);
    add(trim,0,.9,-.23,4.44,.07,1.0);
    add(panel,0,1.22,.54,4.14,.31,.17);
    for(const side of [-1,1]){
      add(trim,side*2.04,.7,.16,.17,1.25,.66);
      add(paint,side*1.94,1.15,-.43,.18,.14,.84);
      add(panel,side*1.89,.91,-.56,.28,.049,.24,0);
    }
    for(let i=0;i<6;i++)add(trim,-1.48+i*.58,.96,-.56,.36,.025,.17);
    add(buttons,-1.7,1.03,-.43,.13,.02,.08);
    add(buttons,-1.45,1.03,-.43,.13,.02,.08);
    add(buttons,1.63,1.03,-.43,.13,.02,.08);
    add(buttons,1.86,1.03,-.43,.13,.02,.08);
    add(this.led,-2.02,1.2,.2,.055,.055,.026);
    add(this.led,2.02,1.2,.2,.055,.055,.026);

    // Raised feed selector on the leading edge, below the live CRT.
    add(trim,0,1.014,-.63,.49,.055,.23);
    add(panel,0,1.046,-.63,.43,.024,.17);
    add(buttons,0,1.065,-.63,.19,.038,.107);
    for(const x of [-.146,.146])add(bezel,x,1.064,-.63,.062,.034,.107);

    // CRT cases, deep bezels and top vents.
    for(const m of screenLayouts){
      add(trim,m.x,m.y,.22,m.cw+.16,m.ch+.16,.62);
      add(bezel,m.x,m.y,-.095,m.cw+.08,m.ch+.08,.055);
      add(trim,m.x,m.y+m.ch/2+.055,-.12,m.cw+.14,.07,.12);
      add(trim,m.x,m.y-m.ch/2-.055,-.12,m.cw+.14,.07,.12);
      add(trim,m.x-m.cw/2-.055,m.y,-.12,.07,m.ch+.14,.12);
      add(trim,m.x+m.cw/2+.055,m.y,-.12,.07,m.ch+.14,.12);
      add(paint,m.x,m.y+m.ch/2+.18,.26,m.cw*.78,.08,.36);
    }
    for(const mat of [paint,panel,trim,bezel,buttons,this.led]){
      const list=batches.get(mat);
      if(!list)continue;
      const merged=mergeGeometries(list,false);
      if(!merged)continue;
      const mesh=new THREE.Mesh(merged,mat);
      mesh.castShadow=mat!==buttons&&mat!==this.led;
      mesh.receiveShadow=mat!==buttons&&mat!==this.led;
      this.add(mesh);
      this.geometries.push(merged);
      for(const g of list)g.dispose();
    }

    this.feedMaterial=new THREE.MeshBasicMaterial({
      map:this.feedTarget.texture,color:0xb9d8cc,toneMapped:false,
    });
    this.materials.push(this.feedMaterial);
    const mapMaterial=new THREE.MeshBasicMaterial({map:this.mapTexture,color:0xa8e4cd,toneMapped:false});
    const threatMaterial=new THREE.MeshBasicMaterial({map:this.threatTexture,color:0xefbf72,toneMapped:false});
    this.materials.push(mapMaterial,threatMaterial);
    const screenMaterials={live:this.feedMaterial,map:mapMaterial,threat:threatMaterial};
    for(const m of screenLayouts){
      const screen=new THREE.Mesh(screenGeo,screenMaterials[m.kind]);
      screen.position.set(m.x,m.y,-.137);
      screen.scale.set(m.sw,m.sh,1);
      screen.rotation.y=Math.PI;
      screen.renderOrder=1;
      this.add(screen);
    }

    // An OSD and scanline sheet sits just ahead of the live tube.
    this.overlay=new THREE.Mesh(screenGeo,new THREE.MeshBasicMaterial({
      map:this.osdTexture,transparent:true,depthWrite:false,toneMapped:false,
    }));
    this.overlay.position.set(0,1.53,-.143);
    this.overlay.scale.set(1.27,.74,1);
    this.overlay.rotation.y=Math.PI;
    this.overlay.renderOrder=2;
    this.add(this.overlay);
    this.materials.push(this.overlay.material as THREE.Material);

    const label=new THREE.Mesh(screenGeo,new THREE.MeshBasicMaterial({map:this.labelTexture,toneMapped:false}));
    label.position.set(0,2.055,.36);
    label.scale.set(2.5,.31,1);
    label.rotation.y=Math.PI;
    this.add(label);
    this.materials.push(label.material as THREE.Material);

    // The CRT spill is the room's only cool source after the grid trips.
    this.light=new THREE.PointLight(0x9bd8c4,8,5.2,2);
    this.light.position.set(0,1.62,-.8);
    this.add(this.light);

    const yaw=config.rotation??0;
    const halfX=Math.abs(Math.cos(yaw))*2.28+Math.abs(Math.sin(yaw))*.78;
    const halfZ=Math.abs(Math.sin(yaw))*2.28+Math.abs(Math.cos(yaw))*.78;
    this.bounds={
      minX:config.x-halfX,maxX:config.x+halfX,
      minY:0,maxY:2.2,
      minZ:config.z-halfZ,maxZ:config.z+halfZ,
      material:'metal',
    };

    this.buildCameraRig();
    this.drawOps();
    this.drawThreat();
    this.drawOsd();
    this.setQuality('high');
  }

  private buildCameraRig(){
    this.cameraRig.name='Security cameras';
    const dark=new THREE.MeshStandardMaterial({color:0x272d29,roughness:.55,metalness:.35});
    const glass=new THREE.MeshBasicMaterial({color:0x07100e,toneMapped:false});
    const led=new THREE.MeshBasicMaterial({color:0xff3b21,toneMapped:false});
    this.materials.push(dark,glass,led);
    for(const feed of this.feeds){
      const group=new THREE.Group();
      group.position.fromArray(feed.position);
      group.lookAt(...feed.target);
      const housing=new THREE.Mesh(boxGeo,dark);
      housing.scale.set(.31,.23,.48);
      const lens=new THREE.Mesh(new THREE.CylinderGeometry(.092,.115,.13,10),glass);
      lens.rotation.x=Math.PI/2;
      lens.position.z=.29;
      this.geometries.push(lens.geometry);
      const status=new THREE.Mesh(boxGeo,led);
      status.scale.set(.045,.045,.018);
      status.position.set(.13,.09,.25);
      group.add(housing,lens,status);
      this.cameraRig.add(group);
    }
  }

  get selector(){
    const yaw=this.rotation.y+Math.PI;
    // Interact just beyond the console collider, in front of the keypad.
    return {x:this.position.x+.88*Math.sin(yaw),z:this.position.z+.88*Math.cos(yaw),yaw};
  }

  private trace?:RecordV1;
  private replay=false;
  setTrace(trace?:RecordV1){
    this.trace=trace?.frames.length?trace:undefined;
    this.offset=this.forecastClock=0;
    this.replay=false;
    this.osdClock=0;
  }
  nextFeed(){
    if(this.replay)return this.selectFeed(0);
    return this.selectFeed(this.feedIndex+1);
  }

  selectFeed(index:number){
    this.replay=!!this.trace&&index===this.feeds.length;
    this.offset=0;
    this.feedIndex=this.replay?0:index%this.feeds.length;
    this.switchClock=0;
    this.feedClock=this.feedDuration();
    this.drawOsd();
    return this.replay?{index:this.feeds.length,label:'ARCHIVE / LAST CONTACT'}:
      {index:this.feedIndex,label:this.feeds[this.feedIndex].label};
  }

  setQuality(preset:GraphicsPreset): void {
    const q=graphicsQuality(preset);
    this.liveRate=q.rate;
    if(this.feedTarget.width!==q.w||this.feedTarget.height!==q.h)this.feedTarget.setSize(q.w,q.h);
  }

  /** Schedule and animate the console. Returns true when a live frame is due. */
  update(dt:number,state:MonitorBankState,camera:THREE.Camera): boolean {
    if(state.wave!==this.state.wave||state.elapsed<this.state.elapsed)this.watched=0;
    const watching=state.haunted&&state.powered&&this.screenVisible&&state.blackout<.8;
    if(state.active&&watching)this.watched+=dt;
    if(state.active&&!watching)this.watched=this.watched>=3?6:0;
    this.state=state;
    this.powerLevel=THREE.MathUtils.damp(this.powerLevel,state.powered?1:.5,4,dt);
    const activePower=state.powered||state.emergency>.12;
    // Keep the stable-power light cool, emergency battery warm and weak.
    this.light.color.setHex(state.powered?0x9bd8c4:0xff8058);
    this.light.intensity=activePower?(state.powered?9:5)*(state.reducedFlashes?1:.91+.09*Math.sin(state.elapsed*7.1)):0;
    this.feedMaterial.color.setScalar(activePower?(state.powered?1:.72):.35);
    this.led.color.setHex(activePower?0xff4c2d:0x5b241d);

    if(state.active){
      this.switchClock+=dt;
      if(this.switchClock>9){
        this.nextFeed();
      }
    }

    this.updateScreenVisibility(camera);
    const level=state.exposure??0;
    const eligible=level>=40&&state.active&&state.powered&&state.blackout<.5&&
      !this.replay&&this.screenVisible&&!state.reducedMotion&&this.liveRate>0;
    if(eligible)this.forecastClock=(this.forecastClock+dt)%26;
    const next=eligible&&this.forecastClock>=2&&this.forecastClock<5?(level>=80?5:3):0;
    if(next!==this.offset){
      this.offset=next;
      this.feedClock=this.feedDuration();
      this.osdClock=0;
    }
    this.osdClock-=dt;
    if(this.osdClock<=0){
      this.osdClock=.28;
      this.drawOsd();
    }
    this.procClock-=dt;
    if(this.procClock<=0){
      this.procClock=2.2;
      this.drawOps();
      this.drawThreat();
    }

    this.renderReady=false;
    if(state.active&&!this.replay&&activePower&&this.screenVisible){
      this.feedClock+=dt;
      if(this.feedClock>=this.feedDuration()){
        this.feedClock=0;
        this.renderReady=true;
      }
    }else{
      this.feedClock=Math.min(this.feedClock,this.feedDuration());
    }
    return this.renderReady;
  }

  private updateScreenVisibility(camera:THREE.Camera){
    camera.updateMatrixWorld();
    this.updateWorldMatrix(true,false);
    this.worldCenter.copy(this.centerLocal).applyMatrix4(this.matrixWorld);
    this.frustum.setFromProjectionMatrix(
      this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),
    );
    this.sphere.center.copy(this.worldCenter);
    this.screenVisible=this.frustum.intersectsSphere(this.sphere)&&
      camera.position.distanceToSquared(this.worldCenter)<22*22;
  }

  private feedDuration(){
    return this.liveRate>0?1/this.liveRate:999;
  }

  renderFeed(
    renderer:THREE.WebGLRenderer,
    scene:THREE.Scene,
    playerCamera:THREE.Camera,
    alsoHide:THREE.Object3D[]=[],
    draw?:(camera:THREE.Camera)=>void,
  ): void {
    if(!this.renderReady)return;
    const feed=this.feeds[this.feedIndex];
    this.feedCamera.position.fromArray(feed.position);
    this.feedCamera.lookAt(...feed.target);
    this.feedCamera.updateMatrixWorld(true);
    const hidden:Array<[THREE.Object3D,boolean]>=[];
    const hide=(object:THREE.Object3D)=>{hidden.push([object,object.visible]);object.visible=false;};
    hide(this);
    hide(this.cameraRig);
    hide(playerCamera);
    for(const object of alsoHide)hide(object);
    const previous=renderer.getRenderTarget();
    const shadows=renderer.shadowMap.autoUpdate;
    try{
      // The light-space shadow map from the previous main frame is still valid
      // for this camera; re-rendering it would double the feed cost.
      renderer.shadowMap.autoUpdate=false;
      renderer.setRenderTarget(this.feedTarget);
      renderer.clear();
      if(draw)draw(this.feedCamera);
      else renderer.render(scene,this.feedCamera);
    }finally{
      renderer.shadowMap.autoUpdate=shadows;
      renderer.setRenderTarget(previous);
      for(const [object,visible] of hidden)object.visible=visible;
    }
  }

  private screenContext(kind:'map'|'threat'){
    return kind==='map'?this.mapCanvas.ctx:this.threatCanvas.ctx;
  }

  private drawOps(){
    const ctx=this.screenContext('map'), w=256,h=144;
    const on=this.state.powered&&this.state.blackout<.8;
    const ink=on?(this.config.variant==='office'?'#84d8c7':'#8be1c0'):'#d27b5e';
    ctx.fillStyle=this.config.variant==='office'?'#13201d':'#07130f';
    ctx.fillRect(0,0,w,h);
    ctx.strokeStyle=ink;ctx.lineWidth=2;
    ctx.strokeRect(8,22,240,106);
    ctx.font='bold 11px monospace';ctx.fillStyle=ink;
    ctx.fillText('SECTOR GRID / '+this.config.room.split(' // ')[0],10,14);
    // A deliberately schematic plan: rooms, route dashes and live contacts.
    const rooms=[[20,42,54,42],[92,42,62,42],[173,42,64,42],[20,96,72,24],[110,96,58,24],[186,96,51,24]];
    for(const [x,y,rw,rh] of rooms){ctx.strokeRect(x,y,rw,rh);}
    ctx.setLineDash([4,3]);
    ctx.beginPath();ctx.moveTo(74,63);ctx.lineTo(92,63);ctx.moveTo(154,63);ctx.lineTo(173,63);
    ctx.moveTo(56,84);ctx.lineTo(56,96);ctx.moveTo(139,84);ctx.lineTo(139,96);ctx.stroke();ctx.setLineDash([]);
    for(let i=0;i<5;i++){
      const x=28+((i*47+this.feedIndex*23+Math.floor(this.state.elapsed*3))%198);
      const y=49+((i*31+Math.floor(this.state.elapsed*2))%57);
      ctx.fillStyle=i===0?'#ff6748':ink;
      ctx.fillRect(x,y,3,3);
    }
    ctx.fillStyle=ink;ctx.font='10px monospace';
    ctx.fillText('CCTV / '+this.feeds[this.feedIndex].label.slice(0,13),12,138);
    ctx.fillText(on?'GRID ONLINE':'AUX PWR',188,138);
    scanlines(ctx,w,h,.13);
    this.mapTexture.needsUpdate=true;
  }

  private drawThreat(){
    const ctx=this.screenContext('threat'),w=256,h=144;
    const on=this.state.powered&&this.state.blackout<.8;
    const ink=on?'#e7b86c':'#d66c54';
    ctx.fillStyle='#110e0a';ctx.fillRect(0,0,w,h);
    ctx.font='bold 11px monospace';ctx.fillStyle=ink;
    ctx.fillText('THREAT BOARD',10,16);
    ctx.font='bold 40px monospace';
    ctx.fillText(String(this.state.wave).padStart(2,'0'),16,66);
    ctx.font='11px monospace';
    ctx.fillText('WAVE',18,82);
    ctx.fillText(String(this.state.enemies).padStart(3,'0'),110,60);
    ctx.fillText('HOSTILES',112,76);
    ctx.strokeStyle=ink;ctx.globalAlpha=.6;
    ctx.beginPath();
    for(let i=0;i<26;i++){
      const x=10+i*9;
      const n=Math.sin(i*.61+this.state.elapsed*.24)*.5+Math.sin(i*.21+this.state.wave)*.25;
      const y=116-Math.abs(n)*18;
      if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    }
    ctx.stroke();ctx.globalAlpha=1;
    ctx.fillStyle=ink;ctx.font='10px monospace';
    ctx.fillText(on?'SIGNAL STABLE':'SIGNAL DEGRADED',10,136);
    scanlines(ctx,w,h,.14);
    this.threatTexture.needsUpdate=true;
  }

  private drawOsd(){
    const ctx=this.osdCanvas.ctx,w=256,h=144;
    ctx.clearRect(0,0,w,h);
    const on=this.state.powered&&this.state.blackout<.8;
    const aux=!on&&this.state.emergency>.12;
    const live=on||aux;
    if(live&&this.trace&&this.replay){
      drawTrace(ctx,this.trace,this.switchClock,!!this.state.reducedMotion);
      scanlines(ctx,w,h);
      this.osdTexture.needsUpdate=true;
      return;
    }
    const ink=on?'#f0c88b':'#ff6748';
    const archive=on&&!this.offset&&this.state.haunted&&this.watched>=3&&this.watched<5.4;
    if(archive){
      const x=81+this.feedIndex*19;
      ctx.fillStyle='rgba(9,13,12,.91)';
      ctx.beginPath();
      ctx.ellipse(x,68,22,34,-.21,0,Math.PI*2);
      ctx.fill();
      ctx.fillRect(x-12,89,24,28);
      ctx.beginPath();
      ctx.ellipse(x,142,65,40,0,0,Math.PI*2);
      ctx.fill();
      ctx.fillStyle='#b3a588';
      ctx.fillRect(x-10,66,3,2);ctx.fillRect(x+6,63,3,2);
    }
    // Dark scan bands and an edge vignette. Flat strips avoid a canvas-gradient
    // dependency and keep the screen readable at the low internal render scale.
    ctx.fillStyle='rgba(0,0,0,.22)';
    for(let y=0;y<h;y+=3)ctx.fillRect(0,y,w,1);
    ctx.fillStyle='rgba(0,0,0,.38)';
    ctx.fillRect(0,0,12,h);ctx.fillRect(w-12,0,12,h);
    ctx.fillStyle='rgba(0,0,0,.2)';
    ctx.fillRect(12,0,22,h);ctx.fillRect(w-34,0,22,h);
    ctx.font='bold 10px monospace';ctx.fillStyle=ink;
    ctx.fillText(live?'● REC':'● NO SIGNAL',9,13);
    ctx.textAlign='center';
    ctx.fillText(archive?'ARCHIVE':this.feeds[this.feedIndex].label,128,13);
    ctx.textAlign='right';
    ctx.fillText(archive?'18:42:00':clockAt(this.config.startTime,this.state.elapsed+this.offset),247,13);
    ctx.font='9px monospace';ctx.fillStyle=live?'#b8d8ca':'#e08967';
    ctx.textAlign='left';ctx.fillText(this.config.room,9,136);
    ctx.textAlign='right';ctx.fillText(this.offset?'SYNC +0'+this.offset+'s':live?(on?'CH 03 / AUX':'AUX FEED'):'SIGNAL LOST / AUX',247,136);
    ctx.textAlign='left';
    if(!on){
      ctx.fillStyle='rgba(255,68,38,.35)';
      for(let i=0;i<5;i++){
        const y=(this.state.elapsed*67+i*29)%h;
        ctx.fillRect(0,y,w,1+((i*3)%2));
      }
    }
    if(aux){
      ctx.fillStyle='rgba(255,128,75,.18)';
      ctx.fillRect(0,h*.48,w,2);
    }
    this.osdTexture.needsUpdate=true;
  }

  dispose(){
    this.feedTarget.dispose();
    for(const material of this.materials)material.dispose();
    for(const geometry of this.geometries)geometry.dispose();
    for(const map of [this.mapTexture,this.threatTexture,this.osdTexture,this.labelTexture])map.dispose();
  }
}

function graphicsQuality(preset:GraphicsPreset){
  return {
    low:{w:128,h:72,rate:3},
    medium:{w:160,h:90,rate:5},
    high:{w:192,h:108,rate:8},
    ultra:{w:256,h:144,rate:11},
  }[preset];
}

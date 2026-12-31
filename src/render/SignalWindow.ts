import * as T from 'three';
import type {WallDef} from '../world/MapData';
import type {CollisionWorld} from '../world/Collision';
import {floorAt} from '../world/Elevation';

// Painted observation glass on a solid slab. Never registered as cover, a
// destructible, a portal or an interaction. All panes share a single texture.
export class SignalWindow extends T.Group {
  private surface?:T.CanvasTexture;
  private glass?:T.MeshBasicMaterial;
  private plane=new T.PlaneGeometry(1.32,1.06);
  private age=0;
  private frame=-1;
  private threshold=40;
  private still=false;
  private ward=false;
  private direction=new T.Vector3();
  constructor(){super();this.visible=false;}

  show(walls:readonly WallDef[],world:CollisionWorld,camera:T.Camera,ward:boolean,level:number,still:boolean){
    const p=camera.position,look=camera.getWorldDirection(this.direction);
    const count=level>=80?3:1,half=count===3?2.3:.8;
    let best=-Infinity;
    for(const w of walls){
      if(w.breach||Math.max(w.w,w.d)<half*2||w.h<2.3)continue;
      const across=w.w>w.d;
      const side=Math.sign(across?p.z-w.z:p.x-w.x);
      const nx=across?0:side,nz=across?side:0;
      const x=w.x+nx*(w.w/2+.055),z=w.z+nz*(w.d/2+.055);
      const y=floorAt(x+nx*.2,z+nz*.2)+1.65;
      const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);
      if(d<(level<40?8:4)||d>18||Math.abs(p.y-y)>1.4||y-.56<(w.y??0)||y+.56>(w.y??0)+w.h)continue;
      const facing=(dx*look.x+dz*look.z)/d;
      if(facing<.42||-(nx*dx+nz*dz)<d*.4)continue;
      const score=facing-d*.018;
      if(score<=best||!world.clearSegment(p.x,p.y,p.z,dx,y-p.y,dz))continue;
      if(count===3&&[-1,1].some(i=>!world.clearSegment(p.x,p.y,p.z,dx+i*nz*1.55,y-p.y,dz-i*nx*1.55)))continue;
      this.position.set(x,y,z);
      this.rotation.y=Math.atan2(nx,nz);
      best=score;
    }
    if(best===-Infinity)return false;
    if(!this.surface){
      const canvas=document.createElement('canvas');
      canvas.width=160;canvas.height=128;
      this.surface=new T.CanvasTexture(canvas);
      this.surface.colorSpace=T.SRGBColorSpace;
      this.surface.generateMipmaps=false;
      this.surface.minFilter=T.LinearFilter;
      this.glass=new T.MeshBasicMaterial({map:this.surface,toneMapped:false,transparent:true,depthWrite:false});
      for(const x of [0,-1.55,1.55]){
        const pane=new T.Mesh(this.plane,this.glass);
        pane.position.x=x;
        this.add(pane);
      }
    }
    this.children.forEach((c,i)=>c.visible=i<count);
    this.ward=ward;
    this.threshold=count===3?80:level>=60?60:level>=40?40:20;
    this.still=still;
    this.frame=-1;
    this.age=0;
    this.visible=true;
    this.paint();
    return true;
  }

  update(dt:number,camera:T.Camera,level:number,allowed:boolean){
    if(!this.visible)return;
    this.age+=dt;
    const d=camera.position.distanceTo(this.position);
    const turned=this.direction.subVectors(this.position,camera.position).normalize();
    if(!allowed||level<this.threshold||d<2.8||d>22||this.age>(this.threshold===20?3:9)||
      (this.age>.7&&turned.dot(camera.getWorldDirection(this.view))<.15)){
      this.visible=false;
      return;
    }
    this.paint();
  }
  private view=new T.Vector3();

  private paint(){
    const canvas=this.surface!.image as HTMLCanvasElement;
    const ctx=canvas.getContext('2d')!;
    // At saturation the same orderly walks past three identical windows,
    // repeatedly jumping back to the start of the corridor.
    const frame=this.still||this.threshold===40?14:Math.min(31,Math.floor(this.age*8)%(this.threshold===80?32:100));
    if(frame===this.frame)return;
    this.frame=frame;
    const box=(ink:string,x:number,y:number,w:number,h:number)=>{ctx.fillStyle=ink;ctx.fillRect(x,y,w,h);};
    if(this.threshold===20){
      // At low exposure only a shadow crosses existing concrete.
      ctx.clearRect(0,0,160,128);
      const x=frame*9-24;
      ctx.fillStyle='rgba(12,10,13,.52)';
      ctx.beginPath();ctx.ellipse(x,33,11,16,.26,0,Math.PI*2);ctx.fill();
      ctx.beginPath();ctx.moveTo(x-24,128);ctx.lineTo(x-17,53);ctx.lineTo(x-2,42);
      ctx.lineTo(x+19,53);ctx.lineTo(x+27,128);ctx.fill();
      this.surface!.needsUpdate=true;
      return;
    }
    box('#151718',0,0,160,128);
    box('#655f50',2,2,156,124);
    box('#101a1c',5,5,150,118);
    box(this.ward?'#496054':'#574733',10,11,140,97);
    for(let i=0;i<5;i++){
      box('#283333',10+i*32,11,3,97);
      box('#242a27',11,27+i*16,138,1);
    }
    box('#c1caa4',51,16,60,4);
    box('#323a35',63,39,36,69);
    if(this.threshold>=60){
      const x=Math.round(-24+frame*6.5);
      ctx.save();ctx.beginPath();ctx.rect(10,12,140,96);ctx.clip();
      ctx.fillStyle='#111719';
      ctx.beginPath();ctx.ellipse(x,51,10,14,.28,0,Math.PI*2);ctx.fill();
      ctx.beginPath();ctx.moveTo(x-26,108);ctx.lineTo(x-19,71);ctx.lineTo(x-6,63);
      ctx.lineTo(x+5,61);ctx.lineTo(x+19,69);ctx.lineTo(x+25,108);ctx.fill();
      ctx.restore();
    }
    for(let i=0;i<110;i++)box('rgba(10,10,6,.22)',11+i*47%137,12+i*73%85,1,1+i%10);
    for(const x of [43,112])box('#131917',x,9,4,101);
    box('#121b1a',9,59,142,4);
    box('#7c725c',4,108,152,3);
    ctx.font='bold 11px monospace';ctx.fillStyle='#ccc4a8';
    ctx.fillText(this.ward?'OBSERVATION  00':'ISOLATION  13',29,121);
    this.surface!.needsUpdate=true;
  }
  dispose(){this.surface?.dispose();this.glass?.dispose();this.plane.dispose();}
}

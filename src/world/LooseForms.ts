import * as T from 'three';
import {randomStream} from '../core/SeededRandom';
import type {CollisionWorld} from './Collision';
import {floorAt} from './Elevation';

function stationery(){
  const data=new Uint8Array(32*40*4);
  for(let y=0;y<40;y++)for(let x=0;x<32;x++){
    const heading=y>32&&y<37&&x>2&&x<22;
    const print=y>6&&y<31&&y%3===0&&x>2&&x<28-y%7;
    const fold=x===15||y===20;
    data.set(heading?[210,72,22,255]:print?[85,84,73,255]:fold?[181,171,139,255]:[237,225,196,255],(y*32+x)*4);
  }
  const map=new T.DataTexture(data,32,40);
  map.colorSpace=T.SRGBColorSpace;
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.needsUpdate=true;
  return map;
}

// Cosmetic physics has its own stream. Sleeping sheets cost no transform uploads.
export class LooseForms extends T.InstancedMesh<T.PlaneGeometry,T.MeshLambertMaterial>{
  private sheets=Array.from({length:80},()=>({body:new T.Object3D(),v:new T.Vector3(),spin:0,moving:false}));
  private awake=0;
  private office=false;
  constructor(private world:CollisionWorld){
    super(new T.PlaneGeometry(.254,.32).rotateX(-Math.PI/2),
      new T.MeshLambertMaterial({map:stationery(),side:T.DoubleSide}),80);
    this.frustumCulled=false;
    this.receiveShadow=true;
    this.count=0;
    this.instanceMatrix.setUsage(T.DynamicDrawUsage);
  }
  reset(seed:number,office:boolean,ward=false){
    this.office=office;
    this.count=this.awake=0;
    const rand=randomStream(seed^0xF041);
    const centers=ward?[[128,32],[111,29],[146,33]]:office?[[0,2],[-20,-10],[20,10],[0,-10],[-20,11],[20,-11],[0,10],[14,0]]:
      [[0,0],[5,-5],[0,-20],[-25,0],[25,0],[25,-23],[0,19],[-26,18]];
    for(const [cx,cz] of centers)for(let n=0;n<(office?10:6);n++){
      const x=cx+(rand()-.5)*7,z=cz+(rand()-.5)*6;
      if((!office && floorAt(x,z)!==0)||!this.world.clearSegment(x-.18,.08,z-.18,.36,0,.36))continue;
      const sheet=this.sheets[this.count];
      sheet.v.setScalar(0);
      sheet.moving=false;
      sheet.body.position.set(x,.022+rand()*.005,z);
      sheet.body.rotation.set(0,rand()*6.28,0,'YXZ');
      sheet.body.updateMatrix();
      this.setMatrixAt(this.count++,sheet.body.matrix);
    }
    this.instanceMatrix.needsUpdate=true;
  }
  disturb(origin:T.Vector3,radius:number,strength:number){
    let moved=false;
    for(let i=0;i<this.count;i++){
      const s=this.sheets[i],p=s.body.position;
      const d2=p.distanceToSquared(origin);
      if(d2>=radius*radius)continue;
      if(!this.world.clearSegment(p.x,p.y+.05,p.z,origin.x-p.x,origin.y-p.y,origin.z-p.z))continue;
      const d=Math.sqrt(d2),kick=strength*(1-d/radius);
      if(kick<.15)continue;
      const inv=kick/Math.max(.13,d);
      s.v.set((p.x-origin.x)*inv,kick*.78,(p.z-origin.z)*inv);
      s.spin=(i%2?1:-1)*(3+kick);
      if(!s.moving)this.awake++;
      s.moving=moved=true;
    }
    return moved;
  }
  update(dt:number){
    if(!this.awake||dt<=0)return;
    for(let i=0;i<this.count;i++){
      const s=this.sheets[i];
      if(!s.moving)continue;
      const {body,v}=s,p=body.position;
      v.y-=dt*6.4;
      v.multiplyScalar(Math.exp(-dt*1.44));
      const dx=v.x*dt,dz=v.z*dt;
      if((this.office||floorAt(p.x+dx,p.z+dz)===0)&&this.world.clearSegment(p.x,p.y,p.z,dx,v.y*dt,dz)){
        p.x+=dx;p.z+=dz;
      }else{v.x*=-.28;v.z*=-.28;}
      p.y+=v.y*dt;
      body.rotation.y+=dt*s.spin;
      const lift=Math.min(1,Math.max(0,p.y-.022)*5);
      body.rotation.x=lift*Math.sin(body.rotation.y)*.68;
      body.rotation.z=lift*.43;
      if(p.y<=.022){
        p.y=.022+i*.00005;
        s.moving=false;
        this.awake--;
      }
      body.updateMatrix();
      this.setMatrixAt(i,body.matrix);
    }
    this.instanceMatrix.needsUpdate=true;
  }
  override dispose(){
    this.geometry.dispose();
    this.material.map?.dispose();
    this.material.dispose();
    return super.dispose();
  }
}

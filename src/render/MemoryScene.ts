import * as T from 'three';
import {floorAt} from '../world/Elevation';
import {displayWeapon} from '../world/MapBuilder';
import {WEAPONS} from '../entities/weapons';
import {bakeHardware} from '../systems/PhysicalProps';
import type {FacilityMemory,Point} from '../systems/FacilityMemory';

function piece(g:T.Group,color:number,x:number,y:number,z:number,w:number,h:number,d:number,
               shape:T.BufferGeometry=new T.BoxGeometry()){
  const mesh=new T.Mesh(shape,new T.MeshLambertMaterial({color}));
  mesh.position.set(x,y,z);mesh.scale.set(w,h,d);g.add(mesh);
  return mesh;
}

// A collapsed airframe along the edge, below eye level. No nav or collision changes.
function wreck(){
  const g=new T.Group();
  const oxide=0x743622,steel=0x383d39,char=0x18191a;
  piece(g,steel,-.79,.47,0,1.4,.67,.68,new T.SphereGeometry(1,10,6)).rotation.x=.66;
  piece(g,char,-1.52,.59,0,.8,.58,.62,new T.SphereGeometry(1,8,5));
  piece(g,oxide,-1.24,.62,0,.09,1.14,1.22).rotation.z=-.4;
  piece(g,steel,.96,.41,0,2.5,.35,.4).rotation.z=-.17;
  piece(g,oxide,2.05,.53,0,.49,.91,.14).rotation.z=-.32;
  piece(g,0xb89652,1.47,.32,0,.14,.39,.42).rotation.z=-.17;
  for(const side of [-1,1]){
    piece(g,char,-.73,.1,.69*side,2.5,.1,.09).rotation.y=.12*side;
    piece(g,steel,-.68,1.12,.24*side,.86,.22,.33).rotation.z=.14;
    piece(g,char,-.7+side*.94,.73,-side*.55,2.32,.056,.16).rotation.set(0,.52,-side*.52);
    piece(g,char,2.05,.49,side*.14,.08,1.08,.055).rotation.z=side*.8;
  }
  bakeHardware(g);
  return g;
}

function place(obj:T.Object3D,p:Point,offset:number){
  obj.position.set(p.x,floorAt(p.x,p.z)+offset,p.z);
}

export class MemoryScene extends T.Group {
  readonly gun=new T.Group();
  readonly research=new T.Group();
  readonly emergency=new T.PointLight(0xff481c,12,6);
  private readonly hull=wreck();
  private readonly stains=new T.InstancedMesh(new T.CircleGeometry(1,8),
    new T.MeshLambertMaterial({color:0x581713,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),30);
  private model?:ReturnType<typeof displayWeapon>;
  constructor(){
    super();
    piece(this.research,0xd39f50,0,0,0,.35,.042,.24);
    piece(this.research,0xe9dfbf,0,.026,0,.27,.013,.2);
    piece(this.research,0x972b16,.06,.036,0,.053,.009,.23);
    bakeHardware(this.research);
    this.add(this.gun,this.research,this.hull,this.emergency,this.stains);
    this.visible=this.research.visible=false;
  }
  stage(scene:ReturnType<FacilityMemory['scene']>){
    this.visible=!!scene;
    this.research.visible=this.hull.visible=this.emergency.visible=false;
    this.removeModel();
    if(!scene)return;
    const {record:r,trail}=scene;
    if(r.generator)place(this.emergency,r.generator,1.7);
    if(r.wreck){
      place(this.hull,{x:r.wreck.x,z:r.wreck.z-2.61},.05);
      this.hull.visible=true;
    }
    if(r.research){
      place(this.research,{x:r.end.x-.38,z:r.end.z},.06);
      this.research.rotation.y=-.4;
      this.research.visible=true;
    }
    if(r.weapon&&Object.hasOwn(WEAPONS,r.weapon.id)){
      const def=WEAPONS[r.weapon.id];
      const model=this.model=displayWeapon(def);
      model.scale.multiplyScalar(def.model==='pistol'?.36:.76);
      model.rotation.x=-Math.PI/2;
      this.gun.add(model);
      place(this.gun,{x:r.end.x+.36,z:r.end.z},.095);
      this.gun.rotation.y=.84;
    }
    const drop=new T.Object3D(),front=new T.Vector3(0,0,1);
    this.stains.count=0;
    trail.forEach((p,i)=>{
      for(let j=0;j<3;j++){
        const a=17*i+4*j,x=p.x+.11*Math.sin(a),z=p.z+.09*Math.cos(a);
        const normal=new T.Vector3(floorAt(x-.03,z)-floorAt(x+.03,z),.06,
          floorAt(x,z-.03)-floorAt(x,z+.03)).normalize();
        drop.quaternion.setFromUnitVectors(front,normal);drop.rotateZ(a);
        drop.position.set(x,floorAt(x,z)+.012,z);
        const radius=(.12-i*.007)/(1+j);
        drop.scale.set(radius,1.4*radius,1);drop.updateMatrix();
        this.stains.setMatrixAt(this.stains.count++,drop.matrix);
      }
    });
    this.stains.instanceMatrix.needsUpdate=true;
    this.stains.computeBoundingSphere();
  }
  private removeModel(){
    if(!this.model)return;
    this.model.removeFromParent();
    this.model.geometry.dispose();this.model.material.dispose();
    this.model=undefined;
  }
  dispose(){
    this.removeModel();
    this.stains.dispose();
    this.traverse(o=>{
      if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose();}
    });
  }
}

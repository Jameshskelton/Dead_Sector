import * as T from 'three';
import type {Zombie} from '../entities/Zombies';
import {floorAt} from '../world/Elevation';

// A soft grounding shadow works even with hardware shadow maps disabled.
// Instance transforms follow the slope and never join the hit-test hierarchy.
export class ContactShadows extends T.InstancedMesh<T.PlaneGeometry,T.MeshBasicMaterial>{
  private stamp=new T.Object3D();
  private slope=new T.Quaternion();
  private axis=new T.Vector3(0,0,1);
  constructor(){
    const rgba=new Uint8Array(32*32*4);
    for(let i=0;i<1024;i++){
      const r=((i%32-15.5)**2+((i>>5)-15.5)**2)/256;
      rgba.set([14,10,15,Math.round(195*Math.max(0,1-r)**1.7)],4*i);
    }
    const map=new T.DataTexture(rgba,32,32);
    map.magFilter=T.LinearFilter;
    map.needsUpdate=true;
    super(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),
      new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}),160);
    this.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.count=0;
    this.frustumCulled=false;
  }
  refresh(actors:readonly Zombie[],camera:T.Camera,office:boolean){
    this.count=0;
    for(const z of actors){
      if(!z.active||z.spawnY<-.35||!z.parts.root.visible||z.pos.distanceToSquared(camera.position)>32*32)continue;
      const {x,z:depth}=z.pos;
      const y=office?0:floorAt(x,depth);
      if(Math.abs(z.pos.y-y)>.5)continue;
      const grade=office?0:(floorAt(x+.18,depth)-floorAt(x-.18,depth))/.36;
      if(Math.abs(grade)>1)continue;
      const prone=z.state==='dormant'||z.state==='dying'||z.trauma.down||z.def.isCrawler;
      const size=z.def.scale;
      this.stamp.position.set(x,y+.013,depth);
      this.stamp.scale.set(1.29*size,1,(prone?2.56:1.17)*size);
      this.stamp.rotation.set(0,z.yaw,0);
      this.stamp.quaternion.premultiply(this.slope.setFromAxisAngle(this.axis,Math.atan(grade)));
      if(!office){
        const dz=(floorAt(x,depth+.18)-floorAt(x,depth-.18))/.36;
        if(dz)this.stamp.quaternion.premultiply(this.slope.setFromAxisAngle(this.axis.set(1,0,0),-Math.atan(dz)));
        this.axis.set(0,0,1);
      }
      this.stamp.updateMatrix();
      this.setMatrixAt(this.count++,this.stamp.matrix);
      if(this.count===160)break;
    }
    this.visible=this.count>0;
    if(this.visible){
      this.instanceMatrix.clearUpdateRanges();
      this.instanceMatrix.addUpdateRange(0,this.count*16);
      this.instanceMatrix.needsUpdate=true;
    }
  }
  override dispose(){
    this.geometry.dispose();
    this.material.map?.dispose();
    this.material.dispose();
    return super.dispose();
  }
}

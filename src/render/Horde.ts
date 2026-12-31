import * as THREE from 'three';
import type {CollisionWorld} from '../world/Collision';
import {floorAt} from '../world/Elevation';
import type {Zombie} from '../entities/Zombies';

// Extrapolate only the last real stride. Stop before cover and abrupt drops.
// This writes into render scratch space, never into the actor or its rig.
export function forecastStride(z:Zombie,seconds:number,world:CollisionWorld,out:THREE.Vector3){
  out.set(0,0,0);
  if(z.trauma.down||z.mind.pattern||(z.state!=='wander'&&z.state!=='pursue'&&z.state!=='search'))return;
  const {x,y,z:depth}=z.pos;
  const dx=x-z.prevPos.x,dz=depth-z.prevPos.z;
  const stride=Math.hypot(dx,dz);
  if(stride<.0001||stride>.8)return;
  const speed=z.state==='wander'?.42:z.def.speed*z.basePace*z.speedMod;
  const travel=Math.min(7,seconds*speed);
  const start=floorAt(x,depth);
  for(let n=1;n<=5;n++){
    const a=dx/stride*travel*n/5,b=dz/stride*travel*n/5;
    const rise=floorAt(x+a,depth+b)-start;
    if(Math.abs(rise-out.y)>.8||!world.clearSegment(x,y+.9,depth,a,rise,b))break;
    out.set(a,rise,b);
  }
}

// Keep the articulated hierarchy for gameplay and ray tests. Only the render
// pass borrows its transforms. Bosses retain their own materials and effects.
export class Horde extends THREE.Group {
  private batches=new Map<string,THREE.InstancedMesh>();
  private hidden:THREE.Group[]=[];
  private frustum=new THREE.Frustum();
  private projection=new THREE.Matrix4();
  private bounds=new THREE.Sphere(new THREE.Vector3(),2.5);
  private offset=new THREE.Vector3();
  private shifted=new THREE.Matrix4();
  private pack=(mesh:THREE.Object3D)=>{
    if(!(mesh instanceof THREE.Mesh)) return;
    const mat=mesh.material as THREE.MeshLambertMaterial;
    const key=mesh.geometry.id+':'+(mat.map?.id??-1)+':'+mat.emissive.getHex();
    let batch=this.batches.get(key);
    if(!batch){
      const base=mat.clone();
      base.color.set(0xffffff);
      // Facial features and fingers share the same low-poly detail mesh.
      batch=new THREE.InstancedMesh(mesh.geometry,base,mesh.geometry.type==='IcosahedronGeometry'?8192:4096);
      batch.count=0;
      batch.frustumCulled=false;
      batch.receiveShadow=true;
      batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.batches.set(key,batch);
      this.add(batch);
    }
    if(!this.offset.lengthSq()){
      batch.setMatrixAt(batch.count,mesh.matrixWorld);
      batch.setColorAt(batch.count++,mat.color);
      return;
    }
    const matrix=this.shifted.copy(mesh.matrixWorld);
    matrix.elements[12]+=this.offset.x;
    matrix.elements[13]+=this.offset.y;
    matrix.elements[14]+=this.offset.z;
    batch.setMatrixAt(batch.count,matrix);
    batch.setColorAt(batch.count++,mat.color);
  };

  prepare(actors:readonly Zombie[],camera:THREE.Camera,bodies?:readonly THREE.Group[],seconds=0,world?:CollisionWorld){
    this.offset.set(0,0,0);
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const batch of this.batches.values()) batch.count=0;
    for(const actor of actors){
      const root=actor.parts.root;
      if(!actor.active||actor.def.isBoss||!root.visible) continue;
      if(seconds&&world)forecastStride(actor,seconds,world,this.offset);
      this.bounds.center.copy(root.position).add(this.offset);
      this.bounds.center.y+=1;
      if(this.frustum.intersectsSphere(this.bounds)){
        // Fall back to individual meshes for extraordinary debug hordes.
        if(this.hidden.length>=160) continue;
        root.updateWorldMatrix(true,true);
        root.traverseVisible(this.pack);
      }
      this.hidden.push(root);
      root.visible=false;
    }
    this.offset.set(0,0,0);
    // The three resting echoes share the same geometry and materials as the horde.
    if(bodies)for(const root of bodies){
      if(!root.visible)continue;
      root.updateWorldMatrix(true,true);
      this.bounds.center.setFromMatrixPosition(root.matrixWorld);
      if(this.frustum.intersectsSphere(this.bounds))root.traverseVisible(this.pack);
      this.hidden.push(root);
      root.visible=false;
    }
    for(const batch of this.batches.values()){
      batch.visible=batch.count>0;
      if(!batch.visible) continue;
      for(const attribute of [batch.instanceMatrix,batch.instanceColor!]){
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0,batch.count*attribute.itemSize);
        attribute.needsUpdate=true;
      }
    }
  }

  restore(){
    for(const root of this.hidden) root.visible=true;
    this.hidden.length=0;
  }

  dispose(){
    for(const batch of this.batches.values()){
      batch.dispose();
      (batch.material as THREE.Material).dispose();
    }
  }
}

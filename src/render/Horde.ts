import * as THREE from 'three';
import type {Zombie} from '../entities/Zombies';

// Keep the articulated hierarchy for gameplay and ray tests. Only the render
// pass borrows its transforms. Bosses retain their own materials and effects.
export class Horde extends THREE.Group {
  private batches=new Map<string,THREE.InstancedMesh>();
  private hidden:THREE.Group[]=[];
  private frustum=new THREE.Frustum();
  private projection=new THREE.Matrix4();
  private bounds=new THREE.Sphere(new THREE.Vector3(),2.5);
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
    batch.setMatrixAt(batch.count,mesh.matrixWorld);
    batch.setColorAt(batch.count++,mat.color);
  };

  prepare(actors:readonly Zombie[],camera:THREE.Camera,bodies?:readonly THREE.Group[]){
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const batch of this.batches.values()) batch.count=0;
    for(const actor of actors){
      const root=actor.parts.root;
      if(!actor.active||actor.def.isBoss||!root.visible) continue;
      this.bounds.center.copy(root.position);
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

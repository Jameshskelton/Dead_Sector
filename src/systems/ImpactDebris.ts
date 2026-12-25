import * as THREE from 'three';
import { floorAt } from '../world/Elevation';

// Clone only the struck limb, sharing geometry/materials with the pooled actor.
export class ImpactDebris extends THREE.Group {
  private fragments:{mesh:THREE.Object3D;velocity:THREE.Vector3;age:number}[]=[];
  reset(){this.clear();this.fragments.length=0;}

  release(part:THREE.Object3D,dir:THREE.Vector3){
    if(this.fragments.length>=16) this.remove(this.fragments.shift()!.mesh);
    part.updateWorldMatrix(true,false);
    const mesh=part.clone();
    part.matrixWorld.decompose(mesh.position,mesh.quaternion,mesh.scale);
    part.visible=false;
    this.add(mesh);
    const velocity=dir.clone().multiplyScalar(3);
    velocity.y+=2.1;
    this.fragments.push({mesh,velocity,age:0});
  }

  step(dt:number){
    for(let i=this.fragments.length-1;i>=0;i--){
      const f=this.fragments[i],p=f.mesh.position;
      f.age+=dt;
      f.velocity.y-=15*dt;
      p.addScaledVector(f.velocity,dt);
      const ground=floorAt(p.x,p.z)+0.12;
      if(p.y<=ground){
        p.y=ground;
        f.velocity.multiplyScalar(0.55);
        f.velocity.y=Math.abs(f.velocity.y)*0.4;
        f.mesh.rotation.x=Math.PI/2;
      } else {
        f.mesh.rotateX(7*dt);
        f.mesh.rotateY(3*dt);
      }
      if(f.age>2.5){
        this.remove(f.mesh);
        this.fragments.splice(i,1);
      }
    }
  }
}

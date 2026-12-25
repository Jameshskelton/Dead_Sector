import * as T from 'three';
import {safePickup} from './RunLayout';
import {floorAt} from './Elevation';
import type {NavigationGrid} from '../systems/Navigation';
import type {ZombieSystem} from '../entities/Zombies';

// A body extends two metres behind its feet. Test the full footprint, not
// just the pivot, and never materialize it in the player's view.
export function dormantSite(camera:T.Camera,nav:NavigationGrid,horde:ZombieSystem,random:()=>number){
  camera.updateMatrixWorld();
  const view=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  const body=new T.Sphere(new T.Vector3(),1.3);
  for(let i=0;i<64;i++){
    const angle=random()*Math.PI*2,d=8+random()*15;
    const x=camera.position.x+Math.sin(angle)*d,z=camera.position.z+Math.cos(angle)*d;
    const yaw=random()*Math.PI*2,dx=-Math.sin(yaw),dz=-Math.cos(yaw);
    const y=floorAt(x,z);
    body.center.set(x+dx,y+.2,z+dz);
    if(view.intersectsSphere(body)||horde.nearby(x,z,3)>0)continue;
    if([0,.5,1,1.5,2].every(t=>floorAt(x+t*dx,z+t*dz)===y && safePickup(nav,x+t*dx,z+t*dz)))
      return {x,z,yaw};
  }
}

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

// Use the shadowed, reachable side of solid vehicles and furniture. Their
// collision extends to the floor, so never put an actor inside the prop.
export function coverSite(camera:T.Camera,nav:NavigationGrid,horde:ZombieSystem,random:()=>number,
  props:readonly {x:number;z:number;hx:number;hz:number;rot:number;top?:number}[]){
  camera.updateMatrixWorld();
  const view=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  const body=new T.Sphere(new T.Vector3(),1.75);
  const first=Math.floor(random()*props.length);
  for(let i=0;i<props.length;i++){
    const p=props[(first+i)%props.length];
    if(Math.max(p.hx,p.hz)<.8||(p.top??1)<.45)continue;
    const dx=p.x-camera.position.x,dz=p.z-camera.position.z,d=Math.hypot(dx,dz);
    if(d<11||d>25)continue;
    const c=Math.abs(Math.cos(p.rot)),s=Math.abs(Math.sin(p.rot));
    const offset=Math.min((p.hx*c+p.hz*s+1.65)*d/Math.abs(dx),(p.hz*c+p.hx*s+1.65)*d/Math.abs(dz));
    const x=p.x+dx/d*offset,z=p.z+dz/d*offset,y=floorAt(x,z);
    body.center.set(x,y+.64,z);
    if(view.intersectsSphere(body)||horde.nearby(x,z,3)||!safePickup(nav,x,z))continue;
    // A prone body lies parallel to the cover.
    const yaw=Math.atan2(dz,-dx);
    if([.5,1,1.5,2].every(t=>safePickup(nav,x-t*Math.sin(yaw),z-t*Math.cos(yaw))&&
       floorAt(x-t*Math.sin(yaw),z-t*Math.cos(yaw))===y))return {x,z,yaw};
  }
}

import {floorAt} from '../world/Elevation';
import type {CollisionWorld} from '../world/Collision';
import * as THREE from 'three';
import { OUTPOST_13, type SpawnDef } from '../world/MapData';
import { CELL_SIZE, IMPASSABLE, type NavigationGrid } from './Navigation';
import { chooseApproach, type Director } from './Director';
import type { ZombieSystem } from '../entities/Zombies';

// Exterior lanes inside the perimeter shorten the walk between bursts.
// Never seed the starting courtyard, tunnels, or a room behind a locked door.
export const sites = [...OUTPOST_13.spawns,
  {x:-16,z:-16},{x:16,z:-17},{x:0,z:-35},{x:42,z:-12},
  {x:-43,z:4},{x:42,z:6},{x:-42,z:28},{x:42,z:17},
  {x:-50,z:27},{x:50,z:27},{x:-50,z:-27},{x:50,z:-27},
  {x:-43,z:-21},{x:0,z:38.5},{x:38,z:32},{x:32,z:9.5},
];

export class Approaches {
  constructor(private random = Math.random){}
  private frustum = new THREE.Frustum();
  private matrix = new THREE.Matrix4();
  private volume = new THREE.Sphere(new THREE.Vector3(), 3);
  private anchor?: SpawnDef;
  private group=0;

  reset() { this.anchor = undefined; this.group=0; }

  pick(camera:THREE.Camera, nav:NavigationGrid, zombies:ZombieSystem, director:Director,anchors=sites,world?:CollisionWorld) {
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const candidates = anchors.map(({x,z}) => {
      const index = nav.cellIndex(x,z);
      const path = index < 0 || nav.blocked[index] || nav.dist[index] === IMPASSABLE
        ? Infinity : nav.dist[index]*CELL_SIZE;
      // Includes the full boss silhouette, not just the point at its feet.
      const y=floorAt(x,z)+1;
      this.volume.center.set(x,y,z);
      // A wide FOV from a corner can include every distant anchor. The reserve
      // on the opposite side is behind a continuous 4.5 m perimeter wall.
      const eye=camera.position;
      const screened = world ? !world.clearSegment(eye.x,eye.y,eye.z,x-eye.x,y-eye.y,z-eye.z)
        : Math.abs(x) === 50 && x*camera.position.x <= 0 &&
        z*camera.position.z >= 0 && camera.position.y <= 6.5;
      return {x,z,path,visible:!screened && this.frustum.intersectsSphere(this.volume),
        occupied:zombies.nearby(x,z,2.2)>0};
    });
    // Reset the approach after a small cluster, preserving a single
    // concentrated front during Horde encounters until the player camps.
    const spread=director.spread||(director.encounter!=='Horde'&&this.group>=3);
    const next=chooseApproach(candidates,camera.position,director.targetDistance,this.anchor,spread,this.random);
    if(next)this.group=spread?1:this.group+1;
    if (next && (!this.anchor || director.spread || director.encounter !== 'Horde')) this.anchor = next;
    return next;
  }
}

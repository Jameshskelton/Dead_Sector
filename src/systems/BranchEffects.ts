import * as THREE from 'three';
import type { Shot } from '../entities/WeaponSystem';
import type { ZombieSystem } from '../entities/Zombies';
import type { CollisionWorld } from '../world/Collision';
import type { ParticleSystem } from './Particles';
import { branchColor } from './Progression';

// Secondary hits never trigger another branch. This also prevents infinite arcs.
export function spreadImpact(shot:Shot, id:number, point:THREE.Vector3, damage:number,
  enemies:ZombieSystem, world:CollisionWorld, particles:ParticleSystem) {
  const branch = shot.branch;
  if (!branch || branch === 'fire') return;
  const arc = branch === 'arc';
  const candidates: {id:number; target:THREE.Vector3; distance:number}[] = [];
  for (const hb of enemies.getHitboxes()) {
    if (hb.id === id) continue;
    for (const part of arc ? [hb.body[0]] : [hb.head,...hb.body]) {
      const target = new THREE.Vector3(part.x,part.y,part.z);
      const delta = target.clone().sub(point);
      const along = delta.dot(shot.dir);
      if (arc ? delta.lengthSq()>25 : along<=0 || along>40 ||
          delta.lengthSq()-along*along > (part === hb.head ? 0.24 : hb.radius)**2) continue;
      if (!world.clearSegment(point.x,point.y,point.z,delta.x,delta.y,delta.z)) continue;
      candidates.push({id:hb.id,target,distance:delta.lengthSq()});
      break;
    }
  }
  candidates.sort((a,b)=>a.distance-b.distance);
  for (const hit of candidates.slice(0,arc ? 2 : 1)) {
    const end = hit.target;
    enemies.damage(hit.id,damage*(arc ? 0.4 : 0.65),false,point.x,point.z);
    let from = point;
    const steps = arc ? 4 : 1;
    for (let i=1;i<=steps;i++) {
      const to = point.clone().lerp(end,i/steps);
      if (i<steps) to.y += i%2 ? 0.19 : -0.19;
      particles.tracer(from.x,from.y,from.z,to.x,to.y,to.z,branchColor(branch));
      from = to;
    }
    particles.impactSparks(end.x,end.y,end.z,0,1,0);
  }
}

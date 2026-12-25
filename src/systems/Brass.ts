import { floorAt } from '../world/Elevation';
import * as THREE from 'three';

// One draw call, fixed storage even during sustained machine gun fire.
export class Brass {
  private mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.009, 0.009, 0.038, 8),
    new THREE.MeshStandardMaterial({color: 0xe6ab48, metalness: 0.45, roughness: 0.35}), 48);
  private pool = Array.from({length: 48}, () => ({
    body: new THREE.Object3D(), velocity: new THREE.Vector3(), age: 0
  }));
  private cursor = 0;
  constructor(scene: THREE.Scene) {
    this.mesh.count = 0;
    this.mesh.name = 'brass';
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.mesh);
  }

  reset() { this.cursor = this.mesh.count = 0; }

  eject(position: THREE.Vector3, velocity: THREE.Vector3) {
    const shell = this.pool[this.cursor++ % this.pool.length];
    shell.age = 0;
    shell.body.position.copy(position);
    shell.velocity.copy(velocity).multiplyScalar(0.65 + Math.random() * 0.25);
    this.mesh.count = Math.min(this.cursor, this.pool.length);
  }

  update(dt: number) {
    if (!dt) return;
    for (let i = 0; i < this.mesh.count; i++) {
      const {body, velocity, age} = this.pool[i];
      if (age > 2) continue;
      this.pool[i].age += dt;
      velocity.y -= dt * 9.81;
      body.position.addScaledVector(velocity, dt);
      body.rotation.set(age * 14, age * 10, age * 22);
      const ground = floorAt(body.position.x,body.position.z) + 0.024;
      if (body.position.y < ground) {
        body.position.y = ground;
        velocity.multiplyScalar(0.42);
        velocity.y *= -1;
        body.rotation.set(0, i * 7, Math.PI / 2);
        if (velocity.y < 0.35) this.pool[i].age = 3;
      }
      body.updateMatrix();
      this.mesh.setMatrixAt(i, body.matrix);
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

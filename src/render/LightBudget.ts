import * as THREE from 'three';
import type {GraphicsPreset} from '../core/Settings';

// WebGL specializes shaders for the number of lights. Keep the count stable
// when doors open, pickups expire, or a muzzle flash briefly lights a room.
export class LightBudget {
  private sources:THREE.PointLight[]=[];
  private eye=new THREE.Vector3();
  private point=new THREE.Vector3();
  private collect=(node:THREE.Object3D)=>{
    if(!(node instanceof THREE.PointLight)) return;
    node.getWorldPosition(this.point);
    const distance=this.point.distanceTo(this.eye);
    const reach=node.distance||20;
    const priority=node.intensity/(2+distance*distance)*Math.min(1,reach/(1+distance));
    // Authored emergency fixtures are the visual answer to power loss and must
    // survive competition with decorative practicals.
    node.userData.priority=priority*(node.userData.emergency?2.4:1)*(node.userData.selected?1.18:1);
    this.sources.push(node);
  };

  prepare(scene:THREE.Scene,camera:THREE.Camera,preset:GraphicsPreset){
    const count={low:4,medium:6,high:9,ultra:14}[preset];
    camera.getWorldPosition(this.eye);
    scene.traverseVisible(this.collect);
    this.sources.sort((a,b)=>b.userData.priority-a.userData.priority);
    for(let i=0;i<this.sources.length;i++){
      const light=this.sources[i];
      light.userData.selected=light.visible=i<count;
    }
  }

  restore(){
    for(const light of this.sources) light.visible=true;
    this.sources.length=0;
  }
}

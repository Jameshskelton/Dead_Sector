import * as THREE from 'three';
import type {GraphicsPreset} from '../core/Settings';

// WebGL specializes shaders for the number of lights. Keep the count stable
// when doors open, pickups expire, or a muzzle flash briefly lights a room.
export class LightBudget {
  private sources:THREE.PointLight[]=[];
  private eye=new THREE.Vector3();
  private point=new THREE.Vector3();
  private scene?:THREE.Scene;
  private lights=new Set<THREE.PointLight>();
  private added=({child}:{child:THREE.Object3D})=>this.index(child);
  private removed=({child}:{child:THREE.Object3D})=>this.unindex(child);

  // Three dispatches child events on the immediate parent only. Register once
  // per subtree, including hidden branches that can be revealed later.
  private index(node:THREE.Object3D){
    if(node instanceof THREE.PointLight)this.lights.add(node);
    node.addEventListener('childadded',this.added);
    node.addEventListener('childremoved',this.removed);
    for(const child of node.children)this.index(child);
  }

  private unindex(node:THREE.Object3D){
    if(node instanceof THREE.PointLight)this.lights.delete(node);
    node.removeEventListener('childadded',this.added);
    node.removeEventListener('childremoved',this.removed);
    for(const child of node.children)this.unindex(child);
  }

  dispose(){
    this.restore();
    if(this.scene)this.unindex(this.scene);
    this.scene=undefined;
  }

  private collect(node:THREE.PointLight){
    for(let parent:THREE.Object3D|null=node;parent;parent=parent.parent){
      if(!parent.visible)return;
      if(parent===this.scene)break;
    }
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
    if(this.scene!==scene){
      this.dispose();
      this.scene=scene;
      this.index(scene);
    }
    for(const light of this.lights)this.collect(light);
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

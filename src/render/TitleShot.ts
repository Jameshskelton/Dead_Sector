import * as THREE from 'three';
import {buildCorpse} from '../entities/Corpse';

// A separate lens leaves player aim, weapon visibility and spawn untouched.
export class TitleShot extends THREE.Group {
  readonly lens=new THREE.PerspectiveCamera(48,1,.05,220);
  private subject=buildCorpse('shambler',5);
  private elapsed=0;
  constructor(){
    super();
    this.lens.position.set(0,1.61,7);
    this.add(this.subject.root);
    const key=new THREE.PointLight(0xff7134,1.9,3);
    const rim=new THREE.PointLight(0x86dad4,3.8,3);
    key.position.set(-.57,1.94,.45);
    rim.position.set(.4,2.28,-.46);
    this.add(key,rim);
    this.subject.armL.rotation.x=-.32;
    this.subject.armR.rotation.x=-.54;
    this.subject.root.rotation.order='YXZ';
    this.visible=false;
  }
  frame(aspect:number,dt:number){
    if(aspect!==this.lens.aspect){
      this.lens.aspect=aspect;
      this.lens.updateProjectionMatrix();
    }
    this.elapsed+=dt;
    this.position.set(.238*aspect,0,5.96);
    this.subject.root.rotation.set(.037,-.61+.055*Math.sin(this.elapsed*.52),-.068);
    this.subject.head.rotation.set(.02,-.08,.15+.035*Math.sin(this.elapsed*1.17));
    this.subject.root.position.y=.016*Math.sin(this.elapsed*1.55);
    return this.lens;
  }
}

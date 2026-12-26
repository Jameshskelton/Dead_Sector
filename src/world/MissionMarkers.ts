import * as THREE from 'three';
import {pad as depot} from '../systems/Operation';
import {floorAt} from './Elevation';

export class MissionMarkers extends THREE.Group {
  private beacon = new THREE.Group();
  constructor(pad=depot) {
    super();
    const paint=new THREE.MeshBasicMaterial({color:0xffe0a1,side:THREE.DoubleSide});
    const ring=new THREE.Mesh(new THREE.RingGeometry(2.72,2.95,64),paint);
    ring.rotation.x=-Math.PI/2;
    ring.position.set(pad.x,floorAt(pad.x,pad.z)+.03,pad.z);
    this.add(ring);
    for (const x of [-1,0,1]) {
      const stripe=new THREE.Mesh(new THREE.BoxGeometry(x?0.4:2,0.02,x?3.4:0.4),paint);
      stripe.position.set(pad.x+x,floorAt(pad.x,pad.z)+.04,pad.z);
      this.add(stripe);
    }
    const glow=new THREE.MeshBasicMaterial({color:0x64ffce});
    const marker=new THREE.Mesh(new THREE.OctahedronGeometry(0.32),glow);
    marker.position.y=1.65;
    const base=new THREE.Mesh(new THREE.TorusGeometry(0.75,0.045,6,32),glow);
    base.rotation.x=Math.PI/2;
    this.beacon.add(marker,base);
    this.add(this.beacon);
    this.visible=false;
  }
  track(target?:{x:number;z:number}) {
    this.beacon.visible=!!target;
    if (target) this.beacon.position.set(target.x,floorAt(target.x,target.z)+0.09,target.z);
  }
}

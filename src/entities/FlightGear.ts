import * as T from 'three';
import type {PartRefs} from './Corpse';

// Rescue flight helmet, smoked visor, oxygen hose and a broken harness.
const shell=new T.SphereGeometry(1,10,7);
const band=new T.BoxGeometry();
const hose=new T.TubeGeometry(new T.CatmullRomCurve3([
  new T.Vector3(0,1.69,.27),new T.Vector3(.15,1.53,.37),
  new T.Vector3(.34,1.23,.3),new T.Vector3(.27,1.04,.1)
]),12,.033,6);
const olive=new T.MeshStandardMaterial({color:0x777766,roughness:.74,flatShading:true});
const glass=new T.MeshStandardMaterial({color:0x242328,roughness:.18,metalness:.5});
const orange=new T.MeshLambertMaterial({color:0xa55226});
const signal=new T.MeshBasicMaterial({color:0xff4058});
export function flightGear(parts:PartRefs){
  const {head,root}=parts;
  function put(p:T.Object3D,g:T.BufferGeometry,m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number){
    const part=new T.Mesh(g,m);
    part.position.set(x,y,z);
    part.scale.set(w,h,d);
    if(p===head)part.userData.headshot=true;
    p.add(part);
    return part;
  }
  put(head,shell,olive,0,.084,0,.22,.198,.233);
  put(head,shell,glass,0,.033,.127,.211,.113,.157);
  put(head,shell,olive,0,-.095,.164,.095,.088,.102);
  put(head,band,signal,.038,.028,.279,.098,.012,.009);
  for(const s of [-1,1]){
    put(head,shell,glass,s*.195,0,0,.055,.118,.105);
    put(root,band,orange,s*.165,1.32,.257,.087,.67,.064).rotation.z=-s*.19;
    put(root,band,olive,s*.168,1.32,.291,.112,.097,.035);
  }
  put(root,hose,glass,0,0,0,1,1,1);
}

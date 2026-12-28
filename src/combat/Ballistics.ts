import * as T from 'three';
import type {WeaponModelKind} from '../entities/weapons';
import type {CollisionWorld} from '../world/Collision';

type Strike=ReturnType<CollisionWorld['raycast']>;

// One secondary segment at most. Thickness is measured along the shot,
// so even a penetrable panel stops a round fired lengthwise.
export function continuation(kind:WeaponModelKind,hit:Strike,dir:T.Vector3){
  if(!hit.normal || hit.dist<=0)return;
  const rifle=kind==='rifle'||kind==='ak'||kind==='marksman'||kind==='lmg';
  if(hit.material==='wood' && hit.id && rifle && hit.thickness!==undefined){
    const limit=kind==='marksman'?2.5:1.65;
    if(hit.thickness<=limit)return {dir,energy:.76-.35*hit.thickness/limit,ignore:hit.id};
  }
  if(hit.material==='metal' && kind!=='shotgun'){
    const n=new T.Vector3().copy(hit.normal);
    if(Math.abs(n.dot(dir))<.29)return {dir:dir.clone().reflect(n),energy:.36,ignore:undefined};
  }
}

export function rangeFactor(kind:WeaponModelKind,meters:number){
  const start=kind==='shotgun'?7:kind==='pistol'||kind==='smg'?15:kind==='marksman'?70:35;
  return 1-T.MathUtils.smoothstep(meters,start,start*3)*(kind==='shotgun'?.75:.35);
}

// Fixed-size instance buffer for marks on permanent geometry.
export class ImpactMarks extends T.InstancedMesh {
  private cursor=0;
  private stamp=new T.Object3D();
  private axis=new T.Vector3(0,0,1);
  constructor(){
    super(new T.CircleGeometry(.038,7),new T.MeshBasicMaterial({color:0x191612}),192);
    this.frustumCulled=false;
    this.count=0;
  }
  addMark(p:T.Vector3,normal:{x:number;y:number;z:number}){
    const n=new T.Vector3().copy(normal);
    this.stamp.position.copy(p).addScaledVector(n,.009);
    this.stamp.quaternion.setFromUnitVectors(this.axis,n);
    this.stamp.updateMatrix();
    this.setMatrixAt(this.cursor,this.stamp.matrix);
    this.cursor=(this.cursor+1)%this.instanceMatrix.count;
    this.count=Math.min(this.instanceMatrix.count,this.count+1);
    this.instanceMatrix.needsUpdate=true;
  }
  reset(){this.count=this.cursor=0;}
}

import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const scene=new T.Scene(), solids=[];
export const iron=0x454845, black=0x141c20, white=0xe5dfbf, gold=0xe6a237, oxide=0x9d482d;
const vec=(p)=>new T.Vector3(...p);
export function part(name,origin,rotation){
  const frame=new T.Matrix4().makeRotationFromEuler(new T.Euler(...rotation,'YXZ')).setPosition(vec(origin));
  const buckets=new Map();
  function add(geom,color,finish){
    const g=geom.index?geom.toNonIndexed():geom;
    const p=g.attributes.position, uv=g.attributes.uv, normals=g.attributes.normal;
    const rgb=[], tint=new T.Color(color);
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      // Dominant-axis UV projection in asset space, one repeat per 2.6 metres.
      const ny=Math.abs(normals.getY(i)),nx=Math.abs(normals.getX(i));
      uv.setXY(i,(nx>.71?z:x)/2.6,(ny>.71?z:y)/2.6);
      const ao=Math.min(1,.46+Math.max(0,y)*.65)*(1+.29*normals.getY(i));
      rgb.push(tint.r*ao,tint.g*ao,tint.b*ao);
    }
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    if(!buckets.has(finish)) buckets.set(finish,[]);
    buckets.get(finish).push(g);
  }
  function box(c,x,y,z,w,h,d,r=[0,0,0],m='enamel'){
    add(new T.BoxGeometry(w,h,d).applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...r))).translate(x,y,z),c,m);
  }
  function rod(c,a,b,r,end=r,m='enamel',segments=8){
    const start=vec(a),delta=vec(b).sub(start),mid=start.clone().addScaledVector(delta,.5);
    const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());
    add(new T.CylinderGeometry(end,r,vec(b).distanceTo(start),segments).applyQuaternion(q).translate(...mid),c,m);
  }
  function panel(c,a,b,d,e,m='enamel'){
    const g=new T.BufferGeometry();
    const points=e===null?[...a,...b,...d]:[...a,...b,...d,...a,...d,...e];
    g.setAttribute('position',new T.Float32BufferAttribute(points,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(points.length/3*2),2));
    g.computeVertexNormals();
    add(g,c,m);
  }
  function deck(l,r,n,s,y,c,m,shade,ceiling=false){
    const g=new T.PlaneGeometry(r-l,s-n,Math.ceil((r-l)*1.6),Math.ceil((s-n)*1.6));
    g.rotateX(ceiling?Math.PI/2:-Math.PI/2);
    g.translate((l+r)/2,y,(n+s)/2);
    add(g,c,m);
    const {position:p,color}=buckets.get(m).at(-1).attributes;
    const tint=new T.Color(c);
    for(let i=0;i<p.count;i++){
      const v=shade(p.getX(i),p.getZ(i));
      color.setXYZ(i,tint.r*v,tint.g*v,tint.b*v);
    }
  }
  function solid(x,y,z,w,h,d){
    const bounds=new T.Box3().setFromCenterAndSize(vec([x,y,z]),vec([w,h,d])).applyMatrix4(frame);
    const {min:a,max:b}=bounds;
    solids.push({minX:a.x,maxX:b.x,minY:a.y,maxY:b.y,minZ:a.z,maxZ:b.z});
  }
  function finish(){
    const group=new T.Group();
    group.name=name;
    group.applyMatrix4(frame);
    for(const [key,list] of buckets){
      const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.84});
      mat.name=key;
      const mesh=new T.Mesh(mergeGeometries(list),mat);
      mesh.name=name+'_'+key;
      group.add(mesh);
    }
    scene.add(group);
  }
  return {box,rod,panel,solid,deck,finish};
}

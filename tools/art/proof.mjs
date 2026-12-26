// Offline, unlit asset inspection. This deliberately excludes game lighting and FX.
import {build} from 'esbuild';
import {readFileSync,mkdirSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {png} from './surfaces.mjs';
const glb=readFileSync('public/art/court.glb');
const {scene}=await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.length),'');
scene.traverse(node=>{
  if(node.isMesh&&node.geometry.index)node.geometry=node.geometry.toNonIndexed();
});
const slab=new T.Mesh(new T.PlaneGeometry(25,21,16,16).toNonIndexed(),new T.MeshBasicMaterial());
slab.material.name='apron';
slab.rotation.x=-Math.PI/2;
scene.add(slab);
scene.updateMatrixWorld();
const maps={};
// Read the single, unfiltered IDAT chunk produced by surfaces.mjs.
for(const key of ['apron','enamel','masonry','zinc','tread','fabric','porcelain','parquet']){
  const bytes=readFileSync('public/art/'+key+'.png');
  maps[key]={size:bytes.readUInt32BE(16),data:inflateSync(bytes.subarray(41,41+bytes.readUInt32BE(33)))};
}
mkdirSync('artifacts',{recursive:true});
function render(name,eye,focus,fov){
  const w=960,h=540;
  const cam=new T.PerspectiveCamera(fov,w/h,.03,80);
  cam.position.set(...eye);
  cam.lookAt(...focus);
  cam.updateMatrixWorld();
  const depth=new Float32Array(w*h),colors=new Uint8ClampedArray(w*h*3);
  cam.frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
  scene.traverse(obj=>{
    if(!obj.visible||!obj.isMesh||obj.isInstancedMesh||obj.material.transparent)return;
    if(!cam.frustum.intersectsObject(obj))return;
    const {position,uv,color,normal}=obj.geometry.attributes;
    const tex=maps[obj.material.name];
    const view=cam.matrixWorldInverse.clone().multiply(obj.matrixWorld);
    function vertex(i){
      const p=new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(view);
      return {p,u:uv.getX(i),v:uv.getY(i)};
    }
    function project({p,u,v}){
      const z=-1/p.z;
      p.applyMatrix4(cam.projectionMatrix);
      return {x:(p.x+1)*w/2,y:(1-p.y)*h/2,z,u:u*z,v:v*z};
    }
    for(let i=0;i<position.count;i+=3){
      const tri=[vertex(i),vertex(i+1),vertex(i+2)],clipped=[];
      for(let k=0;k<3;k++){
        const a=tri[k],b=tri[(k+1)%3],near=-cam.near;
        if(a.p.z<near)clipped.push(a);
        if((a.p.z<near)!==(b.p.z<near)){
          const t=(near-a.p.z)/(b.p.z-a.p.z);
          clipped.push({p:a.p.clone().lerp(b.p,t),u:a.u+(b.u-a.u)*t,v:a.v+(b.v-a.v)*t});
        }
      }
      const projected=clipped.map(project);
      for(let k=2;k<projected.length;k++)raster(i,projected[0],projected[k-1],projected[k]);
    }
    function raster(i,a,b,c){
      const d=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);
      if(!d)return;
      const n=new T.Vector3().fromBufferAttribute(normal,i).transformDirection(obj.matrixWorld);
      const brightness=obj.material.name!=='lamp'?.73+.24*n.y-.16*n.x+.18*n.z:1;
      const tint=color?[color.getX(i),color.getY(i),color.getZ(i)].map(v=>Math.pow(v,.4545)*brightness):obj.material.color.toArray().map(v=>Math.pow(v,.4545)*brightness);
      const x0=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x))),x1=Math.min(w-1,Math.max(a.x,b.x,c.x));
      const y0=Math.max(0,Math.ceil(Math.min(a.y,b.y,c.y))),y1=Math.min(h-1,Math.max(a.y,b.y,c.y));
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const l=((b.y-c.y)*(x-c.x)+(c.x-b.x)*(y-c.y))/d;
        const m=((c.y-a.y)*(x-c.x)+(a.x-c.x)*(y-c.y))/d;
        const r=1-l-m;
        if(Math.min(l,m,r)<0)continue;
        const z=l*a.z+m*b.z+r*c.z,j=y*w+x;
        if(depth[j]>=z)continue;
        depth[j]=z;
        let offset=0;
        if(tex){
          const wrap=v=>Math.floor((v-Math.floor(v))*tex.size);
          offset=1+wrap(-(l*a.v+m*b.v+r*c.v)/z)*(tex.size*3+1)+3*wrap((l*a.u+m*b.u+r*c.u)/z);
        }
        for(let k=0;k<3;k++)colors[3*j+k]=tint[k]*(tex?tex.data[offset+k]:255);
      }
    }
  });
  png('artifacts/'+name+'.png',w,h,(x,y)=>depth[y*w+x]?colors.subarray((y*w+x)*3,(y*w+x)*3+3):[108,121,129]);
}
render('rescue',[1,1.64,2],[4.85,1.65,-5.35],44);
render('court',[-3,1.68,5],[1.7,2,-5],63);

// Include the game's existing prop meshes in the sector proofs. Procedural
// canvas labels, transparent glass, weather, instanced batches and FX are omitted.
const sectors=readFileSync('public/art/sectors.glb');
scene.add((await new GLTFLoader().parseAsync(sectors.buffer.slice(sectors.byteOffset,sectors.byteOffset+sectors.length),'')).scene);
const bundle=await build({entryPoints:['src/world/MapBuilder.ts'],bundle:true,format:'esm',write:false});
const ctx=new Proxy({}, {get:()=>()=>({})});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
const {buildMap}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const base=new T.Group();
buildMap(base);
base.traverse(o=>{
  if(o.isMesh&&o.geometry.type==='PlaneGeometry'&&o.position.y>-.005)o.visible=false;
  if(o.isInstancedMesh&&!o.name){
    for(let i=0;i<o.count;i++){
      const m=new T.Matrix4();
      o.getMatrixAt(i,m);
      const wall=new T.Mesh(o.geometry,new T.MeshBasicMaterial({color:0x676961}));
      wall.applyMatrix4(m);
      scene.add(wall);
    }
  }
  if(o.isMesh&&!o.isInstancedMesh&&o.material.map&&o.material.color.getHex()===0xffffff)
    o.material.color.set(o.position.y<0?0x4b4d49:0x87785b);
});
scene.add(base);
scene.traverse(o=>{
  if(o.isMesh&&o.geometry.index&&!o.isInstancedMesh)o.geometry=o.geometry.toNonIndexed();
});
scene.updateMatrixWorld();
render('ward',[28,1.63,-14.28],[30.7,1.43,-19.6],65);
render('barracks',[-1,1.6,-14],[-8,1.19,-18],63);
render('armory',[-26,1.53,-1.5],[-33,1.4,-7],63);
render('lab',[27,1.61,3],[34,1.3,4.52],58);
render('generator',[-21,1.62,19],[-25.5,1.43,14.9],59);
render('bunker',[-4,1.67,21],[0,1.66,29],58);
render('research',[11, -1.87,35.85],[19,-1.91,33.43],67);
render('relay',[-24,-1.84,35.56],[-19,-1.85,34.2],72);
render('helipad',[24,5.19,23.56],[30,4.16,23.43],65);
render('dispatch',[16,1.64,14],[27,1.52,14],68);
render('pump-hall',[-37,1.66,33],[-37,1.45,18],65);
render('radio-cabin',[33,1.65,-31],[41,1.48,-31],65);
render('motor',[-30.6,1.61,-13.47],[-31,2.04,-20],64);
render('hospital',[22,1.68,-15],[29,2.5,-23.5],65);

// Inspect Saint Mercy's batched geometry without a browser or GPU.
const hospitalBundle=await build({stdin:{contents:"export {buildMercy} from './src/world/Mercy';export {MissionMarkers} from './src/world/MissionMarkers';export {mercyPad} from './src/world/MercyData';",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const {buildMercy,MissionMarkers,mercyPad}=await import('data:text/javascript;base64,'+Buffer.from(hospitalBundle.outputFiles[0].contents).toString('base64'));
scene.clear();
const hospital=new T.Group();
buildMercy(hospital);
const padMarker=new MissionMarkers(mercyPad);
padMarker.track();
padMarker.visible=true;
hospital.add(padMarker);
hospital.updateMatrixWorld();
const flat=new Map();
hospital.traverseVisible(obj=>{
  if(!obj.isMesh||!obj.geometry.attributes.uv||!obj.material.color)return;
  const g=obj.geometry;
  if(!flat.has(g))flat.set(g,g.index?g.toNonIndexed():g);
  for(let i=0;i<(obj.isInstancedMesh?obj.count:1);i++){
    const m=new T.Matrix4(), color=obj.material.color.clone();
    if(obj.isInstancedMesh){
      obj.getMatrixAt(i,m);
      if(obj.instanceColor)obj.getColorAt(i,color);
    }
    const mesh=new T.Mesh(flat.get(g),new T.MeshBasicMaterial({color}));
    mesh.applyMatrix4(m.premultiply(obj.matrixWorld));
    scene.add(mesh);
  }
});
scene.updateMatrixWorld();
render('mercy-intake',[128,1.64,37],[130,1.5,29],67);
render('mercy-ward',[126,5.64,13],[120,5.2,7],68);
render('mercy-surgical',[133,9.64,-10],[136,9.4,-16],68);
render('mercy-roof',[128,13.64,-33],[128,13,-42],68);

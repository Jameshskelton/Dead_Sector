import {mergeVertices} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {Uint8BufferAttribute} from 'three';
import {sectors} from './sectors.mjs';
import {writeFileSync,mkdirSync} from 'node:fs';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {scene,solids} from './kit.mjs';
import {rescue} from './rescue.mjs';
import {facades} from './facades.mjs';
import {paint,finishes} from './surfaces.mjs';

mkdirSync('public/art',{recursive:true});
rescue();
facades();
// The exporter only needs the binary Blob reader in this texture-free GLB.
globalThis.FileReader=class {
  readAsArrayBuffer(blob){blob.arrayBuffer().then(data=>{this.result=data; this.onloadend();});}
};
async function save(name){
if(name==='sectors')scene.traverse(node=>{
  if(!node.isMesh)return;
  const g=node.geometry=mergeVertices(node.geometry,1e-5);
  const rgb=Uint8Array.from(g.attributes.color.array,c=>Math.min(255,Math.round(255*c)));
  g.setAttribute('color',new Uint8BufferAttribute(rgb,3,true));
});
const binary=await new GLTFExporter().parseAsync(scene,{binary:true});
const check=await new GLTFLoader().parseAsync(binary,'');
let triangles=0,draws=0;
check.scene.traverse(node=>{
  if(!node.isMesh)return;
  for(const attr of Object.values(node.geometry.attributes))
    if(!attr.array.every(Number.isFinite))throw Error(node.name+' contains invalid vertices');
  triangles+=(node.geometry.index?.count??node.geometry.attributes.position.count)/3;
  draws++;
});
console.log(check.scene.children.map(o=>o.name),{draws,triangles});
writeFileSync('public/art/'+name+'.glb',new Uint8Array(binary));
}
await save('court');
scene.clear();
await sectors();
await save('sectors');
writeFileSync('src/world/CourtSolids.json',JSON.stringify(solids,(_,v)=>typeof v==='number'?+v.toFixed(4):v,2)+'\n');
paint();
finishes();

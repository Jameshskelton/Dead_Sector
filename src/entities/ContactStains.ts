import * as T from 'three';
import type {WeaponRig} from './WeaponModels';

// Dried blood is baked into a few shared UV plates. No decals in camera
// space, additional draw calls or writes to the original world materials.
const plates=new WeakMap<T.DataTexture,T.DataTexture[]>();
function stained(base:T.DataTexture,level:number){
  if(!level)return base;
  let layers=plates.get(base);
  if(!layers){layers=[];plates.set(base,layers);}
  if(layers[level])return layers[level];
  const {width:w,height:h,data}=base.image;
  const pixels=new Uint8Array(data as Uint8Array);
  let seed=12831;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  for(let i=0;i<level*29;i++){
    const cx=random()*w,cy=random()*h;
    const r=Math.max(.83,w*(i%8===0?.075:.009+.019*random()));
    const depth=.58+.38*random();
    for(let y=Math.max(0,Math.floor(cy-r));y<=Math.min(h-1,cy+r);y++)
      for(let x=Math.max(0,Math.floor(cx-2*r));x<=Math.min(w-1,cx+2*r);x++){
        const u=(x-cx)/r,v=(y-cy)/r;
        const k=Math.max(0,1-.44*u*u-(v+.38*u)**2)*depth;
        const at=(y*w+x)*4;
        pixels[at]+=k*(94-pixels[at]);
        pixels[at+1]+=k*(9-pixels[at+1]);
        pixels[at+2]+=k*(6-pixels[at+2]);
      }
  }
  const map=new T.DataTexture(pixels,w,h);
  map.wrapS=base.wrapS;map.wrapT=base.wrapT;map.colorSpace=base.colorSpace;
  map.minFilter=base.minFilter;map.magFilter=base.magFilter;
  map.generateMipmaps=base.generateMipmaps;
  map.needsUpdate=true;
  return layers[level]=map;
}

export class ContactStains {
  private bindings=new Map<WeaponRig,{skin:boolean;mat:T.MeshStandardMaterial;base:T.DataTexture}[]>();
  private hands=0;
  private levels=new Map<WeaponRig,number>();
  equip(rig:WeaponRig){
    if(!this.bindings.has(rig)){
      this.bindings.set(rig,this.entries(rig));
    }
    this.apply(rig);
  }
  private entries(rig:WeaponRig){
    const entries:{skin:boolean;mat:T.MeshStandardMaterial;base:T.DataTexture}[]=[];
    const seen=new Set<T.Material>();
    rig.group.traverse(o=>{
      if(!(o instanceof T.Mesh))return;
      if(o.name==='forearm'||o.name==='field-dressing')o.material=o.material.clone();
      const mat=o.material;
      if(!(mat instanceof T.MeshStandardMaterial)||!(mat.map instanceof T.DataTexture)||seen.has(mat))return;
      seen.add(mat);
      let skin=false;
      for(let a=o.parent;a;a=a.parent)if(a===rig.gripHand||a===rig.support)skin=true;
      entries.push({skin,mat,base:mat.map});
    });
    return entries;
  }
  splash(rig:WeaponRig){
    if(this.hands===3&&this.levels.get(rig)===3)return;
    this.hands=Math.min(3,this.hands+1);
    this.levels.set(rig,Math.min(3,(this.levels.get(rig)??0)+1));
    this.apply(rig);
  }
  clear(){
    this.hands=0;
    this.levels.clear();
    for(const rig of this.bindings.keys())this.apply(rig);
  }
  private apply(rig:WeaponRig){
    for(const {skin,mat,base} of this.bindings.get(rig)??[]){
      mat.map=stained(base,skin?this.hands:this.levels.get(rig)??0);
      if(mat.emissiveMap)mat.emissiveMap=mat.map;
    }
  }
}

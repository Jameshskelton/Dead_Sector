import * as T from 'three';
import {supplies,type FieldPack,type Supply} from '../systems/FieldPack';

// Stable inventory and recording identities. World positions are assigned
// before cover placement for Outpost, and by the Mercy map for the hospital.
const anchors:[number,number,Supply][]=[
  [-6,-17,'ammo'],[10,-17,'dressing'],[2,-25,'frag'],[-10,-25,'scrap'],
  [20,-17,'kit'],[30,-31,'serum'],[35,-17,'dressing'],
  [22,4,'serum'],[30,0,'ammo'],[22,-4,'scrap']
];
const bonus=Object.keys(supplies) as Supply[];
export class FieldSites extends T.Group {
  readonly cases=anchors.map(([x,z,stock],index)=>{
    const box=new T.Group();
    const medical=['kit','dressing','serum'].includes(stock);
    const paint=new T.MeshLambertMaterial({color:medical?0x934238:0x536447});
    const edge=new T.MeshLambertMaterial({color:0x232726});
    const tag=new T.MeshBasicMaterial({color:medical?0x95ffdf:0xffcd76});
    const part=(parent:T.Group,m:T.Material,w:number,h:number,d:number,x:number,y:number,z:number)=>{
      const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),m);
      mesh.position.set(x,y,z);
      parent.add(mesh);
    };
    part(box,paint,.66,.23,.4,0,.115,0);
    part(box,edge,.62,.012,.36,0,.23,0);
    const lid=new T.Group();
    box.add(lid);
    lid.position.set(0,.235,-.2);
    part(lid,paint,.68,.065,.42,0,.033,.2);
    part(lid,tag,.22,.005,.06,0,.068,.2);
    if(medical)part(lid,tag,.06,.005,.22,0,.069,.2);
    for(const s of [-1,1])part(lid,edge,.055,.1,.43,s*.24,.02,.2);
    part(lid,tag,.12,.065,.025,0,-.012,.418);
    const seal=new T.Group();
    const wax=new T.MeshBasicMaterial({color:0xdcaaff});
    for(const offset of [-.07,0,.07])part(seal,wax,.028,.009,.17,-.17+offset,.071,.2);
    lid.add(seal);
    seal.visible=false;
    box.position.set(x+(Math.abs(z)>10?.23:-.02),Math.abs(z)>10?.592:.92,Math.abs(z)>10?z:z-.19);
    this.add(box);
    return {pried:false,tape:[0,5,7].indexOf(index),x:box.position.x,z:box.position.z,y:box.position.y+.32,lid,tag,seal,stock,items:[] as Supply[]};
  });
  relocate(points:{x:number;z:number}[],height:(x:number,z:number)=>number){
    this.cases.forEach((c,i)=>{
      const {x,z}=points[i];
      c.x=x;c.z=z;c.y=height(x,z)+.34;
      c.lid.parent!.position.set(x,c.y-.32,z);
    });
  }
  reset(enabled:boolean,rng:()=>number){
    this.visible=enabled;
    for(const c of this.cases){
      c.seal.visible=false;
      c.pried=!enabled;
      c.items=enabled?[c.stock,bonus[Math.floor(rng()*bonus.length)]]:[];
      c.lid.rotation.x=0;
      c.tag.visible=true;
    }
  }
  pry(c:FieldSites['cases'][number],pack:FieldPack){
    if(c.items.length||c.pried||!pack.take('scrap'))return false;
    c.pried=true;
    c.lid.rotation.x=-2.35;
    return true;
  }
  search(c:FieldSites['cases'][number],pack:FieldPack){
    const found:string[]=[];
    c.items=c.items.filter(id=>{
      if(!pack.take(id))return true;
      found.push(supplies[id].name);
      return false;
    });
    if(!c.items.length){
      c.lid.rotation.x=-1.75;
      c.tag.visible=false;
    }
    return [...found,c.items.length?'Pack full [I]':''].filter(Boolean).join(' · ');
  }
}

import * as T from 'three';
import {randomStream} from '../core/SeededRandom';
import {floorAt} from '../world/Elevation';

export type Source={x:number;z:number};
const chalk=new T.MeshBasicMaterial({color:0xabebd8,side:T.DoubleSide});
const ring=new T.RingGeometry(.49,.51,21,1,.2,5.6);
const stroke=new T.BoxGeometry(.035,.012,.54);
export class Exposure {
  level=0;
  decoded=0;
  private pulse=14;
  private formation=9;
  draw=randomStream(0);
  readonly glyphs=new T.Group();
  constructor(){
    for(let i=0;i<3;i++){
      const mark=new T.Group(),circle=new T.Mesh(ring,chalk);
      circle.rotation.x=-Math.PI/2;
      mark.add(circle);
      for(let j=0;j<=i;j++){
        const line=new T.Mesh(stroke,chalk);
        line.position.x=(j-i/2)*.14;
        mark.add(line);
      }
      this.glyphs.add(mark);
    }
  }
  reset(seed:number,sites:Source[],saved?:ReturnType<Exposure['snapshot']>){
    this.draw=randomStream(seed^0x18420317);
    this.level=saved?.level??0;
    this.decoded=saved?.decoded??0;
    this.pulse=saved?.pulse??14;
    this.formation=saved?.formation??9;
    if(saved)this.draw.restore(saved.state);
    this.glyphs.children.forEach((g,i)=>{
      const {x,z}=sites[i];
      g.position.set(x,floorAt(x,z)+.032,z);
      g.visible=false;
    });
  }
  snapshot(){
    return {level:this.level,decoded:this.decoded,pulse:this.pulse,formation:this.formation,state:this.draw.state()};
  }
  get count(){return (this.decoded&1)+((this.decoded>>1)&1)+((this.decoded>>2)&1);}
  decode(i:number){
    if(this.level<40||this.decoded&(1<<i))return false;
    this.decoded|=1<<i;
    this.level=Math.max(0,this.level-22);
    this.glyphs.children[i].visible=false;
    return true;
  }
  due(dt:number){
    if((this.formation-=dt)>0)return false;
    this.formation=17+this.draw()*13;
    return true;
  }
  update(dt:number,near:number,dark:boolean,safe:boolean,active:boolean,infected=0,canManifest=true){
    // Recovery still works between waves. Waiting in darkness alone cannot farm exposure.
    const ambient=(dark ? .42 : -.09)+Math.min(4,infected)*.15;
    const gain=safe ? -4 : near>=0 ? 3.2 : active ? ambient : 0;
    this.level=T.MathUtils.clamp(this.level+dt*gain,0,100);
    this.glyphs.children.forEach((mark,i)=>mark.visible=this.level>=40&&!(this.decoded&(1<<i)));
    if(!canManifest||!active||this.level<5||safe||(this.pulse-=dt)>0)return;
    this.pulse=26-this.level*.14+this.draw()*7;
    return this.level>=80?'manifest':this.level>=60?'voice':this.level>=40?'steps':this.level>=20?'whisper':'static';
  }
}

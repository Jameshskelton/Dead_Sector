import * as T from 'three';
import {floorAt} from '../world/Elevation';
import type {CollisionWorld} from '../world/Collision';
import {IMPASSABLE,type NavigationGrid} from './Navigation';

// Occupy three cells across only when a connected ring of open ground
// surrounds them. Any path touching the cut can then use the perimeter.
export function bypass(nav:NavigationGrid,index:number){
  const {cols,rows}=nav,x=index%cols,z=Math.floor(index/cols);
  if(x<3||z<3||x>=cols-3||z>=rows-3)return false;
  for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
    const k=index+i+j*cols;
    if(nav.blocked[k]||nav.cost[k]>1||nav.dist[k]>=IMPASSABLE)return false;
  }
  return true;
}

export class RouteFire extends T.Group{
  readonly box={id:'arc-fire',active:false,minX:0,maxX:0,minY:0,maxY:0,minZ:0,maxZ:0};
  constructor(){
    super();
    this.visible=false;
    const ember=new T.MeshBasicMaterial({color:0xff5924});
    const hot=new T.MeshBasicMaterial({color:0xffc158});
    const cone=new T.ConeGeometry(.32,1,6);
    for(let i=0;i<13;i++){
      const flame=new T.Mesh(cone,i%3?ember:hot);
      flame.position.set(Math.sin(i*5)*.6,.32,Math.cos(i*4)*.58);
      flame.rotation.z=.26*Math.cos(i);
      this.add(flame);
    }
    const light=new T.PointLight(0xff6725,28,7);
    light.position.y=1;
    this.add(light);
  }
  place(nav:NavigationGrid,world:CollisionWorld,p:T.Vector3,yaw:number,occupied:(x:number,z:number)=>boolean){
    for(let i=0;i<24;i++){
      const angle=yaw+i*2.4,d=4+i%5;
      const index=nav.cellIndex(p.x-d*Math.sin(angle),p.z-d*Math.cos(angle));
      if(!bypass(nav,index))continue;
      const {x,z}=nav.cellCenter(index),y=floorAt(x,z);
      if(occupied(x,z)||Math.abs(y-p.y)>.4||!world.clearSegment(p.x,p.y+.6,p.z,x-p.x,0,z-p.z))continue;
      this.position.set(x,y,z);
      Object.assign(this.box,{active:true,minX:x-.76,maxX:x+.76,minZ:z-.76,maxZ:z+.76,minY:y,maxY:y+1.8});
      world.reindexDynamics();
      this.visible=true;
      return true;
    }
    return false;
  }
  animate(time:number){
    for(let i=0;i<13;i++){
      const m=this.children[i];
      m.scale.y=.75+.35*Math.sin(time*6+i*3);
      m.position.y=m.scale.y*.5;
    }
  }
}

import type {NavigationGrid} from '../systems/Navigation';
import type {Awareness} from './Perception';

// The shared player flow field would leak a hidden player's new position.
// For old sightings and distractions, trace a path to a fixed cell instead.
// Queue and parents are shared. At most one new route is built per tick.
export class Investigation {
  private queue=new Int32Array(0);
  private parent=new Int32Array(0);
  private busy=false;

  begin(){this.busy=false;}

  private trace(nav:NavigationGrid,from:number,to:number,path:number[]){
    if(from<0||to<0||nav.blocked[to])return;
    const {cols,blocked}=nav;
    if(this.queue.length!==blocked.length){
      this.queue=new Int32Array(blocked.length);
      this.parent=new Int32Array(blocked.length);
    }
    const {queue,parent}=this;
    parent.fill(-1);
    parent[from]=from;
    queue[0]=from;
    let end=1;
    const offsets=[1,-1,cols,-cols];
    for(let i=0;i<end && parent[to]<0;i++){
      const at=queue[i];
      for(const offset of offsets){
        const next=at+offset;
        if(next<0||next>=blocked.length||blocked[next]||parent[next]>=0)continue;
        if(Math.abs(offset)===1 && Math.floor(at/cols)!==Math.floor(next/cols))continue;
        parent[next]=at;
        queue[end++]=next;
      }
    }
    if(parent[to]>=0)for(let at=to;at!==from;at=parent[at])path.push(at);
  }

  follow(nav:NavigationGrid,m:Awareness,x:number,z:number){
    const cell=nav.cellIndex(x,z);
    const path=m.trail;
    if(!path.length && !this.busy && m.retry<=0){
      this.busy=true;
      this.trace(nav,cell,nav.cellIndex(m.x,m.z),path);
      m.retry=.75;
    }
    while(path.length){
      const next=path[path.length-1];
      if(nav.blocked[next]){path.length=0;break;}
      const p=nav.cellCenter(next);
      const dx=p.x-x,dz=p.z-z;
      if(Math.hypot(dx,dz)<.26){path.pop();continue;}
      return {dx,dz,atBarricade:nav.cost[next]>1 || nav.cost[cell]>1};
    }
    return null;
  }
}

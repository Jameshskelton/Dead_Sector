import { floorAt, inMercy, lanes, ramp } from './Elevation';
/**
 * Collision world: static AABB walls (from MapData) + dynamic barricades + closed doors.
 * Uses a spatial hash grid for O(1) queries. Supports vertical extents (lintels).
 */

export interface AABB {
  material?:'wood'|'metal'|'masonry'|'glass';
  minX: number; maxX: number; minZ: number; maxZ: number;
  minY: number; maxY: number;
}

export interface DynamicBox extends AABB {
  id: string;
  active: boolean;
  separateHitbox?: boolean;
  breakable?: boolean;
}

const CELL = 6;

export class CollisionWorld {
  private statics: AABB[] = [];
  private dynamics: DynamicBox[] = [];
  private grid = new Map<string, number[]>();
  private gridDyn = new Map<string, number[]>();

  addStatic(box: AABB): void {
    this.statics.push(box);
    this.indexInto(this.grid, box, this.statics.length - 1);
  }

  addDynamic(box: DynamicBox): void {
    this.dynamics.push(box);
    this.indexInto(this.gridDyn, box, this.dynamics.length - 1);
  }

  // Moving several objects at run start only needs one spatial hash rebuild.
  reindexDynamics(){
    this.gridDyn.clear();
    this.dynamics.forEach((box,index)=>this.indexInto(this.gridDyn,box,index));
  }

  setDynamicActive(id: string, active: boolean): void {
    const idx = this.dynamics.findIndex((d) => d.id === id);
    if (idx >= 0) this.dynamics[idx].active = active;
  }

  removeDynamic(id: string): void {
    this.removeDynamics(new Set([id]));
  }

  removeDynamics(ids: ReadonlySet<string>): void {
    this.dynamics = this.dynamics.filter(box=>!ids.has(box.id));
    this.reindexDynamics();
  }

  dynamicCount(): number { return this.dynamics.length; }

  dynamicBox(id: string): DynamicBox | undefined {
    return this.dynamics.find((d) => d.id === id);
  }

  private indexInto(grid: Map<string, number[]>, box: AABB, idx: number): void {
    const x0 = Math.floor(box.minX / CELL);
    const x1 = Math.floor(box.maxX / CELL);
    const z0 = Math.floor(box.minZ / CELL);
    const z1 = Math.floor(box.maxZ / CELL);
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const key = `${x},${z}`;
        const arr = grid.get(key);
        if (arr) arr.push(idx);
        else grid.set(key, [idx]);
      }
    }
  }

  private query(grid: Map<string, number[]>, minX: number, maxX: number, minZ: number, maxZ: number): number[] {
    const out: number[] = [];
    const seen = new Set<number>();
    const x0 = Math.floor(minX / CELL);
    const x1 = Math.floor(maxX / CELL);
    const z0 = Math.floor(minZ / CELL);
    const z1 = Math.floor(maxZ / CELL);
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const arr = grid.get(`${x},${z}`);
        if (!arr) continue;
        for (const i of arr) {
          if (!seen.has(i)) {
            seen.add(i);
            out.push(i);
          }
        }
      }
    }
    return out;
  }

  /**
   * Resolve a moving point (radius r, y..y+h) against the world.
   * Returns adjusted position. Does NOT resolve dynamic boxes that are inactive.
   */
  resolve(x: number, y: number, z: number, r: number, h: number, _prevX: number, _prevZ: number): { x: number; z: number } {
    let cx = x, cz = z;
    const half = r;

    const overlaps = (b: AABB): boolean => {
      if (b.maxY < y || b.minY > y + h) return false;
      return cx + half > b.minX && cx - half < b.maxX && cz + half > b.minZ && cz - half < b.maxZ;
    };

    // Static boxes: push out along the least-penetration axis. X-first
    // resolution teleports a zombie from one face to the opposite face
    // when its centre is inside the box's other axis (e.g. sliding
    // along a table's south edge then stepping west).
    for (let pass = 0; pass < 2; pass++) {
      for (const i of this.query(this.grid, cx - half - 1, cx + half + 1, cz - half - 1, cz + half + 1)) {
        const b = this.statics[i];
        if (overlaps(b)) {
          const dxLeft = cx + half - b.minX;
          const dxRight = b.maxX - (cx - half);
          const dzTop = cz + half - b.minZ;
          const dzBot = b.maxZ - (cz - half);
          if (Math.min(dxLeft, dxRight) < Math.min(dzTop, dzBot)) {
            cx += dxLeft < dxRight ? -dxLeft - 0.001 : dxRight + 0.001;
          } else {
            cz += dzTop < dzBot ? -dzTop - 0.001 : dzBot + 0.001;
          }
        }
      }
    }

    // Dynamic boxes (barricades / closed doors): full stop resolution
    for (const i of this.query(this.gridDyn, cx - half - 1, cx + half + 1, cz - half - 1, cz + half + 1)) {
      const b = this.dynamics[i];
      if (!b.active) continue;
      if (overlaps(b)) {
        // Push out along the smallest penetration axis
        const dxLeft = cx + half - b.minX;
        const dxRight = b.maxX - (cx - half);
        const dzTop = cz + half - b.minZ;
        const dzBot = b.maxZ - (cz - half);
        const minDx = Math.min(dxLeft, dxRight);
        const minDz = Math.min(dzTop, dzBot);
        if (minDx < minDz) {
          cx += dxLeft < dxRight ? -dxLeft : dxRight;
        } else {
          cz += dzTop < dzBot ? -dzTop : dzBot;
        }
      }
    }

    return { x: cx, z: cz };
  }

  // Short pursuit and attack segments query the spatial grid once, rather
  // than allocating a new candidate list at every step along a ray.
  clearSegment(x:number,y:number,z:number,dx:number,dy:number,dz:number, ignoreBreakable=false): boolean {
    // Each hospital grade is linear between these seams. Check sight lines
    // where they cross the landings so infected cannot see through the deck.
    if(inMercy(x)&&dz){
      for(const seam of hospitalSeams){
        const t=(seam-z)/dz;
        if(t<=0||t>=1)continue;
        const clearance=y+dy*t-floorAt(x+dx*t,seam);
        if(clearance<0 || clearance>3.89)return false;
      }
    }
    const minX = Math.min(x,x+dx), maxX = Math.max(x,x+dx);
    const minZ = Math.min(z,z+dz), maxZ = Math.max(z,z+dz);
    const intersects = (b:AABB) => {
      let near = 0, far = 1;
      const axis = (start:number,delta:number,min:number,max:number) => {
        if (!delta) return start >= min && start <= max;
        const a = (min-start)/delta, end = (max-start)/delta;
        near = Math.max(near,Math.min(a,end));
        far = Math.min(far,Math.max(a,end));
        return near <= far;
      };
      return axis(x,dx,b.minX,b.maxX) && axis(z,dz,b.minZ,b.maxZ) && axis(y,dy,b.minY,b.maxY);
    };
    for (const i of this.query(this.grid,minX,maxX,minZ,maxZ))
      if (intersects(this.statics[i])) return false;
    for (const i of this.query(this.gridDyn,minX,maxX,minZ,maxZ))
      if (this.dynamics[i].active && !(ignoreBreakable && this.dynamics[i].breakable) && intersects(this.dynamics[i])) return false;
    return true;
  }

  /** Raycast against static+dynamic walls. Returns hit distance or maxDist. */
  raycast(origin: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, maxDist: number,ignoreId?:string): { id?:string; material?:AABB['material']; thickness?:number; dist: number; normal: { x: number; y: number; z: number } | null } {
    let dist=maxDist;
    let material:AABB['material'],thickness:number|undefined;
    let id:string|undefined;
    let normal:{x:number;y:number;z:number}|null=null;
    // Intersect the full ray interval with each slab. Thin cover must also
    // stop a projectile that crosses the whole slab in a single tick.
    const test=(box:AABB,key?:string)=>{
      let near=0, far=Infinity, axis=-1, sign=0;
      for(let i=0;i<3;i++){
        const o=i===0?origin.x:i===1?origin.y:origin.z;
        const d=i===0?dir.x:i===1?dir.y:dir.z;
        const min=i===0?box.minX:i===1?box.minY:box.minZ;
        const max=i===0?box.maxX:i===1?box.maxY:box.maxZ;
        if(d===0){
          if(o<min || o>max) return;
          continue;
        }
        const enter=((d>0?min:max)-o)/d;
        if(enter>near){ near=enter; axis=i; sign=d>0?-1:1; }
        far=Math.min(far,((d>0?max:min)-o)/d);
        if(near>far) return;
      }
      if(near>dist || (near===dist && normal))return;
      material=box.material;
      thickness=far-near;
      dist=near;
      id=key;
      normal=axis<0 ? {x:-dir.x,y:-dir.y,z:-dir.z} :
        {x:axis===0?sign:0,y:axis===1?sign:0,z:axis===2?sign:0};
    };
    for(const b of this.statics) test(b);
    for(const b of this.dynamics) if(b.active && b.id!==ignoreId && !b.separateHitbox) test(b,b.id);
    // The two tunnel ceilings are thin enough to fall between terrain samples.
    for(const roof of tunnelRoofs) test(roof);
    for(let t=0;;t=Math.min(t+0.1,dist)){
      const x=origin.x+dir.x*t,z=origin.z+dir.z*t;
      const clearance=origin.y+dir.y*t-floorAt(x,z);
      if(inMercy(x)&&z>-32&&clearance>3.89)return {dist:t,normal:{x:0,y:-1,z:0}};
      if(clearance<0) return {dist:t,normal:{x:0,y:1,z:0}};
      if(t>=dist) break;
    }
    return {dist,normal,id,material,thickness};
  }
}

const hospitalSeams=[24,16,0,-8,-24,-32];
const tunnelRoofs=lanes.filter(l=>l.height<0).map(l=>({
  minX:l.left+ramp,maxX:l.right-ramp,minZ:l.north,maxZ:l.south,minY:-0.12,maxY:0.16,
}));

export function aabbFromWall(w: { x: number; z: number; w: number; d: number; h: number; y?: number }): AABB {
  const y = w.y ?? 0;
  return {
    minX: w.x - w.w / 2, maxX: w.x + w.w / 2,
    minZ: w.z - w.d / 2, maxZ: w.z + w.d / 2,
    minY: y, maxY: y + w.h,
  };
}

export function aabbFromDoor(d: { x: number; z: number; w: number; d: number; h: number }): AABB {
  return {
    minX: d.x - d.w / 2, maxX: d.x + d.w / 2,
    minZ: d.z - d.d / 2, maxZ: d.z + d.d / 2,
    minY: 0, maxY: d.h,
  };
}

export function aabbFromBarricade(b: { x: number; z: number; axis: 'x' | 'z'; width: number }): AABB {
  const hw = b.width / 2 + 0.15;
  const halfT = 0.35;
  if (b.axis === 'x') {
    return { minX: b.x - hw, maxX: b.x + hw, minZ: b.z - halfT, maxZ: b.z + halfT, minY: 0, maxY: 1.3 };
  }
  return { minX: b.x - halfT, maxX: b.x + halfT, minZ: b.z - hw, maxZ: b.z + hw, minY: 0, maxY: 1.3 };
}
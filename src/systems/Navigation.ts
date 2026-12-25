/**
 * Flow-field navigation: a walkability grid over the map with per-cell costs
 * (barricades = expensive, closed/locked doors = impassable). A Dijkstra
 * distance field is computed from the player position and shared by all
 * zombies, so per-zombie pathfinding cost is O(1).
 */

import type { AABB } from '../world/Collision';

export const CELL_SIZE = 0.6;
export const BARRICADE_COST = 8;
export const IMPASSABLE = 65535;

const NEIGHBORS: Array<[number, number, number]> = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
];

export class NavigationGrid {
  readonly minX: number;
  readonly minZ: number;
  readonly cols: number;
  readonly rows: number;
  readonly blocked: Uint8Array;
  readonly cost: Float32Array;
  readonly dist: Float64Array;
  readonly dirX: Float32Array;
  readonly dirZ: Float32Array;
  private dirty = true;

  constructor(minX: number, minZ: number, maxX: number, maxZ: number) {
    this.minX = minX;
    this.minZ = minZ;
    this.cols = Math.ceil((maxX - minX) / CELL_SIZE);
    this.rows = Math.ceil((maxZ - minZ) / CELL_SIZE);
    const n = this.cols * this.rows;
    this.blocked = new Uint8Array(n);
    this.cost = new Float32Array(n).fill(1);
    this.dist = new Float64Array(n).fill(IMPASSABLE);
    this.dirX = new Float32Array(n);
    this.dirZ = new Float32Array(n);
  }

  cellIndex(x: number, z: number): number {
    const cx = Math.floor((x - this.minX) / CELL_SIZE);
    const cz = Math.floor((z - this.minZ) / CELL_SIZE);
    if (cx < 0 || cx >= this.cols || cz < 0 || cz >= this.rows) return -1;
    return cz * this.cols + cx;
  }

  cellCenter(i: number): { x: number; z: number } {
    const cx = i % this.cols;
    const cz = Math.floor(i / this.cols);
    return {
      x: this.minX + (cx + 0.5) * CELL_SIZE,
      z: this.minZ + (cz + 0.5) * CELL_SIZE,
    };
  }

  // A path through a gap narrower than a shambler strands the entire wave.
  markSolid(box:AABB, blocked = true) {
    const pad = 0.38;
    this.markBlocked({...box,minX:box.minX-pad,maxX:box.maxX+pad,minZ:box.minZ-pad,maxZ:box.maxZ+pad},blocked);
  }

  markBlocked(box: AABB, blocked = true): void {
    // Block only cells whose center lies inside the box: marking every
    // overlapping cell blocks the gap-edge row (center outside the wall)
    // and zombies standing there get flip-flopping spiral directions.
    const x0 = Math.max(0, Math.floor((box.minX - this.minX) / CELL_SIZE));
    const x1 = Math.min(this.cols - 1, Math.floor((box.maxX - this.minX) / CELL_SIZE));
    const z0 = Math.max(0, Math.floor((box.minZ - this.minZ) / CELL_SIZE));
    const z1 = Math.min(this.rows - 1, Math.floor((box.maxZ - this.minZ) / CELL_SIZE));
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const cx = this.minX + (x + 0.5) * CELL_SIZE;
        const cz = this.minZ + (z + 0.5) * CELL_SIZE;
        if (cx >= box.minX && cx <= box.maxX && cz >= box.minZ && cz <= box.maxZ) {
          this.blocked[z * this.cols + x] = blocked ? 1 : 0;
          this.cost[z * this.cols + x] = 1;
        }
      }
    }
    this.dirty = true;
  }

  markCost(box: AABB, cost: number): void {
    const x0 = Math.max(0, Math.floor((box.minX - this.minX) / CELL_SIZE));
    const x1 = Math.min(this.cols - 1, Math.floor((box.maxX - this.minX) / CELL_SIZE));
    const z0 = Math.max(0, Math.floor((box.minZ - this.minZ) / CELL_SIZE));
    const z1 = Math.min(this.rows - 1, Math.floor((box.maxZ - this.minZ) / CELL_SIZE));
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const cx = this.minX + (x + 0.5) * CELL_SIZE;
        const cz = this.minZ + (z + 0.5) * CELL_SIZE;
        if (cx >= box.minX && cx <= box.maxX && cz >= box.minZ && cz <= box.maxZ) {
          const i = z * this.cols + x;
          if (!this.blocked[i]) this.cost[i] = cost;
        }
      }
    }
    this.dirty = true;
  }

  resetCost(box: AABB): void {
    const x0 = Math.max(0, Math.floor((box.minX - this.minX) / CELL_SIZE));
    const x1 = Math.min(this.cols - 1, Math.floor((box.maxX - this.minX) / CELL_SIZE));
    const z0 = Math.max(0, Math.floor((box.minZ - this.minZ) / CELL_SIZE));
    const z1 = Math.min(this.rows - 1, Math.floor((box.maxZ - this.minZ) / CELL_SIZE));
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const i = z * this.cols + x;
        if (!this.blocked[i]) this.cost[i] = 1;
      }
    }
    this.dirty = true;
  }

  markDirty(): void {
    this.dirty = true;
  }

  isDirty(): boolean {
    return this.dirty;
  }

  /** Dijkstra from the cell nearest (px, pz). O(cells log cells), called sparingly. */
  computeFlow(px: number, pz: number): void {
    const start = this.nearestFreeCell(px, pz);
    if (start < 0) return;
    const { dist, cost, cols, rows, blocked } = this;
    dist.fill(IMPASSABLE);
    this.dirX.fill(0);
    this.dirZ.fill(0);
    dist[start] = 0;

    // Settled cells are final: once popped, dist is optimal. Skipping stale
    // entries by settled-flag avoids the Float32 rounding cascade that
    // previously made every relaxation "improve" and push duplicates.
    const settled = new Uint8Array(cols * rows);

    // Binary min-heap of (cost, index)
    const heap: Array<[number, number]> = [[0, start]];
    const push = (c: number, i: number): void => {
      heap.push([c, i]);
      let j = heap.length - 1;
      while (j > 0) {
        const p = (j - 1) >> 1;
        if (heap[p][0] <= heap[j][0]) break;
        [heap[p], heap[j]] = [heap[j], heap[p]];
        j = p;
      }
    };
    const pop = (): [number, number] => {
      const top = heap[0];
      const last = heap.pop()!;
      if (heap.length > 0) {
        heap[0] = last;
        let j = 0;
        for (;;) {
          const l = 2 * j + 1;
          const r = l + 1;
          let m = j;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === j) break;
          [heap[m], heap[j]] = [heap[j], heap[m]];
          j = m;
        }
      }
      return top;
    };

    while (heap.length > 0) {
      const [d, i] = pop();
      if (settled[i] || d !== dist[i]) continue;
      settled[i] = 1;
      const cx = i % cols;
      const cz = (i - cx) / cols;
      for (const [dx, dz, w] of NEIGHBORS) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nx >= cols || nz < 0 || nz >= rows) continue;
        const ni = nz * cols + nx;
        if (blocked[ni] || settled[ni]) continue;
        // Diagonal moves must not cut corners through blocked cells
        if (dx !== 0 && dz !== 0) {
          if (blocked[cz * cols + nx] || blocked[nz * cols + cx]) continue;
        }
        const nd = d + cost[ni] * w;
        if (nd < dist[ni]) {
          dist[ni] = Math.min(IMPASSABLE, nd);
          push(nd, ni);
        }
      }
    }

    // Direction field: single pass — each cell points toward its lowest-dist
    // neighbor (toward the player). O(cells * 8) instead of per-relaxation.
    for (let i = 0; i < dist.length; i++) {
      if (blocked[i] || dist[i] === IMPASSABLE) continue;
      const cx = i % cols;
      const cz = (i - cx) / cols;
      let bestW = Infinity;
      let bx = 0;
      let bz = 0;
      for (const [ddx, ddz] of NEIGHBORS) {
        const mx = cx + ddx;
        const mz = cz + ddz;
        if (mx < 0 || mx >= cols || mz < 0 || mz >= rows) continue;
        const mi = mz * cols + mx;
        if (blocked[mi] || dist[mi] >= bestW) continue;
        if (ddx && ddz && (blocked[cz*cols+mx] || blocked[mz*cols+cx])) continue;
        bestW = dist[mi];
        bx = ddx;
        bz = ddz;
      }
      if (bx !== 0 || bz !== 0) {
        const len = Math.hypot(bx, bz);
        this.dirX[i] = bx / len;
        this.dirZ[i] = bz / len;
      }
    }
    this.dirty = false;
  }

  private nearestFreeCell(px: number, pz: number): number {
    const i = this.cellIndex(px, pz);
    if (i >= 0 && !this.blocked[i]) return i;
    if (i >= 0) {
      // spiral search
      const cx = i % this.cols;
      const cz = Math.floor(i / this.cols);
      for (let r = 1; r <= 20; r++) {
        for (let dx = -r; dx <= r; dx++) {
          for (let dz = -r; dz <= r; dz++) {
            if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
            const nx = cx + dx;
            const nz = cz + dz;
            if (nx < 0 || nx >= this.cols || nz < 0 || nz >= this.rows) continue;
            const ni = nz * this.cols + nx;
            if (!this.blocked[ni]) return ni;
          }
        }
      }
    }
    return -1;
  }

  /**
   * Sample the flow field at a world position. Returns a unit direction or null
   * if unreachable. Also reports whether the next cell is a high-cost cell
   * (barricade) so zombies can break through instead of wedging.
   */
  sample(x: number, z: number): { dx: number; dz: number; atBarricade: boolean } | null {
    const i = this.cellIndex(x, z);
    if (i < 0) return null;
    if (this.dist[i] === IMPASSABLE) {
      // Nearest reachable neighbor by flow dist (not first found in ring
      // order — that flip-flopped between opposite neighbors).
      const cx = i % this.cols;
      const cz = Math.floor(i / this.cols);
      let best = -1;
      let bestDist = Infinity;
      for (let r = 1; r <= 6; r++) {
        for (let dx = -r; dx <= r; dx++) {
          for (let dz = -r; dz <= r; dz++) {
            if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
            const nx = cx + dx;
            const nz = cz + dz;
            if (nx < 0 || nx >= this.cols || nz < 0 || nz >= this.rows) continue;
            const ni = nz * this.cols + nx;
            if (!this.blocked[ni] && this.dist[ni] !== IMPASSABLE && this.dist[ni] < bestDist) {
              bestDist = this.dist[ni];
              best = ni;
            }
          }
        }
      }
      if (best >= 0) {
        const c = this.cellCenter(best);
        const ddx = c.x - x;
        const ddz = c.z - z;
        const len = Math.hypot(ddx, ddz) || 1;
        return { dx: ddx / len, dz: ddz / len, atBarricade: false };
      }
      return null;
    }
    const atBarricade = this.cost[i] >= BARRICADE_COST * 0.9;
    const dx = this.dirX[i];
    const dz = this.dirZ[i];
    if (dx === 0 && dz === 0) {
      // At the player cell or no direction set: head straight to player
      return { dx: 0, dz: 0, atBarricade: false };
    }
    // Also treat any neighboring barricade-cost cell as a barricade:
    // zombies approaching a barricade (kept out by collision) must break
    // it instead of wedging, whichever way they approach from.
    const cx = i % this.cols;
    const cz = (i - cx) / this.cols;
    let nextAtBarricade = false;
    for (const [ddx, ddz] of NEIGHBORS) {
      const mx = cx + ddx;
      const mz = cz + ddz;
      if (mx >= 0 && mx < this.cols && mz >= 0 && mz < this.rows && this.cost[mz * this.cols + mx] >= BARRICADE_COST * 0.9) {
        nextAtBarricade = true;
        break;
      }
    }
    return { dx, dz, atBarricade: atBarricade || nextAtBarricade };
  }

  /** Is the cell at (x,z) a barricade-cost cell? */
  costAt(x: number, z: number): number {
    const i = this.cellIndex(x, z);
    return i >= 0 ? this.cost[i] : 1;
  }
}
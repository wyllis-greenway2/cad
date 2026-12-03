// A coarser surface for a body, made without the kernel (`dec_render_ladder`, `docs/rebuild/render_measurements.md`: a looser mesh tolerance does not lighten a flat-faced body, and meshing follows the number of faces, so a lower rung is a simplified mesh). Vertex clustering: the points that fall in one cell of a grid become one point (their average), and a triangle that has two corners in one cell goes. Each point moves by less than a cell's diagonal, which is the error the rung carries. Pure; it knows nothing of three.js.
import { TOL } from "../geometry/tolerance.ts";

export interface Surface {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
  /** the largest distance a point of the original lies from this surface's point that stands for it (mm) */
  error: number;
}

/** the grid cannot have more than this many cells along an axis (so a cell's number is exact in a double) */
const MAX_CELLS = 1 << 17;

/** The surface with its points gathered into cells of side `cell`; the triangles keep their way round, and a normal is the area-weighted one of the triangles that meet at the point. */
export function cluster(positions: ArrayLike<number>, indices: ArrayLike<number>, cell: number): Surface {
  const nv = positions.length / 3;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < nv; i++)
    for (let k = 0; k < 3; k++) {
      const v = positions[3 * i + k]!;
      if (v < lo[k]!) lo[k] = v;
      if (v > hi[k]!) hi[k] = v;
    }
  const size = Math.max(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!, TOL.noise);
  const side = Math.max(cell, size / MAX_CELLS);
  const nx = Math.floor((hi[0]! - lo[0]!) / side) + 1,
    ny = Math.floor((hi[1]! - lo[1]!) / side) + 1;
  const of = new Int32Array(nv).fill(-1); // the cluster of each original point (only points a triangle uses are given one)
  const cells = new Map<number, number>();
  const sum: number[] = [],
    count: number[] = [];
  const clusterOf = (v: number): number => {
    let c = of[v]!;
    if (c >= 0) return c;
    const x = Math.floor((positions[3 * v]! - lo[0]!) / side),
      y = Math.floor((positions[3 * v + 1]! - lo[1]!) / side),
      z = Math.floor((positions[3 * v + 2]! - lo[2]!) / side);
    const key = x + nx * (y + ny * z);
    c = cells.get(key) ?? -1;
    if (c < 0) {
      c = count.length;
      cells.set(key, c);
      sum.push(0, 0, 0);
      count.push(0);
    }
    of[v] = c;
    sum[3 * c]! += positions[3 * v]!;
    sum[3 * c + 1]! += positions[3 * v + 1]!;
    sum[3 * c + 2]! += positions[3 * v + 2]!;
    count[c]!++;
    return c;
  };
  const tri: number[] = [];
  const seen = new Set<number>();
  const corners: number[] = [];
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = clusterOf(indices[t]!),
      b = clusterOf(indices[t + 1]!),
      c = clusterOf(indices[t + 2]!);
    if (a === b || b === c || a === c) continue;
    corners.push(a, b, c);
  }
  const m = count.length;
  const exact = m * m * m < 2 ** 52; // (a triangle's key is exact only while the cube of the count is)
  for (let t = 0; t < corners.length; t += 3) {
    const a = corners[t]!,
      b = corners[t + 1]!,
      c = corners[t + 2]!;
    if (exact) {
      // the same three clusters in the same order (up to a turn) once only: a flat face seen twice is not drawn twice
      const rot = a < b && a < c ? [a, b, c] : b < c ? [b, c, a] : [c, a, b];
      const key = (rot[0]! * m + rot[1]!) * m + rot[2]!;
      if (seen.has(key)) continue;
      seen.add(key);
    }
    tri.push(a, b, c);
  }
  const pos = new Float32Array(3 * m),
    nor = new Float32Array(3 * m);
  for (let c = 0; c < m; c++) for (let k = 0; k < 3; k++) pos[3 * c + k] = sum[3 * c + k]! / count[c]!;
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t]!,
      b = tri[t + 1]!,
      c = tri[t + 2]!;
    const ux = pos[3 * b]! - pos[3 * a]!,
      uy = pos[3 * b + 1]! - pos[3 * a + 1]!,
      uz = pos[3 * b + 2]! - pos[3 * a + 2]!,
      vx = pos[3 * c]! - pos[3 * a]!,
      vy = pos[3 * c + 1]! - pos[3 * a + 1]!,
      vz = pos[3 * c + 2]! - pos[3 * a + 2]!;
    const nx2 = uy * vz - uz * vy,
      ny2 = uz * vx - ux * vz,
      nz2 = ux * vy - uy * vx; // (twice the area times the normal: the bigger triangle counts more)
    for (const q of [a, b, c]) {
      nor[3 * q]! += nx2;
      nor[3 * q + 1]! += ny2;
      nor[3 * q + 2]! += nz2;
    }
  }
  for (let c = 0; c < m; c++) {
    const l = Math.hypot(nor[3 * c]!, nor[3 * c + 1]!, nor[3 * c + 2]!) || 1;
    nor[3 * c]! /= l;
    nor[3 * c + 1]! /= l;
    nor[3 * c + 2]! /= l;
  }
  return { positions: pos, normals: nor, indices: Uint32Array.from(tri), error: side * Math.sqrt(3) };
}

/** A surface of about `target` triangles: the cell is searched (a few tries) so that the count comes near, never more than a half again over. The surface is the original's own when it has no more than `target`. */
export function coarsen(positions: ArrayLike<number>, indices: ArrayLike<number>, target: number): Surface | null {
  const tris = indices.length / 3;
  if (tris <= target) return null;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3)
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k]!, positions[i + k]!);
      hi[k] = Math.max(hi[k]!, positions[i + k]!);
    }
  const diag = Math.hypot(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!);
  let cell = diag / Math.max(2, Math.sqrt(target / 2)); // (a surface of t triangles has about sqrt(t / 2) cells across)
  let best: Surface | null = null;
  for (let tries = 0; tries < 8; tries++) {
    const s = cluster(positions, indices, cell);
    const got = s.indices.length / 3;
    if (got <= target * 1.5 && (!best || got > best.indices.length / 3)) best = s;
    if (got <= target * 1.5 && got >= target * 0.5) break;
    cell *= Math.sqrt(Math.max(0.25, Math.min(4, got / target))); // (too many triangles: larger cells)
  }
  return best ?? cluster(positions, indices, cell);
}

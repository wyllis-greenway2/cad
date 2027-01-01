// What a scan does to a part, for the Mesh to CAD test bed (prototype: never imported by app code): grain, lumps, and a re-meshing through a grid of distances the way the app's scanner makes its mesh.
// Also the mesher of a distance field (surface nets) that corpus.ts uses for parts given as a formula.
import type { Mesh, V3 } from "../../app/src/meshcad/compiler/types.ts";
import { prepared, nearestOn } from "../../app/src/meshcad/compiler/prepare.ts";
import { rng, bell } from "../../app/src/meshcad/compiler/kit.ts";

/** Corners made one, triangles without area dropped. */
export function welded(mesh: Mesh): Mesh { const p = prepared(mesh); return { vertices: p.P, triangles: p.T }; }

/** The same surface with no side longer than `edge`: long sides are cut in the middle, again and again, both triangles at a side getting the same new corner. */
export function refined(mesh: Mesh, edge: number): Mesh {
  const v: number[] = Array.from(mesh.vertices as ArrayLike<number>);
  let t: number[] = Array.from(mesh.triangles as ArrayLike<number>);
  const e2 = edge * edge;
  for (let round = 0; round < 24; round++) {
    const mids = new Map<number, number>(), next: number[] = [];
    const long = (a: number, b: number): boolean => { const x = v[3 * a]! - v[3 * b]!, y = v[3 * a + 1]! - v[3 * b + 1]!, z = v[3 * a + 2]! - v[3 * b + 2]!; return x * x + y * y + z * z > e2; };
    const mid = (a: number, b: number): number => {
      const key = a < b ? a * 4194304 + b : b * 4194304 + a;
      let m = mids.get(key);
      if (m === undefined) { m = v.length / 3; mids.set(key, m); v.push((v[3 * a]! + v[3 * b]!) / 2, (v[3 * a + 1]! + v[3 * b + 1]!) / 2, (v[3 * a + 2]! + v[3 * b + 2]!) / 2); }
      return m;
    };
    const d2 = (a: number, b: number): number => (v[3 * a]! - v[3 * b]!) ** 2 + (v[3 * a + 1]! - v[3 * b + 1]!) ** 2 + (v[3 * a + 2]! - v[3 * b + 2]!) ** 2;
    let cut = 0;
    for (let i = 0; i < t.length; i += 3) {
      let a = t[i]!, b = t[i + 1]!, c = t[i + 2]!;
      const sab = long(a, b), sbc = long(b, c), sca = long(c, a), n = +sab + +sbc + +sca;
      if (n === 0) { next.push(a, b, c); continue; }
      cut++;
      if (n === 3) { const m1 = mid(a, b), m2 = mid(b, c), m3 = mid(c, a); next.push(a, m1, m3, m1, b, m2, m3, m2, c, m1, m2, m3); continue; }
      if (n === 1) {
        if (sbc) [a, b, c] = [b, c, a]; else if (sca) [a, b, c] = [c, a, b]; // (turned so that the long side is a b)
        const m = mid(a, b);
        next.push(a, m, c, m, b, c);
        continue;
      }
      if (!sab) [a, b, c] = [b, c, a]; else if (!sbc) [a, b, c] = [c, a, b]; // (turned so that a b and b c are the long sides)
      const m1 = mid(a, b), m2 = mid(b, c);
      next.push(m1, b, m2);
      if (d2(a, m2) < d2(m1, c)) next.push(a, m1, m2, a, m2, c); else next.push(a, m1, c, m1, m2, c);
    }
    t = next;
    if (!cut) break;
  }
  return { vertices: Float64Array.from(v), triangles: Uint32Array.from(t) };
}

/** A smooth field of bumps about `size` wide, between -1 and 1: numbers at the corners of a grid, blended. */
function bumps(seed: number, size: number): (x: number, y: number, z: number) => number {
  const at = (i: number, j: number, k: number): number => {
    let h = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791) ^ Math.imul(seed + 1, 2654435761)) >>> 0;
    h = Math.imul(h ^ (h >>> 15), h | 1); h ^= h + Math.imul(h ^ (h >>> 7), h | 61);
    return (((h ^ (h >>> 14)) >>> 0) / 2147483648) - 1;
  };
  const ease = (t: number): number => t * t * t * (t * (6 * t - 15) + 10);
  const ox = at(1, 2, 3) * size, oy = at(4, 5, 6) * size, oz = at(7, 8, 9) * size;
  return (x, y, z) => {
    const fx = (x + ox) / size, fy = (y + oy) / size, fz = (z + oz) / size, i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz), u = ease(fx - i), v = ease(fy - j), w = ease(fz - k);
    const x00 = at(i, j, k) * (1 - u) + at(i + 1, j, k) * u, x10 = at(i, j + 1, k) * (1 - u) + at(i + 1, j + 1, k) * u, x01 = at(i, j, k + 1) * (1 - u) + at(i + 1, j, k + 1) * u, x11 = at(i, j + 1, k + 1) * (1 - u) + at(i + 1, j + 1, k + 1) * u;
    return (x00 * (1 - v) + x10 * v) * (1 - w) + (x01 * (1 - v) + x11 * v) * w;
  };
}

export interface NoiseOpts {
  /** white noise per corner along the normal, mm (its spread) */ grain?: number;
  /** smooth bumps, mm (their root mean square height), and how wide one is, mm (a finger: 15) */ lumps?: number; lumpSize?: number;
  seed?: number;
  /** no side is left longer than this before the noise goes on, mm. Left out: such that the mesh has about 40,000 triangles (a coarse STL has too few corners to carry noise). 0: the mesh as it is. */ edge?: number;
}
/** The mesh with a scan's faults put on: every corner moved along its normal by the lumps and the grain. */
export function noisy(mesh: Mesh, opts: NoiseOpts = {}): Mesh {
  const { grain = 0, lumps = 0, lumpSize = 15, seed = 1 } = opts;
  let p = prepared(mesh);
  if (opts.edge === undefined && p.nt < 30000) {
    // (thin triangles give many more pieces than their area says: the side allowed is widened until the count is a scan's)
    const from = { vertices: p.P, triangles: p.T };
    let edge = Math.max(0.3, Math.sqrt(p.area / 8000));
    for (let round = 0; round < 4; round++) { p = prepared(refined(from, edge)); if (p.nt <= 60000) break; edge *= Math.max(1.2, p.nt / 45000); }
  } else if (opts.edge) p = prepared(refined({ vertices: p.P, triangles: p.T }, opts.edge));
  const out = Float64Array.from(p.P), move = new Float64Array(p.nv);
  if (lumps > 0) {
    const field = bumps(seed, lumpSize);
    let sum = 0;
    for (let i = 0; i < p.nv; i++) { move[i] = field(p.P[3 * i]!, p.P[3 * i + 1]!, p.P[3 * i + 2]!); sum += move[i]! * move[i]!; }
    const k = lumps / (Math.sqrt(sum / Math.max(1, p.nv)) || 1);
    for (let i = 0; i < p.nv; i++) move[i] = move[i]! * k;
  }
  if (grain > 0) { const g = bell(rng(seed * 7919 + 13)); for (let i = 0; i < p.nv; i++) move[i] = move[i]! + grain * g(); }
  for (let i = 0; i < 3 * p.nv; i++) out[i] = out[i]! + p.vn[i]! * move[(i / 3) | 0]!;
  return { vertices: out, triangles: p.T };
}

// a cell's 12 sides: side axis * 4 + q runs along `axis` from corner SIDE_A (corner bits: 1 x, 2 y, 4 z); and for each of its 6 faces the 4 sides and 4 corners on it
const SIDE_A: number[] = [], SIDE_B: number[] = [], FACE_SIDES: number[][] = [], FACE_CORNERS: number[][] = [];
for (let axis = 0; axis < 3; axis++) for (let c = 0; c < 8; c++) if (!(c & (1 << axis))) { SIDE_A.push(c); SIDE_B.push(c | (1 << axis)); }
for (let axis = 0; axis < 3; axis++) for (let side = 0; side < 2; side++) {
  const on = (c: number): boolean => ((c >> axis) & 1) === side;
  FACE_CORNERS.push([0, 1, 2, 3, 4, 5, 6, 7].filter(on));
  FACE_SIDES.push(SIDE_A.map((_, e) => e).filter((e) => on(SIDE_A[e]!) && on(SIDE_B[e]!)));
}
const sideOf = (corner: number, axis: number): number => axis * 4 + (axis === 0 ? corner >> 1 : axis === 1 ? (corner & 1) | ((corner >> 2) << 1) : corner);

/** Surface nets: the skin where a field of numbers on a grid goes through zero (minus inside). `value[(k ny + j) nx + i]` is the number at origin + cell (i, j, k). One corner per cell the skin goes
 * through, at the middle of where it crosses the cell's sides; one square (two triangles) per grid side it crosses. Where two sheets of the skin pass through one cell, each gets its own corner
 * (else they would hang together there and a side would have four triangles). Closed and facing outward when the field is plus all round the grid's rim. */
export function surfaceNets(value: ArrayLike<number>, nx: number, ny: number, nz: number, origin: V3, cell: number): Mesh {
  const at = new Int32Array(nx * ny * nz).fill(-1), v: number[] = [], t: number[] = [], sx = 1, sy = nx, sz = nx * ny, many: Int32Array[] = [];
  const c = new Float64Array(8), group = new Int32Array(12), cuts = new Uint8Array(12), where = new Float64Array(12);
  const root = (e: number): number => { while (group[e] !== e) e = group[e]!; return e; };
  for (let k = 0; k + 1 < nz; k++) for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
    const n = (k * ny + j) * nx + i;
    c[0] = value[n]!; c[1] = value[n + sx]!; c[2] = value[n + sy]!; c[3] = value[n + sx + sy]!; c[4] = value[n + sz]!; c[5] = value[n + sx + sz]!; c[6] = value[n + sy + sz]!; c[7] = value[n + sx + sy + sz]!;
    let inside = 0;
    for (let q = 0; q < 8; q++) if (c[q]! < 0) inside++;
    if (inside === 0 || inside === 8) continue;
    for (let e = 0; e < 12; e++) { const va = c[SIDE_A[e]!]!, vb = c[SIDE_B[e]!]!; cuts[e] = va < 0 !== vb < 0 ? 1 : 0; where[e] = cuts[e] ? va / (va - vb) : 0; group[e] = e; }
    // the sides the same sheet cuts: on a face with two cut sides, those two; on a face with four, the two at each inside corner
    for (let face = 0; face < 6; face++) {
      const sides = FACE_SIDES[face]!, cut = sides.filter((e) => cuts[e]);
      if (cut.length === 2) group[root(cut[0]!)] = root(cut[1]!);
      else if (cut.length === 4) for (const corner of FACE_CORNERS[face]!) if (c[corner]! < 0) { const two = sides.filter((e) => SIDE_A[e] === corner || SIDE_B[e] === corner); group[root(two[0]!)] = root(two[1]!); }
    }
    let sheets = 0, table: Int32Array | null = null;
    for (let e = 0; e < 12; e++) if (cuts[e] && root(e) === e) sheets++;
    if (sheets > 1) { table = new Int32Array(12).fill(-1); many.push(table); at[n] = -1 - many.length; }
    for (let r = 0; r < 12; r++) {
      if (!cuts[r] || root(r) !== r) continue;
      let x = 0, y = 0, z = 0, hits = 0;
      for (let e = 0; e < 12; e++) {
        if (!cuts[e] || root(e) !== r) continue;
        const a = SIDE_A[e]!, axis = e >> 2, w = where[e]!;
        x += (a & 1) + (axis === 0 ? w : 0); y += ((a >> 1) & 1) + (axis === 1 ? w : 0); z += ((a >> 2) & 1) + (axis === 2 ? w : 0); hits++;
        if (table) table[e] = v.length / 3;
      }
      if (!table) at[n] = v.length / 3;
      v.push(origin[0] + cell * (i + x / hits), origin[1] + cell * (j + y / hits), origin[2] + cell * (k + z / hits));
    }
  }
  /** The corner of cell n that belongs to the sheet cutting its side (corner, axis). */
  const pick = (n: number, corner: number, axis: number): number => { const a = at[n]!; return a >= -1 ? a : many[-2 - a]![sideOf(corner, axis)]!; };
  const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    const d2 = (p: number, q: number): number => (v[3 * p]! - v[3 * q]!) ** 2 + (v[3 * p + 1]! - v[3 * q + 1]!) ** 2 + (v[3 * p + 2]! - v[3 * q + 2]!) ** 2;
    if (d2(a, c) <= d2(b, d)) { if (flip) t.push(a, c, b, a, d, c); else t.push(a, b, c, a, c, d); } else if (flip) t.push(a, d, b, b, d, c); else t.push(a, b, d, b, c, d);
  };
  for (let k = 1; k + 1 < nz; k++) for (let j = 1; j + 1 < ny; j++) for (let i = 1; i + 1 < nx; i++) {
    const n = (k * ny + j) * nx + i, here = value[n]! < 0;
    if (here !== value[n + sx]! < 0) quad(pick(n - sy - sz, 6, 0), pick(n - sz, 4, 0), pick(n, 0, 0), pick(n - sy, 2, 0), !here);
    if (here !== value[n + sy]! < 0) quad(pick(n - sz - sx, 5, 1), pick(n - sx, 1, 1), pick(n, 0, 1), pick(n - sz, 4, 1), !here);
    if (here !== value[n + sz]! < 0) quad(pick(n - sx - sy, 3, 2), pick(n - sy, 2, 2), pick(n, 0, 2), pick(n - sx, 1, 2), !here);
  }
  return { vertices: Float64Array.from(v), triangles: Uint32Array.from(t) };
}

/** The skin of a part given as a signed distance (minus inside) over a box, with cells of `cell` mm. Each corner is then slid onto the true surface along the field's slope, so flats and rounds are
 * exact at the corners; sharp edges still come out cut off by up to a cell. */
export function meshOfField(f: (x: number, y: number, z: number) => number, min: V3, max: V3, cell: number): Mesh {
  const o: V3 = [min[0] - 2.13 * cell, min[1] - 2.29 * cell, min[2] - 2.41 * cell];
  const nx = Math.ceil((max[0] - o[0]) / cell) + 3, ny = Math.ceil((max[1] - o[1]) / cell) + 3, nz = Math.ceil((max[2] - o[2]) / cell) + 3, value = new Float32Array(nx * ny * nz);
  // blocks of cells far from the skin are not asked point by point: a distance cannot change faster than the way walked (the slack is for fields that are only nearly distances)
  const B = 6, reach = 1.6 * (B * cell * Math.sqrt(3)) / 2 + cell;
  for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) {
    const mid = f(o[0] + (i0 + (B - 1) / 2) * cell, o[1] + (j0 + (B - 1) / 2) * cell, o[2] + (k0 + (B - 1) / 2) * cell), far = Math.abs(mid) > reach;
    for (let k = k0; k < Math.min(nz, k0 + B); k++) for (let j = j0; j < Math.min(ny, j0 + B); j++) for (let i = i0; i < Math.min(nx, i0 + B); i++)
      value[(k * ny + j) * nx + i] = far ? mid : f(o[0] + i * cell, o[1] + j * cell, o[2] + k * cell);
  }
  const mesh = surfaceNets(value, nx, ny, nz, o, cell), v = mesh.vertices as Float64Array, h = 1e-4;
  // (a corner never leaves its own cell: two that slid onto the same sharp edge would else become one, and the skin would fold)
  const home = Float64Array.from(v, (x, i) => o[i % 3]! + cell * Math.floor((x - o[i % 3]!) / cell)), stay = (x: number, lo: number): number => Math.max(lo + 0.03 * cell, Math.min(lo + 0.97 * cell, x));
  for (let round = 0; round < 4; round++) for (let i = 0; i < v.length; i += 3) {
    const x = v[i]!, y = v[i + 1]!, z = v[i + 2]!, d = f(x, y, z);
    const gx = (f(x + h, y, z) - f(x - h, y, z)) / (2 * h), gy = (f(x, y + h, z) - f(x, y - h, z)) / (2 * h), gz = (f(x, y, z + h) - f(x, y, z - h)) / (2 * h), g2 = gx * gx + gy * gy + gz * gz;
    if (g2 < 1e-6) continue;
    const step = Math.max(-cell / 2, Math.min(cell / 2, d / g2 * Math.sqrt(g2))) / Math.sqrt(g2);
    v[i] = stay(x - gx * step, home[i]!); v[i + 1] = stay(y - gy * step, home[i + 1]!); v[i + 2] = stay(z - gz * step, home[i + 2]!);
  }
  return welded(mesh);
}

/** Taubin smoothing: each corner moved toward the middle of its neighbours and then a little further back, so the skin gets smooth without shrinking. */
export function taubin(mesh: Mesh, rounds: number, pull = 0.5, push = -0.53): Mesh {
  const p = prepared(mesh), { vv, vvAt, nv } = p;
  let now = Float64Array.from(p.P), next = new Float64Array(3 * nv);
  for (let round = 0; round < 2 * rounds; round++) {
    const k = round % 2 ? push : pull;
    for (let i = 0; i < nv; i++) {
      let x = 0, y = 0, z = 0;
      const a = vvAt[i]!, b = vvAt[i + 1]!;
      for (let q = a; q < b; q++) { const n = 3 * vv[q]!; x += now[n]!; y += now[n + 1]!; z += now[n + 2]!; }
      const w = b > a ? 1 / (b - a) : 0;
      next[3 * i] = now[3 * i]! + k * (x * w - now[3 * i]!) * (w ? 1 : 0); next[3 * i + 1] = now[3 * i + 1]! + k * (y * w - now[3 * i + 1]!) * (w ? 1 : 0); next[3 * i + 2] = now[3 * i + 2]! + k * (z * w - now[3 * i + 2]!) * (w ? 1 : 0);
    }
    [now, next] = [next, now];
  }
  return { vertices: now, triangles: p.T };
}

export interface ScanOpts { /** the grid's cell, mm (1.5) */ voxel?: number; seed?: number; grain?: number; lumps?: number; lumpSize?: number; /** rounds of smoothing (3) */ rounds?: number }
/** The closed mesh as the app's scanner would hand it over: its signed distance on a grid of `voxel` mm, the skin of that by surface nets, smoothed a few rounds (sharp edges come out rounded by about
 * a voxel), cut finer where it has under 20,000 triangles, then lumps and grain put on. Inside or outside is told by counting the walls a ray along x goes through. */
export function scanLike(mesh: Mesh, opts: ScanOpts = {}): Mesh {
  const { voxel = 1.5, seed = 1, grain = 0, lumps = 0, lumpSize = 15, rounds = 3 } = opts;
  const p = prepared(mesh), { P, T, nt } = p;
  // (the grid is set a crooked bit off the part, so that no ray runs along a side or through a corner of a part that lies square)
  const o: V3 = [p.box.min[0] - 3.1371 * voxel, p.box.min[1] - 3.2913 * voxel, p.box.min[2] - 3.4177 * voxel];
  const nx = Math.ceil((p.box.max[0] - o[0]) / voxel) + 4, ny = Math.ceil((p.box.max[1] - o[1]) / voxel) + 4, nz = Math.ceil((p.box.max[2] - o[2]) / voxel) + 4;
  // where each ray along x (one per j, k) goes through the mesh
  const counts = new Int32Array(ny * nz + 1);
  const each = (hit: (line: number, x: number) => void): void => {
    for (let t = 0; t < nt; t++) {
      const a = 3 * T[3 * t]!, b = 3 * T[3 * t + 1]!, c = 3 * T[3 * t + 2]!, ay = P[a + 1]!, az = P[a + 2]!, by = P[b + 1]!, bz = P[b + 2]!, cy = P[c + 1]!, cz = P[c + 2]!;
      const area = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
      if (area === 0) continue;
      const j0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - o[1]) / voxel)), j1 = Math.min(ny - 1, Math.floor((Math.max(ay, by, cy) - o[1]) / voxel));
      const k0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - o[2]) / voxel)), k1 = Math.min(nz - 1, Math.floor((Math.max(az, bz, cz) - o[2]) / voxel));
      for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) {
        const y = o[1] + j * voxel, z = o[2] + k * voxel;
        const wa = ((by - y) * (cz - z) - (bz - z) * (cy - y)) / area, wb = ((cy - y) * (az - z) - (cz - z) * (ay - y)) / area, wc = 1 - wa - wb;
        if (wa < 0 || wb < 0 || wc < 0) continue;
        hit(k * ny + j, wa * P[a]! + wb * P[b]! + wc * P[c]!);
      }
    }
  };
  each((line) => { counts[line + 1] = counts[line + 1]! + 1; });
  for (let i = 0; i < ny * nz; i++) counts[i + 1] = counts[i + 1]! + counts[i]!;
  const xs = new Float64Array(counts[ny * nz]!), fill = Int32Array.from(counts.subarray(0, ny * nz));
  each((line, x) => { xs[fill[line]!] = x; fill[line] = fill[line]! + 1; });
  const inside = new Uint8Array(nx * ny * nz);
  for (let line = 0; line < ny * nz; line++) {
    const from = counts[line]!, to = counts[line + 1]!;
    if (to - from < 2) continue;
    const row = xs.subarray(from, to).sort();
    for (let q = 0; q + 1 < row.length; q += 2) {
      const i0 = Math.max(0, Math.ceil((row[q]! - o[0]) / voxel)), i1 = Math.min(nx - 1, Math.floor((row[q + 1]! - o[0]) / voxel));
      for (let i = i0; i <= i1; i++) inside[line * nx + i] = 1;
    }
  }
  // the true distance, only at the grid points of cells the skin goes through
  const value = new Float32Array(nx * ny * nz), need = new Uint8Array(nx * ny * nz), sx = 1, sy = nx, sz = nx * ny, near = nearestOn(p);
  for (let n = 0; n < value.length; n++) value[n] = inside[n] ? -1e3 : 1e3;
  for (let k = 0; k + 1 < nz; k++) for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
    const n = (k * ny + j) * nx + i, s = inside[n]! + inside[n + sx]! + inside[n + sy]! + inside[n + sx + sy]! + inside[n + sz]! + inside[n + sx + sz]! + inside[n + sy + sz]! + inside[n + sx + sy + sz]!;
    if (s === 0 || s === 8) continue;
    need[n] = need[n + sx] = need[n + sy] = need[n + sx + sy] = need[n + sz] = need[n + sx + sz] = need[n + sy + sz] = need[n + sx + sy + sz] = 1;
  }
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const n = (k * ny + j) * nx + i;
    if (need[n]) value[n] = (inside[n] ? -1 : 1) * Math.max(1e-6, near(o[0] + i * voxel, o[1] + j * voxel, o[2] + k * voxel).d);
  }
  let out = taubin(welded(surfaceNets(value, nx, ny, nz, o, voxel)), rounds);
  if (out.triangles.length / 3 < 20000) out = refined(out, 0.75 * voxel);
  return welded(noisy(out, { grain, lumps, lumpSize, seed, edge: 0 }));
}

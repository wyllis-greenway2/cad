// Mesh to CAD (`dec_mesh_to_cad`): the mesh made ready once for every later step. Corners welded, who lies next to whom, sizes, how rough the surface is; and the questions asked of a mesh all the time:
// the nearest point on it, points spread evenly over it, how far two meshes stand apart. Typed arrays throughout: a scan has 50,000 triangles.
import type { Mesh, V3, Fit } from "./types.ts";
import { eigen, rng } from "./kit.ts";

export interface Prepared {
  /** how many corners and triangles are left */
  nv: number; nt: number;
  /** x y z of each corner; three corner numbers for each triangle */
  P: Float64Array; T: Uint32Array;
  /** each triangle's unit normal (x y z), area and middle (x y z) */
  tn: Float64Array; ta: Float64Array; tc: Float64Array;
  /** each corner's unit normal: those of its triangles, weighted by area */
  vn: Float64Array;
  /** the triangle across each side: `adj[3 t + e]` lies across the side from corner e to corner e + 1 of triangle t; -1 at an open side and at a side more than two triangles share */
  adj: Int32Array;
  /** the triangles at corner v: `vt[vtAt[v]]` up to `vt[vtAt[v + 1] - 1]` */
  vtAt: Uint32Array; vt: Uint32Array;
  /** the corners joined to corner v by a side, the same way */
  vvAt: Uint32Array; vv: Uint32Array;
  box: { min: V3; max: V3 };
  /** the length of the box's diagonal */
  size: number;
  area: number;
  /** what the mesh holds (right only for a closed mesh; negative when its triangles face inward) */
  volume: number;
  /** sides with one triangle, and sides with more than two */
  open: number; crowded: number;
  /** the number of the piece each triangle belongs to (pieces joined by sides, and by a corner at which both have an open side), and how many pieces there are */
  comp: Int32Array; comps: number;
  /** how rough the surface is, mm: how far, root mean square, its corners stand off a smooth surface through their neighbours. About 0 for a mesh cut from exact surfaces. */
  noise: number;
  /** the corner each corner of the mesh as it came has become (-1: no triangle uses it), and the triangle as it came each triangle left was */
  vertexOf: Int32Array; triangleOf: Int32Array;
}

/** The mesh made ready: corners closer than a millionth of its size made one, triangles without area dropped, and everything in `Prepared` worked out. */
export function prepared(mesh: Mesh): Prepared {
  const V = mesh.vertices, F = mesh.triangles, rawV = Math.floor(V.length / 3), rawT = Math.floor(F.length / 3);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < rawV; i++) for (let c = 0; c < 3; c++) { const x = V[3 * i + c]!; if (x < lo[c]!) lo[c] = x; if (x > hi[c]!) hi[c] = x; }
  const rawSize = rawV ? Math.hypot(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!) : 0;

  // ---- weld: a hash of cells much wider than the distance, and only the cells a corner lies right at the wall of are looked into besides its own
  const tol = rawSize * 1e-6, cell = tol * 16 || 1, weld = new Int32Array(rawV);
  let bits = 1;
  while (bits < 2 * rawV) bits <<= 1;
  const head = new Int32Array(bits).fill(-1), next = new Int32Array(rawV), mask = bits - 1, first = new Float64Array(3 * rawV);
  const slot = (ix: number, iy: number, iz: number): number => (Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663) ^ Math.imul(iz, 83492791)) & mask;
  let kept = 0;
  for (let i = 0; i < rawV; i++) {
    const x = V[3 * i]!, y = V[3 * i + 1]!, z = V[3 * i + 2]!, fx = (x - lo[0]!) / cell, fy = (y - lo[1]!) / cell, fz = (z - lo[2]!) / cell, ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz);
    let found = -1;
    if (tol > 0) {
      const edge = 1 / 16, rx = fx - ix, ry = fy - iy, rz = fz - iz;
      const x0 = rx < edge ? -1 : 0, x1 = rx > 1 - edge ? 1 : 0, y0 = ry < edge ? -1 : 0, y1 = ry > 1 - edge ? 1 : 0, z0 = rz < edge ? -1 : 0, z1 = rz > 1 - edge ? 1 : 0;
      for (let a = x0; a <= x1 && found < 0; a++) for (let b = y0; b <= y1 && found < 0; b++) for (let c = z0; c <= z1 && found < 0; c++)
        for (let j = head[slot(ix + a, iy + b, iz + c)]!; j >= 0; j = next[j]!) { const dx = first[3 * j]! - x, dy = first[3 * j + 1]! - y, dz = first[3 * j + 2]! - z; if (dx * dx + dy * dy + dz * dz <= tol * tol) { found = j; break; } }
    } else for (let j = head[slot(ix, iy, iz)]!; j >= 0; j = next[j]!) if (first[3 * j] === x && first[3 * j + 1] === y && first[3 * j + 2] === z) { found = j; break; }
    if (found < 0) { found = kept++; first[3 * found] = x; first[3 * found + 1] = y; first[3 * found + 2] = z; const s = slot(ix, iy, iz); next[found] = head[s]!; head[s] = found; }
    weld[i] = found;
  }

  // ---- triangles that still have three corners and an area; corners no triangle uses go
  const tiny = rawSize * rawSize * 1e-14, used = new Int32Array(kept).fill(-1), tris: number[] = [], from: number[] = [];
  let nv = 0;
  for (let t = 0; t < rawT; t++) {
    const a = weld[F[3 * t]!], b = weld[F[3 * t + 1]!], c = weld[F[3 * t + 2]!];
    if (a === undefined || b === undefined || c === undefined || a === b || b === c || a === c) continue;
    const ux = first[3 * b]! - first[3 * a]!, uy = first[3 * b + 1]! - first[3 * a + 1]!, uz = first[3 * b + 2]! - first[3 * a + 2]!, vx = first[3 * c]! - first[3 * a]!, vy = first[3 * c + 1]! - first[3 * a + 1]!, vz = first[3 * c + 2]! - first[3 * a + 2]!;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (!(nx * nx + ny * ny + nz * nz > 4 * tiny * tiny)) continue;
    for (const v of [a, b, c]) { if (used[v]! < 0) used[v] = nv++; tris.push(used[v]!); }
    from.push(t);
  }
  const nt = from.length, P = new Float64Array(3 * nv), T = Uint32Array.from(tris), vertexOf = new Int32Array(rawV), triangleOf = Int32Array.from(from);
  for (let j = 0; j < kept; j++) { const v = used[j]!; if (v >= 0) { P[3 * v] = first[3 * j]!; P[3 * v + 1] = first[3 * j + 1]!; P[3 * v + 2] = first[3 * j + 2]!; } }
  for (let i = 0; i < rawV; i++) vertexOf[i] = used[weld[i]!]!;

  // ---- per triangle, per corner, the box
  const tn = new Float64Array(3 * nt), ta = new Float64Array(nt), tc = new Float64Array(3 * nt), vn = new Float64Array(3 * nv), min: V3 = [Infinity, Infinity, Infinity], max: V3 = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < nv; v++) for (let c = 0; c < 3; c++) { const x = P[3 * v + c]!; if (x < min[c]!) min[c] = x; if (x > max[c]!) max[c] = x; }
  if (!nv) { min.fill(0); max.fill(0); }
  const mid = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  let area = 0, volume = 0;
  for (let t = 0; t < nt; t++) {
    const a = 3 * T[3 * t]!, b = 3 * T[3 * t + 1]!, c = 3 * T[3 * t + 2]!;
    const ax = P[a]! - mid[0]!, ay = P[a + 1]! - mid[1]!, az = P[a + 2]! - mid[2]!, bx = P[b]! - mid[0]!, by = P[b + 1]! - mid[1]!, bz = P[b + 2]! - mid[2]!, cx = P[c]! - mid[0]!, cy = P[c + 1]! - mid[1]!, cz = P[c + 2]! - mid[2]!;
    const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax), l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    tn[3 * t] = nx / l; tn[3 * t + 1] = ny / l; tn[3 * t + 2] = nz / l; ta[t] = l / 2; area += l / 2;
    tc[3 * t] = (P[a]! + P[b]! + P[c]!) / 3; tc[3 * t + 1] = (P[a + 1]! + P[b + 1]! + P[c + 1]!) / 3; tc[3 * t + 2] = (P[a + 2]! + P[b + 2]! + P[c + 2]!) / 3;
    volume += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6; // (measured from the middle of the box, so a part far from the origin loses no digits)
    for (const v of [a, b, c]) { vn[v]! += nx; vn[v + 1]! += ny; vn[v + 2]! += nz; } // (the cross product is twice the area long: the weight)
  }
  for (let v = 0; v < nv; v++) { const l = Math.sqrt(vn[3 * v]! ** 2 + vn[3 * v + 1]! ** 2 + vn[3 * v + 2]! ** 2) || 1; vn[3 * v]! /= l; vn[3 * v + 1]! /= l; vn[3 * v + 2]! /= l; }

  // ---- corner to triangles
  const vtAt = new Uint32Array(nv + 1), vt = new Uint32Array(3 * nt);
  for (let i = 0; i < 3 * nt; i++) vtAt[T[i]! + 1]!++;
  for (let v = 0; v < nv; v++) vtAt[v + 1]! += vtAt[v]!;
  { const at = vtAt.slice(0, nv); for (let i = 0; i < 3 * nt; i++) vt[at[T[i]!]!++] = (i / 3) | 0; }

  // ---- sides: each kept with its lower corner, then matched there by its higher one
  const adj = new Int32Array(3 * nt).fill(-1), sideAt = new Uint32Array(nv + 1), side = new Uint32Array(3 * nt), other = new Uint32Array(3 * nt);
  for (let i = 0; i < 3 * nt; i++) { const a = T[i]!, b = T[i - (i % 3) + ((i + 1) % 3)]!; sideAt[Math.min(a, b) + 1]!++; }
  for (let v = 0; v < nv; v++) sideAt[v + 1]! += sideAt[v]!;
  { const at = sideAt.slice(0, nv); for (let i = 0; i < 3 * nt; i++) { const a = T[i]!, b = T[i - (i % 3) + ((i + 1) % 3)]!, k = at[Math.min(a, b)]!++; side[k] = i; other[k] = Math.max(a, b); } }
  const root = new Int32Array(nt);
  for (let t = 0; t < nt; t++) root[t] = t;
  const find = (t: number): number => { while (root[t] !== t) { root[t] = root[root[t]!]!; t = root[t]!; } return t; };
  const vvCount = new Uint32Array(nv + 1), done = new Uint8Array(3 * nt), pairs: number[] = [], rim = new Int32Array(nv).fill(-1);
  let open = 0, crowded = 0;
  for (let v = 0; v < nv; v++) for (let i = sideAt[v]!; i < sideAt[v + 1]!; i++) {
    if (done[i]) continue;
    let count = 1, mate = -1;
    for (let j = i + 1; j < sideAt[v + 1]!; j++) if (!done[j] && other[j] === other[i]) { done[j] = 1; count++; mate = j; const a = find((side[i]! / 3) | 0), b = find((side[j]! / 3) | 0); if (a !== b) root[Math.max(a, b)] = Math.min(a, b); }
    if (count === 1) {
      // (triangles with an open side at the same corner are of one piece: where faces were meshed one by one, a corner of one lies in the middle of its neighbour's side, every side along
      // such a seam is open, and the part would fall into its faces, the largest of them converted alone)
      open++;
      const t = (side[i]! / 3) | 0;
      for (const c of [v, other[i]!]) { if (rim[c]! < 0) rim[c] = t; else { const a = find(rim[c]!), b = find(t); if (a !== b) root[Math.max(a, b)] = Math.min(a, b); } }
    }
    else if (count === 2) { adj[side[i]!] = (side[mate]! / 3) | 0; adj[side[mate]!] = (side[i]! / 3) | 0; }
    else crowded++;
    pairs.push(v, other[i]!); vvCount[v + 1]!++; vvCount[other[i]! + 1]!++;
  }
  const vvAt = vvCount;
  for (let v = 0; v < nv; v++) vvAt[v + 1]! += vvAt[v]!;
  const vv = new Uint32Array(pairs.length);
  { const at = vvAt.slice(0, nv); for (let i = 0; i < pairs.length; i += 2) { const a = pairs[i]!, b = pairs[i + 1]!; vv[at[a]!++] = b; vv[at[b]!++] = a; } }

  // ---- pieces, numbered in the order of their first triangle
  const comp = new Int32Array(nt).fill(-1);
  let comps = 0;
  for (let t = 0; t < nt; t++) { const r = find(t); if (comp[r]! < 0) comp[r] = comps++; comp[t] = comp[r]!; }

  const m: Prepared = { nv, nt, P, T, tn, ta, tc, vn, adj, vtAt, vt, vvAt, vv, box: { min, max }, size: Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]), area, volume, open, crowded, comp, comps, noise: 0, vertexOf, triangleOf };
  m.noise = roughness(m);
  return m;
}

// ---------- how rough the surface is ----------
const MOST_ASKED = 2500; // (corners looked at: enough for a steady middle value, and it keeps a big scan to a fraction of a second)
const TURNS = [40, 60, 80, 180].map((d) => (d * Math.PI) / 180);

/** The roughness: each corner asked is left out, a smooth surface is laid through the corners around it (two rings), and how far the corner stands off it is the miss. The middle of the misses, as a
 * standard deviation. Two things make it read nothing on a mesh cut from exact surfaces. A sharp edge is not roughness: the neighbours are taken only up to sides where the surface turns by more than
 * an angle, so each face at an edge is asked by itself. And that angle must tell an edge from noise: it starts at 40 degrees (as `meshrestore` has it) and is only raised when the roughness found would itself turn neighbouring
 * triangles by a third of it (then the cuts would fall on the rough spots and the answer come out too low); at the top nothing is cut, which is right for a dense rough scan, where edges are few. */
function roughness(m: Prepared): number {
  if (m.nv < 4) return 0;
  // how far a triangle's far corner stands from its longest side, the middle value: noise s turns the normals of two neighbours apart by about 2 s over this
  const hs = new Float64Array(m.nt);
  for (let t = 0; t < m.nt; t++) {
    let long = 0;
    for (let e = 0; e < 3; e++) { const a = 3 * m.T[3 * t + e]!, b = 3 * m.T[3 * t + ((e + 1) % 3)]!; long = Math.max(long, (m.P[a]! - m.P[b]!) ** 2 + (m.P[a + 1]! - m.P[b + 1]!) ** 2 + (m.P[a + 2]! - m.P[b + 2]!) ** 2); }
    hs[t] = (2 * m.ta[t]!) / Math.sqrt(long);
  }
  hs.sort();
  const h = hs[hs.length >> 1]! || 1;
  let got = 0;
  for (const turn of TURNS) {
    got = roughAt(m, Math.cos(turn), turn > 3);
    if ((2 * got) / h <= turn / 3) break;
  }
  return got;
}

function roughAt(m: Prepared, cosTurn: number, whole: boolean): number {
  const { P, T, tn, ta, adj, vt, vtAt, vv, vvAt, nv, nt } = m;
  const near = new Int32Array(nt), inRegion = new Int32Array(nt), seen = new Int32Array(nv), queue = new Int32Array(nt), pts: number[] = [];
  const asked = Math.min(nv, MOST_ASKED), all: number[] = [], all2: number[] = []; // (the misses off the plain sheet, and off the bent one)
  let stampT = 0, stampR = 0;
  for (let s = 0; s < asked; s++) {
    const v = Math.min(nv - 1, Math.floor(((s + 0.5) * nv) / asked)), px = P[3 * v]!, py = P[3 * v + 1]!, pz = P[3 * v + 2]!;
    stampT++;
    for (let i = vtAt[v]!; i < vtAt[v + 1]!; i++) near[vt[i]!] = stampT;
    for (let j = vvAt[v]!; j < vvAt[v + 1]!; j++) { const u = vv[j]!; for (let i = vtAt[u]!; i < vtAt[u + 1]!; i++) near[vt[i]!] = stampT; }
    const firstRegion = stampR + 1;
    for (let i = vtAt[v]!; i < vtAt[v + 1]!; i++) {
      const seed = vt[i]!;
      if (inRegion[seed]! >= firstRegion) continue; // (an earlier face at this corner took it in)
      // the face: from this triangle over every side where the surface does not turn sharply, as far as the two rings go
      stampR++;
      let n = 0, nx = 0, ny = 0, nz = 0;
      queue[n++] = seed; inRegion[seed] = stampR;
      for (let q = 0; q < n; q++) {
        const t = queue[q]!;
        nx += ta[t]! * tn[3 * t]!; ny += ta[t]! * tn[3 * t + 1]!; nz += ta[t]! * tn[3 * t + 2]!;
        for (let e = 0; e < 3; e++) {
          const o = adj[3 * t + e]!;
          if (o < 0 || near[o] !== stampT || inRegion[o]! >= firstRegion) continue;
          if (!whole && tn[3 * t]! * tn[3 * o]! + tn[3 * t + 1]! * tn[3 * o + 1]! + tn[3 * t + 2]! * tn[3 * o + 2]! < cosTurn) continue;
          inRegion[o] = stampR; queue[n++] = o;
        }
      }
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (!(l > 0)) continue;
      nx /= l; ny /= l; nz /= l;
      // its corners but this one, in a frame with z along the face's normal and this corner at the origin
      let ux: number, uy: number, uz: number;
      if (Math.abs(nx) <= Math.abs(ny) && Math.abs(nx) <= Math.abs(nz)) { ux = 0; uy = -nz; uz = ny; } else if (Math.abs(ny) <= Math.abs(nz)) { ux = nz; uy = 0; uz = -nx; } else { ux = -ny; uy = nx; uz = 0; }
      const ul = Math.sqrt(ux * ux + uy * uy + uz * uz);
      ux /= ul; uy /= ul; uz /= ul;
      const wx = ny * uz - nz * uy, wy = nz * ux - nx * uz, wz = nx * uy - ny * ux;
      pts.length = 0;
      seen[v] = stampR;
      let reach = 0;
      for (let q = 0; q < n; q++) for (let c = 0; c < 3; c++) {
        const u = T[3 * queue[q]! + c]!;
        if (seen[u] === stampR) continue;
        seen[u] = stampR;
        const dx = P[3 * u]! - px, dy = P[3 * u + 1]! - py, dz = P[3 * u + 2]! - pz, x = dx * ux + dy * uy + dz * uz, y = dx * wx + dy * wy + dz * wz;
        pts.push(x, y, dx * nx + dy * ny + dz * nz);
        reach = Math.max(reach, x * x + y * y);
      }
      reach = Math.sqrt(reach);
      const count = pts.length / 3;
      if (count < 3 || !(reach > 0)) continue;
      // a flat sheet for a handful of corners, a curved one for more
      const a = miss(pts, reach, count >= 6 ? 6 : 3);
      if (a >= 0) { all.push(OUT[0]!); all2.push(count >= 6 ? OUT[1]! : OUT[0]!); }
    }
  }
  const mid = (v: number[]): number => { if (!v.length) return 0; const s = Float64Array.from(v).sort(); return 1.4826 * (s.length % 2 ? s[s.length >> 1]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2); };
  // on rough data the two read the same, and the plain sheet is the steadier; on a coarse mesh cut from a ball or a cylinder the plain one reads the mesh's own coarseness and the bent one nothing
  const plain = mid(all), bent = mid(all2);
  return bent < plain / 2 ? bent : plain;
}
/** How far the origin stands off the sheet through the points (x y z each, in a frame at the corner asked), made to the size a corner's own noise would give it: the sheet is itself unsure by the
 * noise of the points it is laid through, by a share known from where they lie, and the miss is divided by the root of one plus that share. -1 when the points cannot say (all on a line, say).
 * The curved sheet is z = a + b x + c y + d x² + e x y + f y² + g z². The last term is what lets a ball or a cylinder of a coarse mesh be followed exactly (x² + y² + z² = 2 R z), but g is not
 * fitted (fitted to noisy heights it swallows half the noise): it is set to the sheet's own stronger bend, as it is on both those shapes, and the fit done again a few times. */
const OUT = [0, 0];
function miss(pts: number[], reach: number, terms: number): number {
  const n = pts.length / 3, xtx: number[][] = Array.from({ length: terms }, () => new Array<number>(terms).fill(0)), xtz = new Array<number>(terms).fill(0), xtzz = new Array<number>(terms).fill(0), row = new Array<number>(terms).fill(0);
  for (let i = 0; i < n; i++) {
    const x = pts[3 * i]! / reach, y = pts[3 * i + 1]! / reach, z = pts[3 * i + 2]!, zz = (z * z) / (reach * reach);
    row[0] = 1; row[1] = x; row[2] = y;
    if (terms > 3) { row[3] = x * x; row[4] = x * y; row[5] = y * y; }
    for (let r = 0; r < terms; r++) { xtz[r]! += row[r]! * z; xtzz[r]! += row[r]! * zz; for (let c = r; c < terms; c++) xtx[r]![c]! += row[r]! * row[c]!; }
  }
  for (let r = 0; r < terms; r++) for (let c = 0; c < r; c++) xtx[r]![c] = xtx[c]![r]!;
  // by eigenvectors, and those the points say nothing about left out: corners on two rims of a cylinder lie on two lines, and still say all that is asked here
  const e = eigen(xtx), top = e[terms - 1]!.val, flat = new Array<number>(terms).fill(0), bend = new Array<number>(terms).fill(0);
  if (!(top > 0)) return -1;
  let share = 0, lost = 0;
  for (const k of e) {
    if (k.val <= 1e-10 * top) { lost += k.vec[0]! * k.vec[0]!; continue; }
    let pz = 0, pzz = 0;
    for (let r = 0; r < terms; r++) { pz += k.vec[r]! * xtz[r]!; pzz += k.vec[r]! * xtzz[r]!; }
    for (let r = 0; r < terms; r++) { flat[r]! += (k.vec[r]! * pz) / k.val; bend[r]! += (k.vec[r]! * pzz) / k.val; }
    share += (k.vec[0]! * k.vec[0]!) / k.val;
  }
  if (lost > 1e-8 || share > 8) return -1; // (the corner lies where the points do not reach, or they reach it so poorly that the answer is a guess)
  // (the bend goes round a few times to settle; where it would not, or makes the miss larger, the plain sheet's miss stands)
  let g = 0, plain = Math.abs(flat[0]!), bent = plain;
  if (terms > 3) for (let round = 0; round < 8; round++) {
    const d = flat[3]! - g * bend[3]!, x = flat[4]! - g * bend[4]!, f = flat[5]! - g * bend[5]!, mean = (d + f) / 2, apart = Math.sqrt(((d - f) / 2) ** 2 + (x / 2) ** 2), next = mean >= 0 ? mean + apart : mean - apart;
    const settled = Math.abs(next - g) <= 1e-9 * Math.abs(next);
    g = next;
    if (settled) { bent = Math.abs(flat[0]! - g * bend[0]!); break; }
    if (round === 7) bent = Math.abs(next - g) <= 1e-3 * Math.abs(next) ? Math.abs(flat[0]! - g * bend[0]!) : plain;
  }
  OUT[0] = plain / Math.sqrt(1 + share); OUT[1] = bent / Math.sqrt(1 + share);
  return OUT[0];
}

// ---------- the nearest point of a mesh ----------
const BLOCK = 4; // (cells a side in a block: empty space is stepped over a block at a time)
interface Grid { cell: number; nx: number; ny: number; nz: number; x0: number; y0: number; z0: number; at: Uint32Array; list: Uint32Array; /** 1 for each block of cells that holds a triangle */ full: Uint8Array }
const grids = new WeakMap<Prepared, Grid>();
function gridOf(m: Prepared): Grid {
  const had = grids.get(m);
  if (had) return had;
  const { P, T, tn, nt } = m, ex = m.box.max[0] - m.box.min[0], ey = m.box.max[1] - m.box.min[1], ez = m.box.max[2] - m.box.min[2];
  let cell = Math.max(2 * Math.sqrt(m.area / Math.max(1, nt)), m.size * 1e-4) || 1;
  const most = Math.max(4096, 6 * nt), cells = (c: number): number => Math.max(1, Math.ceil(ex / c)) * Math.max(1, Math.ceil(ey / c)) * Math.max(1, Math.ceil(ez / c));
  while (cells(cell) > most) cell *= 1.2;
  const nx = Math.max(1, Math.ceil(ex / cell)), ny = Math.max(1, Math.ceil(ey / cell)), nz = Math.max(1, Math.ceil(ez / cell));
  const x0 = m.box.min[0] - (nx * cell - ex) / 2, y0 = m.box.min[1] - (ny * cell - ey) / 2, z0 = m.box.min[2] - (nz * cell - ez) / 2; // (the grid centred on the box)
  const at = new Uint32Array(nx * ny * nz + 1), clamp = (i: number, n: number): number => (i < 0 ? 0 : i >= n ? n - 1 : i), reach = cell * 0.8661; // (half a cell's diagonal)
  let list = new Uint32Array(0);
  const where = new Uint32Array(nx * ny * nz);
  for (let pass = 0; pass < 2; pass++) {
    for (let t = 0; t < nt; t++) {
      const a = 3 * T[3 * t]!, b = 3 * T[3 * t + 1]!, c = 3 * T[3 * t + 2]!;
      const i0 = clamp(Math.floor((Math.min(P[a]!, P[b]!, P[c]!) - x0) / cell), nx), i1 = clamp(Math.floor((Math.max(P[a]!, P[b]!, P[c]!) - x0) / cell), nx);
      const j0 = clamp(Math.floor((Math.min(P[a + 1]!, P[b + 1]!, P[c + 1]!) - y0) / cell), ny), j1 = clamp(Math.floor((Math.max(P[a + 1]!, P[b + 1]!, P[c + 1]!) - y0) / cell), ny);
      const k0 = clamp(Math.floor((Math.min(P[a + 2]!, P[b + 2]!, P[c + 2]!) - z0) / cell), nz), k1 = clamp(Math.floor((Math.max(P[a + 2]!, P[b + 2]!, P[c + 2]!) - z0) / cell), nz);
      // a big slanted triangle's box holds many cells it never comes near: only those its plane passes through are taken
      const many = (i1 - i0 + 1) * (j1 - j0 + 1) * (k1 - k0 + 1) > 8, px = tn[3 * t]!, py = tn[3 * t + 1]!, pz = tn[3 * t + 2]!, pd = px * P[a]! + py * P[a + 1]! + pz * P[a + 2]!;
      for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        if (many && Math.abs(px * (x0 + (i + 0.5) * cell) + py * (y0 + (j + 0.5) * cell) + pz * (z0 + (k + 0.5) * cell) - pd) > reach) continue;
        const id = (k * ny + j) * nx + i;
        if (pass === 0) at[id + 1]!++; else list[where[id]!++] = t;
      }
    }
    if (pass === 0) { for (let i = 0; i < nx * ny * nz; i++) { at[i + 1]! += at[i]!; where[i] = at[i]!; } list = new Uint32Array(at[nx * ny * nz]!); }
  }
  const bx = Math.ceil(nx / BLOCK), by = Math.ceil(ny / BLOCK), full = new Uint8Array(bx * by * Math.ceil(nz / BLOCK));
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const id = (k * ny + j) * nx + i; if (at[id + 1]! > at[id]!) full[(((k / BLOCK) | 0) * by + ((j / BLOCK) | 0)) * bx + ((i / BLOCK) | 0)] = 1; }
  const g: Grid = { cell, nx, ny, nz, x0, y0, z0, at, list, full };
  grids.set(m, g);
  return g;
}

/** A function that gives, for a point, the nearest point `q` of the mesh, its distance `d` and the triangle `tri` it lies on. Exact, also for points far outside. (An empty mesh: d Infinity, tri -1.) */
export function nearestOn(m: Prepared): (x: number, y: number, z: number) => { d: number; tri: number; q: V3 } {
  const g = gridOf(m), { P, T, nt } = m, { cell, nx, ny, nz, x0, y0, z0, at, list, full } = g, seen = new Int32Array(nt), nbx = Math.ceil(nx / BLOCK), nby = Math.ceil(ny / BLOCK), nbz = Math.ceil(nz / BLOCK);
  let stamp = 0, qx = 0, qy = 0, qz = 0, best = Infinity, bestT = -1, bx = 0, by = 0, bz = 0;
  // the nearest point of one triangle (Ericson's regions: a corner, a side, or inside)
  const ask = (t: number): void => {
    const a = 3 * T[3 * t]!, b = 3 * T[3 * t + 1]!, c = 3 * T[3 * t + 2]!, ax = P[a]!, ay = P[a + 1]!, az = P[a + 2]!;
    const abx = P[b]! - ax, aby = P[b + 1]! - ay, abz = P[b + 2]! - az, acx = P[c]! - ax, acy = P[c + 1]! - ay, acz = P[c + 2]! - az, apx = qx - ax, apy = qy - ay, apz = qz - az;
    const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
    let u = 0, w = 0; // (the point is a + u ab + w ac)
    if (d1 <= 0 && d2 <= 0) { /* corner a */ } else {
      const bpx = apx - abx, bpy = apy - aby, bpz = apz - abz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
      if (d3 >= 0 && d4 <= d3) u = 1;
      else {
        const vc = d1 * d4 - d3 * d2;
        if (vc <= 0 && d1 >= 0 && d3 <= 0) u = d1 / (d1 - d3);
        else {
          const cpx = apx - acx, cpy = apy - acy, cpz = apz - acz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
          if (d6 >= 0 && d5 <= d6) w = 1;
          else {
            const vb = d5 * d2 - d1 * d6;
            if (vb <= 0 && d2 >= 0 && d6 <= 0) w = d2 / (d2 - d6);
            else {
              const va = d3 * d6 - d5 * d4;
              if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { w = (d4 - d3) / (d4 - d3 + (d5 - d6)); u = 1 - w; }
              else { const k = 1 / (va + vb + vc); u = vb * k; w = vc * k; }
            }
          }
        }
      }
    }
    const x = ax + u * abx + w * acx, y = ay + u * aby + w * acy, z = az + u * abz + w * acz, d = (x - qx) * (x - qx) + (y - qy) * (y - qy) + (z - qz) * (z - qz);
    if (d < best) { best = d; bestT = t; bx = x; by = y; bz = z; }
  };
  const cellAt = (i: number, j: number, k: number): void => {
    const id = (k * ny + j) * nx + i;
    for (let s = at[id]!; s < at[id + 1]!; s++) { const t = list[s]!; if (seen[t] !== stamp) { seen[t] = stamp; ask(t); } }
  };
  const shell = (r: number, ci: number, cj: number, ck: number, nx: number, ny: number, nz: number, visit: (i: number, j: number, k: number) => void): void => {
    const i0 = Math.max(0, ci - r), i1 = Math.min(nx - 1, ci + r), j0 = Math.max(0, cj - r), j1 = Math.min(ny - 1, cj + r), k0 = Math.max(0, ck - r), k1 = Math.min(nz - 1, ck + r);
    for (let k = k0; k <= k1; k++) {
      const kEdge = k === ck - r || k === ck + r;
      for (let j = j0; j <= j1; j++) {
        if (kEdge || j === cj - r || j === cj + r) for (let i = i0; i <= i1; i++) visit(i, j, k);
        else { if (ci - r >= 0) visit(ci - r, j, k); if (r > 0 && ci + r < nx) visit(ci + r, j, k); }
      }
    }
  };
  const wide = BLOCK * cell;
  const blockAt = (i: number, j: number, k: number): void => {
    if (!full[(k * nby + j) * nbx + i]) return;
    const lx = x0 + i * wide, ly = y0 + j * wide, lz = z0 + k * wide, dx = qx < lx ? lx - qx : qx > lx + wide ? qx - lx - wide : 0, dy = qy < ly ? ly - qy : qy > ly + wide ? qy - ly - wide : 0, dz = qz < lz ? lz - qz : qz > lz + wide ? qz - lz - wide : 0;
    if (dx * dx + dy * dy + dz * dz >= best) return;
    for (let c = k * BLOCK; c < Math.min(nz, (k + 1) * BLOCK); c++) for (let b = j * BLOCK; b < Math.min(ny, (j + 1) * BLOCK); b++) for (let a = i * BLOCK; a < Math.min(nx, (i + 1) * BLOCK); a++) cellAt(a, b, c);
  };
  return (x, y, z) => {
    if (!nt) return { d: Infinity, tri: -1, q: [x, y, z] };
    if (++stamp > 2e9) { seen.fill(0); stamp = 1; }
    qx = x; qy = y; qz = z; best = Infinity; bestT = -1;
    // the point of the grid's box nearest the one asked, and its cell; then shell after shell of cells round that one. Everything past shell r is at least r cells from that point, and the point asked
    // stands square off the box, so the two distances add as the sides of a right triangle: once the best found is no further than that, nothing can beat it.
    const fx = Math.min(Math.max(x, x0), x0 + nx * cell), fy = Math.min(Math.max(y, y0), y0 + ny * cell), fz = Math.min(Math.max(z, z0), z0 + nz * cell);
    const off = (x - fx) * (x - fx) + (y - fy) * (y - fy) + (z - fz) * (z - fz);
    const ci = Math.min(nx - 1, Math.floor((fx - x0) / cell)), cj = Math.min(ny - 1, Math.floor((fy - y0) / cell)), ck = Math.min(nz - 1, Math.floor((fz - z0) / cell));
    // near the surface two shells of cells end it
    const last = Math.max(ci, nx - 1 - ci, cj, ny - 1 - cj, ck, nz - 1 - ck);
    let r = 0;
    for (; r <= Math.min(last, 2); r++) { shell(r, ci, cj, ck, nx, ny, nz, cellAt); if (best <= r * cell * (r * cell) + off) return { d: Math.sqrt(best), tri: bestT, q: [bx, by, bz] }; }
    if (r > last) return { d: Math.sqrt(best), tri: bestT, q: [bx, by, bz] };
    // further off the same is done with blocks of cells: an empty block, or one wholly further than the best found, costs one look
    const bi = (ci / BLOCK) | 0, bj = (cj / BLOCK) | 0, bk = (ck / BLOCK) | 0, lastB = Math.max(bi, nbx - 1 - bi, bj, nby - 1 - bj, bk, nbz - 1 - bk);
    for (let rb = 0; rb <= lastB; rb++) { shell(rb, bi, bj, bk, nbx, nby, nbz, blockAt); if (best <= rb * wide * (rb * wide) + off) break; }
    return { d: Math.sqrt(best), tri: bestT, q: [bx, by, bz] };
  };
}

// ---------- points spread over a mesh ----------
/** `n` points spread evenly by area: the area is cut into n equal shares and one point falls in each, so no part is left bare and none is crowded. `tri`: the triangle each lies on.
 * The same mesh, n and seed give the same points. */
export function samples(m: Prepared, n: number, seed = 1): { points: Float64Array; tri: Int32Array } {
  const { P, T, ta, nt } = m, count = nt && m.area > 0 ? Math.max(0, Math.floor(n)) : 0, points = new Float64Array(3 * count), tri = new Int32Array(count), random = rng(seed);
  let t = 0, upTo = nt ? ta[0]! : 0;
  for (let i = 0; i < count; i++) {
    const at = ((i + random()) / count) * m.area;
    while (upTo < at && t < nt - 1) upTo += ta[++t]!;
    const s = Math.sqrt(random()), v = random(), wa = 1 - s, wb = s * (1 - v), wc = s * v, a = 3 * T[3 * t]!, b = 3 * T[3 * t + 1]!, c = 3 * T[3 * t + 2]!; // (the root spreads them evenly over the triangle)
    points[3 * i] = wa * P[a]! + wb * P[b]! + wc * P[c]!; points[3 * i + 1] = wa * P[a + 1]! + wb * P[b + 1]! + wc * P[c + 1]!; points[3 * i + 2] = wa * P[a + 2]! + wb * P[b + 2]! + wc * P[c + 2]!;
    tri[i] = t;
  }
  return { points, tri };
}

/** How far the rebuilt part (`model`) stands from the mesh, both ways: points spread over the mesh to the model, and points spread over the model to the mesh (`n` each way). `mean`, `p95` and `worst`
 * are over all of them; `share` is the share of the mesh's area that lies within `within` of the model. An empty model: everything Infinity, share 0. */
export function fitOf(mesh: Prepared, model: Prepared, within: number, n = 4000): Fit {
  if (!mesh.nt || !model.nt) return { mean: Infinity, p95: Infinity, worst: Infinity, share: 0 };
  const a = samples(mesh, n, 1).points, b = samples(model, n, 2).points, toModel = nearestOn(model), toMesh = nearestOn(mesh), d = new Float64Array((a.length + b.length) / 3);
  let k = 0, inside = 0, sum = 0;
  for (let i = 0; i < a.length; i += 3) { const x = toModel(a[i]!, a[i + 1]!, a[i + 2]!).d; if (x <= within) inside++; sum += x; d[k++] = x; }
  for (let i = 0; i < b.length; i += 3) { const x = toMesh(b[i]!, b[i + 1]!, b[i + 2]!).d; sum += x; d[k++] = x; }
  d.sort();
  return { mean: sum / k, p95: d[Math.min(k - 1, Math.floor(0.95 * k))]!, worst: d[k - 1]!, share: inside / (a.length / 3) };
}

// ---------- normals with the noise taken out ----------
/** The triangles' normals smoothed over their neighbours (those that share a corner), `rounds` times, without rounding off edges: a neighbour counts by its area and by how nearly it faces the same
 * way, and one that faces `sharp` radians away counts for e⁻¹ of one that faces the same. x y z per triangle. Take `sharp` a little above the turn the noise gives neighbours (0.3 to 0.6). */
export function smoothedNormals(m: Prepared, rounds: number, sharp: number): Float32Array {
  const { T, ta, vt, vtAt, nt } = m, k = 1 / Math.max(1e-12, 2 - 2 * Math.cos(sharp)); // (one over the square of the distance between two unit normals `sharp` apart)
  let now = Float32Array.from(m.tn), next = new Float32Array(3 * nt);
  for (let round = 0; round < rounds; round++) {
    for (let t = 0; t < nt; t++) {
      const x = now[3 * t]!, y = now[3 * t + 1]!, z = now[3 * t + 2]!;
      let sx = 0, sy = 0, sz = 0;
      for (let c = 0; c < 3; c++) {
        const v = T[3 * t + c]!;
        for (let i = vtAt[v]!; i < vtAt[v + 1]!; i++) { // (a neighbour over a side comes twice, the triangle itself three times: nearer counts more)
          const o = vt[i]!, dx = now[3 * o]! - x, dy = now[3 * o + 1]! - y, dz = now[3 * o + 2]! - z, w = ta[o]! * Math.exp(-(dx * dx + dy * dy + dz * dz) * k);
          sx += w * now[3 * o]!; sy += w * now[3 * o + 1]!; sz += w * now[3 * o + 2]!;
        }
      }
      const l = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1;
      next[3 * t] = sx / l; next[3 * t + 1] = sy / l; next[3 * t + 2] = sz / l;
    }
    const swap = now; now = next; next = swap;
  }
  return now;
}

// The cleanup of a scanned body (`dec_scan_fresh_link`): what is noise goes, what the surface all but says is made so, and no point ends further from the scan than the person allows. Pure: corners and triangles in
// millimetres in, the same out. The object stands on the page (z = 0), but nothing about its shape is taken for granted.
import { beginStroke, buffers, crispRidges, endStroke, keeping, polish, smoothWhole, sculptMesh, type SculptMesh } from "../../math/sculptmesh.ts";

export interface CleanChoice { /** mm no point moves further than, from the scan */ within: number; smooth: boolean; flat: boolean; round: boolean }
export interface Cleaned {
  vertices: Float32Array; triangles: Uint32Array;
  /** for each triangle: 0 as scanned or smoothed, 1 made flat, 2 made round */ kind: Uint8Array;
  /** how many faces were made flat, and the share of the surface made round (0 to 1) */ flats: number; round: number;
}
export interface Scanned { vertices: Float32Array; triangles: Uint32Array; /** its largest length, mm */ size: number; /** the `within` that suits its noise, as a share of the size */ usual: number }

type V3 = [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k], dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a: V3): number => Math.hypot(a[0], a[1], a[2]), unit = (a: V3): V3 => mul(a, 1 / (length(a) || 1));
const at = (p: ArrayLike<number>, i: number): V3 => [p[3 * i]!, p[3 * i + 1]!, p[3 * i + 2]!];

/** The corners at the same place made one, and the loose bits dropped (under a fiftieth of the largest piece). */
export function scanned(positions: ArrayLike<number>): Scanned {
  const ids = new Map<string, number>(), verts: number[] = [], all: number[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const k = `${Math.round(positions[i]! * 1e4)},${Math.round(positions[i + 1]! * 1e4)},${Math.round(positions[i + 2]! * 1e4)}`;
    let v = ids.get(k);
    if (v === undefined) { ids.set(k, (v = verts.length / 3)); verts.push(positions[i]!, positions[i + 1]!, positions[i + 2]!); }
    all.push(v);
  }
  const root = Array.from({ length: verts.length / 3 }, (_, i) => i);
  const find = (v: number): number => { while (root[v] !== v) v = root[v] = root[root[v]!]!; return v; };
  for (let t = 0; t < all.length; t += 3) for (const k of [1, 2]) root[find(all[t + k]!)] = find(all[t]!);
  const area = new Map<number, number>(), of = (t: number): number => length(cross(sub(at(verts, all[t + 1]!), at(verts, all[t]!)), sub(at(verts, all[t + 2]!), at(verts, all[t]!)))) / 2;
  for (let t = 0; t < all.length; t += 3) area.set(find(all[t]!), (area.get(find(all[t]!)) ?? 0) + of(t));
  const most = Math.max(...area.values()), map = new Int32Array(verts.length / 3).fill(-1), vertices: number[] = [], triangles: number[] = [];
  for (let t = 0; t < all.length; t += 3) {
    if (area.get(find(all[t]!))! < most / 50) continue;
    for (let k = 0; k < 3; k++) { const v = all[t + k]!; if (map[v]! < 0) { map[v] = vertices.length / 3; vertices.push(...at(verts, v)); } triangles.push(map[v]!); }
  }
  const out = { vertices: new Float32Array(vertices), triangles: Uint32Array.from(triangles) };
  const size = Math.max(...[0, 1, 2].map((k) => { let lo = Infinity, hi = -Infinity; for (let i = k; i < vertices.length; i += 3) { lo = Math.min(lo, vertices[i]!); hi = Math.max(hi, vertices[i]!); } return hi - lo; }));
  return { ...out, size, usual: noise(out.vertices, out.triangles) / size };
}

/** The `within` that suits a scan: a little over how far its corners stand from a gently smoothed one (nine in ten are nearer). */
function noise(vertices: Float32Array, triangles: Uint32Array): number {
  const n = vertices.length / 3, round: Set<number>[] = Array.from({ length: n }, () => new Set());
  for (let t = 0; t < triangles.length; t++) { const a = triangles[t]!, b = triangles[t % 3 === 2 ? t - 2 : t + 1]!; round[a]!.add(b); round[b]!.add(a); }
  let p = Float64Array.from(vertices);
  for (let step = 0; step < 20; step++) {
    const next = p.slice(), by = step % 2 ? -0.64 : 0.6;
    for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) {
      let mid = 0;
      for (const o of round[v]!) mid += p[3 * o + k]!;
      if (round[v]!.size) next[3 * v + k] = p[3 * v + k]! + by * (mid / round[v]!.size - p[3 * v + k]!);
    }
    p = next;
  }
  const off = Array.from({ length: n }, (_, v) => length(sub(at(p, v), at(vertices, v)))).sort((a, b) => a - b);
  // (never under a millimetre, or a hundred and fiftieth of a small object's size: the scan's slow lumps do not show in this)
  const size = [0, 1, 2].map((k) => { let lo = Infinity, hi = -Infinity; for (let v = 0; v < n; v++) { lo = Math.min(lo, vertices[3 * v + k]!); hi = Math.max(hi, vertices[3 * v + k]!); } return hi - lo; });
  const least = Math.min(1, Math.hypot(size[0]!, size[1]!, size[2]!) / 150);
  return Math.round(10 * Math.max(least, Math.min(2, 4 * (off[Math.floor(0.9 * n)] ?? 0)))) / 10;
}

/** The nearest point of the scan's surface to a point, if it is within `far`. */
function nearest(scan: Scanned, far: number): (p: V3) => V3 | null {
  const cell = Math.max(2, far), cells = new Map<number, number[]>(), { vertices: P, triangles: T } = scan;
  const key = (x: number, y: number, z: number): number => ((x + 4096) * 8192 + y + 4096) * 8192 + z + 4096;
  for (let t = 0; t < T.length; t += 3) {
    const c = [at(P, T[t]!), at(P, T[t + 1]!), at(P, T[t + 2]!)];
    const lo = [0, 1, 2].map((k) => Math.floor(Math.min(c[0]![k]!, c[1]![k]!, c[2]![k]!) / cell)), hi = [0, 1, 2].map((k) => Math.floor(Math.max(c[0]![k]!, c[1]![k]!, c[2]![k]!) / cell));
    for (let x = lo[0]!; x <= hi[0]!; x++) for (let y = lo[1]!; y <= hi[1]!; y++) for (let z = lo[2]!; z <= hi[2]!; z++) { const k = key(x, y, z), list = cells.get(k); if (list) list.push(t); else cells.set(k, [t]); }
  }
  const onto = (p: V3, a: V3, b: V3, c: V3): V3 => {
    const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
    if (d1 <= 0 && d2 <= 0) return a;
    const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
    if (d3 >= 0 && d4 <= d3) return b;
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(a, mul(ab, d1 / (d1 - d3)));
    const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
    if (d6 >= 0 && d5 <= d6) return c;
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(a, mul(ac, d2 / (d2 - d6)));
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return add(b, mul(sub(c, b), (d4 - d3) / (d4 - d3 + d5 - d6)));
    const s = 1 / (va + vb + vc);
    return add(a, add(mul(ab, vb * s), mul(ac, vc * s)));
  };
  return (p) => {
    const x = Math.floor(p[0] / cell), y = Math.floor(p[1] / cell), z = Math.floor(p[2] / cell);
    let best: V3 | null = null, far2 = Infinity;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) for (const t of cells.get(key(x + i, y + j, z + k)) ?? []) {
      const q = onto(p, at(P, T[t]!), at(P, T[t + 1]!), at(P, T[t + 2]!)), d = sub(q, p), d2 = dot(d, d);
      if (d2 < far2) { far2 = d2; best = q; }
    }
    return best;
  };
}

interface Shape { P: Float64Array; T: Uint32Array; normals: V3[]; areas: number[]; round: number[][] }
function shapeOf(vertices: ArrayLike<number>, T: Uint32Array): Shape {
  const P = Float64Array.from(vertices), n = P.length / 3, sums: V3[] = Array.from({ length: n }, () => [0, 0, 0]), areas = new Array<number>(n).fill(0), round: Set<number>[] = Array.from({ length: n }, () => new Set());
  for (let t = 0; t < T.length; t += 3) {
    const a = at(P, T[t]!), x = cross(sub(at(P, T[t + 1]!), a), sub(at(P, T[t + 2]!), a));
    for (let k = 0; k < 3; k++) { const v = T[t + k]!, o = T[t + ((k + 1) % 3)]!; sums[v] = add(sums[v]!, x); areas[v]! += length(x) / 6; round[v]!.add(o); round[o]!.add(v); }
  }
  return { P, T, normals: sums.map(unit), areas, round: round.map((s) => [...s]) };
}

function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r]![c]!) > Math.abs(A[p]![c]!)) p = r;
    [A[c], A[p]] = [A[p]!, A[c]!]; [b[c], b[p]] = [b[p]!, b[c]!];
    if (Math.abs(A[c]![c]!) < 1e-12) return null;
    for (let r = c + 1; r < n; r++) { const k = A[r]![c]! / A[c]![c]!; for (let j = c; j < n; j++) A[r]![j]! -= k * A[c]![j]!; b[r]! -= k * b[c]!; }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) { let s = b[r]!; for (let j = r + 1; j < n; j++) s -= A[r]![j]! * x[j]!; x[r] = s / A[r]![r]!; }
  return x;
}
const least = (rows: number[][], values: number[], weights: number[]): number[] | null => {
  const n = rows[0]!.length, A = Array.from({ length: n }, () => new Array<number>(n).fill(0)), b = new Array<number>(n).fill(0);
  rows.forEach((row, i) => { for (let r = 0; r < n; r++) { b[r]! += weights[i]! * row[r]! * values[i]!; for (let s = 0; s < n; s++) A[r]![s]! += weights[i]! * row[r]! * row[s]!; } });
  for (let r = 0; r < n; r++) A[r]![r]! += 1e-9;
  return solve(A, b);
};

interface Plane { n: V3; o: V3 }
const planeFit = (s: Shape, ids: readonly number[]): Plane => {
  let n: V3 = [0, 0, 0], o: V3 = [0, 0, 0], sum = 0;
  for (const v of ids) { const a = s.areas[v]!; n = add(n, mul(s.normals[v]!, a)); o = add(o, mul(at(s.P, v), a)); sum += a; }
  n = unit(n); o = mul(o, 1 / (sum || 1));
  // (tipped to fit the points themselves, not only the way they face)
  const e = unit(cross(n, Math.abs(n[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0])), f = cross(n, e);
  const d = ids.map((v) => sub(at(s.P, v), o)), w = least(d.map((p) => [1, dot(p, e), dot(p, f)]), d.map((p) => dot(p, n)), ids.map((v) => s.areas[v]!));
  return w ? { n: unit(sub(sub(n, mul(e, w[1]!)), mul(f, w[2]!))), o: add(o, mul(n, w[0]!)) } : { n, o };
};
/** How far a face that is really curved stands from flat over its own width: the second order part of it. */
function bow(s: Shape, ids: readonly number[], { n, o }: Plane): number {
  const e = unit(cross(n, Math.abs(n[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0])), f = cross(n, e);
  const d = ids.map((v) => sub(at(s.P, v), o)), rows = d.map((p) => { const x = dot(p, e), y = dot(p, f); return [1, x, y, x * x, x * y, y * y]; });
  const w = least(rows, d.map((p) => dot(p, n)), ids.map((v) => s.areas[v]!));
  if (!w) return Infinity;
  const second = rows.map((r) => w[3]! * r[3]! + w[4]! * r[4]! + w[5]! * r[5]!).sort((a, b) => a - b);
  return second[Math.floor(0.98 * (second.length - 1))]! - second[Math.floor(0.02 * (second.length - 1))]!;
}

/** The corners of each face that is flat to within `within`, with its plane. */
function flatFaces(s: Shape, within: number): { ids: number[]; plane: Plane }[] {
  const n = s.P.length / 3, total = s.areas.reduce((a, b) => a + b, 0), taken = new Uint8Array(n), out: { ids: number[]; plane: Plane }[] = [];
  // (seeds where the faces round about agree best first: the middle of a flat place, not its rim)
  const even = s.round.map((list, v) => list.reduce((w, o) => Math.min(w, dot(s.normals[v]!, s.normals[o]!)), 1));
  const order = Array.from({ length: n }, (_, v) => v).sort((a, b) => even[b]! - even[a]!);
  const tried = new Uint8Array(n);
  for (const seed of order) {
    if (taken[seed] || tried[seed] || even[seed]! < 0.97) continue;
    let plane: Plane = { n: s.normals[seed]!, o: at(s.P, seed) };
    const ids = [seed], mine = new Set(ids);
    let fitted = 1;
    for (let h = 0; h < ids.length; h++) {
      for (const o of s.round[ids[h]!]!) {
        if (mine.has(o) || taken[o] || dot(s.normals[o]!, plane.n) < 0.9 || Math.abs(dot(sub(at(s.P, o), plane.o), plane.n)) > within) continue;
        mine.add(o); ids.push(o);
      }
      if (ids.length >= 2 * fitted && ids.length > 12) { plane = planeFit(s, ids); fitted = ids.length; }
    }
    for (const v of ids) tried[v] = 1;
    const area = ids.reduce((a, v) => a + s.areas[v]!, 0);
    if (area < Math.max(80, 0.02 * total)) continue;
    plane = planeFit(s, ids);
    if (bow(s, ids, plane) > 0.4 * within) continue;
    for (const v of ids) taken[v] = 1;
    out.push({ ids, plane });
  }
  return out;
}

interface Axis { o: V3; d: V3 }
/** The line the most of the surface is turned about: every way a turned surface faces passes through it. */
function axisOf(s: Shape): Axis | null {
  const n = s.P.length / 3, total = s.areas.reduce((a, b) => a + b, 0);
  let mid: V3 = [0, 0, 0];
  for (let v = 0; v < n; v++) mid = add(mid, mul(at(s.P, v), s.areas[v]! / total));
  const step = Math.max(1, Math.floor(n / 4000));
  const picks = Array.from({ length: Math.ceil(n / step) }, (_, i) => i * step).filter((v) => v < n);
  const residual = (o: V3, d: V3, v: number): number => { const r = cross(d, sub(at(s.P, v), o)), l = length(r); return l < 1 ? 0 : dot(r, s.normals[v]!) / l; };
  let best: Axis | null = null, score = 0;
  for (const start of [[0, 0, 1], [1, 0, 0], [0, 1, 0]] as V3[]) {
    let o = mid, d = start;
    for (let turn = 0; turn < 40; turn++) {
      const e = unit(cross(d, Math.abs(d[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0])), f = cross(d, e);
      // (what is far off the axis' word, a handle, is listened to less and less)
      const sure = Math.max(0.05, 0.4 * 0.85 ** turn);
      const rows: number[][] = [], values: number[] = [], weights: number[] = [];
      for (const v of picks) {
        const r = residual(o, d, v), w = s.areas[v]! / (1 + (r / sure) ** 2) ** 2;
        rows.push([[add(o, mul(e, 0.1)), d], [add(o, mul(f, 0.1)), d], [o, unit(add(d, mul(e, 1e-3)))], [o, unit(add(d, mul(f, 1e-3)))]].map(([oo, dd], k) => (residual(oo!, dd!, v) - r) / (k < 2 ? 0.1 : 1e-3)));
        values.push(-r); weights.push(w);
      }
      const x = least(rows, values, weights);
      if (!x) break;
      o = add(o, add(mul(e, Math.max(-5, Math.min(5, x[0]!))), mul(f, Math.max(-5, Math.min(5, x[1]!)))));
      d = unit(add(d, add(mul(e, Math.max(-0.2, Math.min(0.2, x[2]!))), mul(f, Math.max(-0.2, Math.min(0.2, x[3]!))))));
    }
    const fits = picks.reduce((a, v) => a + (Math.abs(residual(o, d, v)) < 0.15 ? s.areas[v]! : 0), 0);
    if (fits > score) { score = fits; best = { o, d }; }
  }
  return best;
}

/** Corners that lie on the one profile turned about `axis`, moved onto it. Answers which were, or nothing where too little of the body is round. */
function makeRound(s: Shape, axis: Axis, within: number, size: number): Uint8Array | null {
  const n = s.P.length / 3, TURNS = 18, NEEDED = 12, wide = Math.max(2, size / 50);
  const h: number[] = [], r: number[] = [], nr: number[] = [], nh: number[] = [], turn: number[] = [], out: V3[] = [], aside: number[] = [];
  const e = unit(cross(axis.d, Math.abs(axis.d[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0])), f = cross(axis.d, e);
  for (let v = 0; v < n; v++) {
    const p = sub(at(s.P, v), axis.o), up = dot(p, axis.d), x = sub(p, mul(axis.d, up)), far = length(x), way = far > 1e-6 ? mul(x, 1 / far) : e;
    h[v] = up; r[v] = far; out[v] = way;
    const flat = dot(s.normals[v]!, way), high = dot(s.normals[v]!, axis.d), l = Math.hypot(flat, high) || 1;
    nr[v] = flat / l; nh[v] = high / l;
    aside[v] = Math.abs(dot(s.normals[v]!, cross(axis.d, way))); // (a turned surface never faces round the way it is turned)
    turn[v] = Math.min(TURNS - 1, Math.floor(((Math.atan2(dot(x, f), dot(x, e)) + Math.PI) / (2 * Math.PI)) * TURNS));
  }
  const key = (i: number, j: number): number => (i + 4096) * 8192 + j + 4096;
  const cells = new Map<number, number[]>();
  for (let v = 0; v < n; v++) { const k = key(Math.floor(r[v]! / wide), Math.floor(h[v]! / wide)), list = cells.get(k); if (list) list.push(v); else cells.set(k, [v]); }
  const by = new Float64Array(n), on = new Uint8Array(n), close = new Uint8Array(n);
  for (let v = 0; v < n; v++) {
    const i = Math.floor(r[v]! / wide), j = Math.floor(h[v]! / wide), gaps: number[] = [], turns = new Set<number>();
    // (those of the same profile near by: close in distance from the axis and height, and facing the same way there)
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const list = cells.get(key(i + a, j + b));
      if (!list) continue;
      for (let k = 0; k < list.length; k += Math.max(1, Math.floor(list.length / 60))) {
        const u = list[k]!, dr = r[u]! - r[v]!, dh = h[u]! - h[v]!;
        if (dr * dr + dh * dh > wide * wide || nr[u]! * nr[v]! + nh[u]! * nh[v]! < 0.85) continue;
        gaps.push(dr * (nr[u]! + nr[v]!) / 2 + dh * (nh[u]! + nh[v]!) / 2); turns.add(turn[u]!);
      }
    }
    // (only where it goes most of the way round: a handle does not)
    if (turns.size < (r[v]! < 3 * wide ? NEEDED / 2 : NEEDED)) continue;
    gaps.sort((a, b) => a - b);
    const gap = gaps[gaps.length >> 1]!;
    // (what stands further off than this is something else's surface, a handle's root: left alone however much is allowed)
    if (Math.abs(gap) > Math.min(2 * within, size / 50) || aside[v]! > 0.35) continue;
    by[v] = Math.max(-within, Math.min(within, gap)); on[v] = 1;
    if (Math.abs(gap) <= Math.min(within / 2, size / 80) && aside[v]! < 0.2) close[v] = 1;
  }
  // (round only if it all but is: half or more of its sides very near the profile. Its ends lie on any profile and say nothing)
  let sides = 0, near = 0;
  for (let v = 0; v < n; v++) if (Math.abs(nh[v]!) < 0.9) { sides += s.areas[v]!; if (close[v]) near += s.areas[v]!; }
  if (near < 0.5 * sides) return null;
  // (eased in across the neighbours: a corner moved beside one left was a spike)
  let weight = Float64Array.from(on), move: V3[] = Array.from({ length: n }, (_, v) => mul(add(mul(out[v]!, nr[v]!), mul(axis.d, nh[v]!)), by[v]!));
  for (let step = 0; step < 6; step++) {
    const w = weight.slice(), m = move.slice();
    for (let v = 0; v < n; v++) {
      let sum = weight[v]!, to = move[v]!;
      for (const o of s.round[v]!) { sum += weight[o]!; to = add(to, move[o]!); }
      w[v] = sum / (s.round[v]!.length + 1); m[v] = mul(to, 1 / (s.round[v]!.length + 1));
    }
    weight = w; move = m;
  }
  for (let v = 0; v < n; v++) if (move[v]![0] || move[v]![1] || move[v]![2]) {
    const p = add(at(s.P, v), move[v]!);
    s.P[3 * v] = p[0]; s.P[3 * v + 1] = p[1]; s.P[3 * v + 2] = p[2];
  }
  return on;
}

function worked(scan: Scanned, work: (m: SculptMesh) => void): { vertices: Float32Array; triangles: Uint32Array } {
  const m = sculptMesh(scan.vertices, scan.triangles);
  beginStroke(m); work(m); polish(m); endStroke(m);
  return buffers(m);
}

/** The wider lumps, taken out as more is allowed: each corner to and fro toward the middle of its neighbours, which keeps the size and cannot tear. Corners on a sharp edge stay. */
function calmed(mesh: { vertices: Float32Array; triangles: Uint32Array }, more: number): { vertices: Float32Array; triangles: Uint32Array } {
  const s = shapeOf(mesh.vertices, mesh.triangles), n = s.P.length / 3;
  const held = s.round.map((list, v) => list.some((o) => dot(s.normals[v]!, s.normals[o]!) < 0.8));
  let p = s.P.slice();
  for (let step = 2 * Math.round(12 * Math.min(4, more) ** 2); step > 0; step--) {
    const next = p.slice(), by = step % 2 ? 0.6 : -0.62;
    for (let v = 0; v < n; v++) {
      const list = s.round[v]!;
      if (held[v] || !list.length) continue;
      for (let k = 0; k < 3; k++) { let mid = 0; for (const o of list) mid += p[3 * o + k]!; next[3 * v + k] = p[3 * v + k]! + by * (mid / list.length - p[3 * v + k]!); }
    }
    p = next;
  }
  return { vertices: Float32Array.from(p), triangles: mesh.triangles };
}

/** The scan cleaned as chosen. Always worked from the scan, so nothing wears away as the choices are changed. */
export function cleaned(scan: Scanned, choice: CleanChoice): Cleaned {
  const within = Math.max(0, choice.within);
  const tidied = choice.smooth && within > 0 ? worked(scan, (m) => { smoothWhole(m, 5, 1, keeping(m, 60)); crispRidges(m, 60, 0); }) : scan;
  const more = within / (scan.usual * scan.size);
  const base = choice.smooth && more > 1.05 ? calmed(tidied, more) : tidied;
  const s = shapeOf(base.vertices, base.triangles), n = s.P.length / 3, held = new Uint8Array(n);
  let flats = 0, round = 0;
  if (choice.round && within > 0) {
    const axis = axisOf(s), on = axis && makeRound(s, axis, within, scan.size);
    if (on) for (let v = 0; v < n; v++) if (on[v]) held[v] = 2;
  }
  if (choice.flat && within > 0) for (const { ids, plane } of flatFaces(shapeOf(s.P, s.T), within)) {
    flats++;
    for (const v of ids) {
      const p = at(s.P, v), q = sub(p, mul(plane.n, dot(sub(p, plane.o), plane.n)));
      s.P[3 * v] = q[0]; s.P[3 * v + 1] = q[1]; s.P[3 * v + 2] = q[2];
      held[v] = 1;
    }
  }
  // (nothing ends further from the scan than asked)
  const near = nearest(scan, within);
  for (let v = 0; v < n; v++) {
    const p = at(s.P, v), q = near(p);
    if (!q) { for (let k = 0; k < 3; k++) s.P[3 * v + k] = base.vertices[3 * v + k]!; continue; }
    const d = sub(p, q), far = length(d);
    if (far > within) { const to = add(q, mul(d, within / far)); s.P[3 * v] = to[0]; s.P[3 * v + 1] = to[1]; s.P[3 * v + 2] = to[2]; }
  }
  const kind = new Uint8Array(s.T.length / 3);
  let all = 0, made = 0;
  for (let t = 0; t < kind.length; t++) {
    const ids = [s.T[3 * t]!, s.T[3 * t + 1]!, s.T[3 * t + 2]!];
    const k = ids.every((v) => held[v] === 1) ? 1 : ids.every((v) => held[v]) ? 2 : 0;
    const a = at(s.P, ids[0]!), area = length(cross(sub(at(s.P, ids[1]!), a), sub(at(s.P, ids[2]!), a)));
    kind[t] = k; all += area;
    if (k === 2) made += area;
  }
  round = made / (all || 1);
  return { vertices: Float32Array.from(s.P), triangles: s.T, kind, flats, round };
}
